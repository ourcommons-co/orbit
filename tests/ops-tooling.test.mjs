// The Ops menu (ops/) dispatches agents and cleans up their worktrees, so the behaviour that is easy to
// regress is pinned here:
//   1. a Claude brief for a session launched inside its worktree says not to call EnterWorktree;
//   2. Claude dispatch cuts its worktree under <main>/.claude/worktrees/ and starts the session there;
//   3. wt clean stops only finished background sessions and keeps a worktree whose session is
//      working or blocked;
//   4. the wt picker rebuilds its list (ctrl-r, and on a timer while idle) and tracks rows by path,
//      because the ⌘3 Codex tab opens it once and could show cleaned-up worktrees for hours;
//   5. wt mint mints through the project's mint command and opens Claude on its mintBrief;
//   6. the clean-up tree of the WORKTREES view: a live agent holds every worktree it works in, not only its own
//      folder (a Codex orchestrator's sub-agents set workdir, a Claude session cds in or edits files), so wt clean
//      keeps those and the view groups them under that agent, nesting child agents; each kept worktree lists
//      every blocker, not just the first; and no line is wider than the pane. Once the agent's turn is done, a
//      by-path hold only groups the worktree; its own folder and a process it started still block.
//   7. Ops → BRAINSTORM: ops-brainstorm.test.mjs.
//   8. Ops → PROGRAMS: programs are retired; Program status and Run history retain their live browsers.
//      Retired program and batch planning/start actions are never offered.
//   9. CLEAN UP ends finished interactive sessions: an idle claude or codex in a landed worktree is ended
//      (SIGINT, then SIGTERM, never SIGKILL) and the worktree goes, a working or waiting one keeps it (ends
//      finished interactive session); no session is ended without a merged PR that carried the branch's HEAD
//      (merged pr guard); the view and wt clean -n name the session (interactive stop note); and the tab Ops
//      opened closes once the agent has exited (closes agent tab).
//  10. Chain runs live in PROGRAMS: the menu header has the wordmark, main checkout line and last result only (header carries no chain band),
//      and the PROGRAMS row flags live runs and any that need you (batch row flags a run that needs you). The tiles
//      themselves: ops-chain-watch.test.mjs. And the BACKLOG pick syncs first: _task_select fetches and
//      fast-forwards the main checkout before the view draws, whichever agent the pick goes to; a checkout it
//      cannot sync opens for inspection only, and the pick dispatches nothing from it.
//  11. Ops → MERGE QUEUE: in MAINTAIN carries the project's mergeStatus advisory level, in reverse red while PR flow is
//      stopped; its pane (mergeStatus --pane) is built by its own watch job beside the background build, never by
//      fzf, and enter opens a full-screen view that redraws itself until esc (ops menu offers MERGE QUEUE).
//  12. Ops → MEMORY: in MAINTAIN shows the inbox against the /memory-consolidate trigger and flashes like PULL
//      once it is reached; NOT LANDED remains conditional in MAINTAIN (ops menu offers MEMORY); its pane shows the lint, the last
//      swap and a waiting proposal's numbers and writes nothing to the memory folder (MEMORY pane reads the lint
//      and the proposal); consolidate opens Claude on /memory-consolidate; review only reads. The swap script:
//      memory-swap.test.mjs. Every memory folder here is a temporary one (OPS_MEMORY_DIR), never the real one.
//  13. Ops → TOKENS: in CONFIG reads the provider nearest its limit, yellow at warn and amber at stop, and NOT
//      LANDED stays in MAINTAIN; its pane (ops/tokens.mjs --pane) is built by its own watch job, never by fzf, and enter
//      opens a full-screen view (ops menu offers TOKENS). tokens.mjs itself: ops-tokens.test.mjs.
// The WORKTREES row itself: ops-worktrees.test.mjs. agent_holds.mjs alone: ops-tooling-agent-holds.test.mjs.
// The fixture project adopts Orbit with stub project commands (tests/helpers/ops-fixture.mjs). CI's Linux runner
// has no zsh, so each zsh contract is pinned twice: source-level assertions that always run, and runs of the real
// functions against a throwaway fixture repo wherever zsh exists.
import './helpers/no-chain-env.mjs';
import './helpers/ansi-env.mjs';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { ptyRunFixture } from './helpers/pty-run.mjs';
import { exited, spawnExited } from './helpers/child-status.mjs';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readerClock } from './helpers/reader-clock.mjs';
import { adoptFixture } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { fixtureChainRun, FIXTURE_RUN, LIVE_RUN_SENTINEL } from './helpers/ops-chain-run.mjs';
import { collect, format, roots } from '../ops/agent_holds.mjs';
import { laneOutcomes } from '../lib/lane-outcomes.mjs';
import { branchLabel, commitsText, fit, parse, prState, render, visibleWidth } from '../ops/clean_view.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { localeLsof, lsofNames } from './helpers/locale-lsof.mjs';
import { localePs } from './helpers/locale-ps.mjs';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';

const OPS = fileURLToPath(new URL('../ops/', import.meta.url)).replace(/\/$/, '');
const AGENTS = join(OPS, 'agents.zsh');
const SRC = readFileSync(AGENTS, 'utf8');
const MENU = readFileSync(join(OPS, 'ops_menu.zsh'), 'utf8');   // ops and its rows' panes (sourced by agents.zsh)
const onPath = (bin) => spawnSync('sh', ['-c', `command -v ${bin}`]).status === 0;
const NO_ZSH = onPath('zsh') ? false : 'zsh is not installed here (the CI runner); the source-level tests pin this contract';

const TASK = {
  id: 'T-7K3M9P2Q4R5W', title: 'Fixture task for the Ops brief', stream: 'implement', status: 'TODO',
  slice: 'internal', summary: 'A fixture summary.', spec: null,
  acceptance_criteria: [{ id: 'AC1', text: 'the fixture works', done: false, check: { command: 'true', expected_exit: 0 } }],
};
const LIST_JSON = JSON.stringify({ ok: true, data: [TASK] });
// The branch Orbit's default brief names for TASK (task_brief.mjs, branchNameFor).
const BRANCH = 'feat/t-7k3m9p2q4r5w-fixture-task-for-the-ops-brief';

// The fixture project's base branch, for the views rendered in this process (the shell exports it for its own).
process.env.ORBIT_BASE = 'staging';
/** A child's environment: hermeticEnv, the same base, then extra. */
const childEnv = (extra = {}) => hermeticEnv({ ORBIT_BASE: 'staging', ...extra });

// fn(name): the body of a multi-line top-level zsh function, "name() {" up to the next line that is just "}".
function fn(name) {
  const m = SRC.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'));
  assert.ok(m, `agents.zsh defines ${name}()`);
  return m[1];
}

function brief(args, input = LIST_JSON) {
  const r = spawnExited(process.execPath, [join(OPS, 'task_brief.mjs'), ...args], { input, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

// ── 1. The Claude brief ──

test('a Claude brief for a session launched inside its worktree says not to call EnterWorktree', () => {
  const wt = '/repo/.claude/worktrees/chore-t-7k3m9p2q4r5w-fixture';
  const inside = brief([TASK.id, 'claude', '/repo', 'chore/t-7k3m9p2q4r5w-fixture', wt, '1', '1']);
  assert.match(inside, /already isolated: do not call EnterWorktree or create another worktree/);
  assert.match(inside, new RegExp(`fresh worktree \\(${wt.replace(/[.]/g, '\\.')}\\)`));
  const outside = brief([TASK.id, 'claude', '/repo', 'chore/t-7k3m9p2q4r5w-fixture', wt, '1', '']);
  assert.doesNotMatch(outside, /EnterWorktree/, 'only a session launched inside its worktree is told this');
});

test("Orbit's default brief names the branch feat/<id token>-<title slug>, on the project's base", () => {
  const branch = 'feat/t-7k3m9p2q4r5w-fixture-task-for-the-ops-brief';
  assert.equal(brief([TASK.id, '--branch', '/repo']).trim(), branch);
  const codex = spawnSync(process.execPath, [join(OPS, 'task_brief.mjs'), TASK.id, 'codex', '/repo'], { input: LIST_JSON, encoding: 'utf8', env: childEnv({ ORBIT_BASE: 'trunk', ORBIT_PROJECT: 'fixture' }) }).stdout;
  assert.match(codex, new RegExp(`Create your own worktree from origin/trunk on the branch ${branch}\\. `));
  assert.match(codex, /^You are working on backlog task T-7K3M9P2Q4R5W in the fixture repository/);
  assert.match(codex, /orbit yolo rules/);
  assert.match(SRC, /if _orbit_has task_brief; then print -r -- "\$rows" \| _orbit_cmd task_brief "\$@"/, 'a project\'s taskBrief command replaces it');
});

test('a typed task id: its branch is feat/<code>-<id>-<slug>, and the zsh layer mirrors the TYPES codes', async () => {
  const typed = { ...TASK, id: 'BF-7K3M9P2Q4R5W', title: 'Fix the brief' };
  assert.equal(brief([typed.id, '--branch', '/repo'], JSON.stringify({ ok: true, data: [typed] })).trim(), 'feat/bf-7k3m9p2q4r5w-fix-the-brief');
  const { TYPES } = await import('../ops/backlog_cli.mjs');
  const codes = Object.keys(TYPES).join('|');
  assert.ok(SRC.includes(`_task_codes='${codes}'`), `agents.zsh mirrors TYPES as _task_codes='${codes}'`);
  assert.doesNotMatch(SRC, /T-\[0-9A-Z\]\{12\}|\[Tt\]-/, 'no id pattern but the mirrored one');
  if (spawnSync('sh', ['-c', 'command -v zsh']).status !== 0) return;
  const lines = SRC.split('\n').filter((l) => /^(_task_codes=|_task_id_re=|_task_token\(\))/.test(l)).join('\n');
  const r = spawnExited('zsh', ['-f', '-c', `${lines}
for x in BF-7K3M9P2Q4R5W bf-7k3m9p2q4r5w T-7K3M9P2Q4R5W D.264 the-installation fix-loginbutton; do
  [[ $x =~ $_task_id_re ]] && print -r -- "$x id $(_task_token $x)" || print -r -- "$x no"
done`], { encoding: 'utf8' });
  for (const [branch, label] of [['feat/bf-7k3m9p2q4r5w-fix-the-brief', 'BF-7K3M9P2Q4R5W fix-the-brief'], ['chore/t-7k3m9p2q4r5w', 'T-7K3M9P2Q4R5W'], ['docs/the-installation', 'the-installation']]) {
    assert.equal(branchLabel(branch), label, branch);
    const z = spawnExited('zsh', ['-f', '-c', `${SRC.split('\n').filter((l) => /^_task_codes=/.test(l)).join('\n')}\n${fn('_branch_label').replace(/^/, '_branch_label() {\n')}}\n_branch_label ${branch}`], { encoding: 'utf8' });
    assert.equal(z.stdout.trim(), label, `_branch_label ${branch}: ${z.stderr}`);
  }
  assert.equal(r.stdout, ['BF-7K3M9P2Q4R5W id bf-7k3m9p2q4r5w', 'bf-7k3m9p2q4r5w id bf-7k3m9p2q4r5w', 'T-7K3M9P2Q4R5W id t-7k3m9p2q4r5w',
    'D.264 id d264', 'the-installation no', 'fix-loginbutton no', ''].join('\n'), r.stderr);
});

test("wt mint delegates to the project's mint and mintBrief commands (source)", () => {
  const mint = fn('_wt_mint');
  assert.ok(mint.includes('json=$(ORBIT_MINT_ORIGIN=$d_origin _orbit_worktree_env mint _orbit_cmd mint --root "$ORBIT_WT" $flags "$title")'), 'with the newWorktree install hint, purpose mint');
  assert.ok(mint.includes('brief=$(_orbit_cmd mint_brief "$id" "$branch" "$dir" "$title" ${desc:+"$desc"})'));
  assert.doesNotMatch(readFileSync(join(OPS, 'task_brief.mjs'), 'utf8'), /=== 'mint'/, 'task_brief.mjs has no mint mode: it keeps no minting brief of its own');
});

// ── Source-level pins (always run) ──

test('no Ops file still points at the retired ~/.config copies', () => {
  for (const f of readdirSync(OPS)) {
    assert.doesNotMatch(readFileSync(join(OPS, f), 'utf8'), /\.config\/(zsh|ghostty)\//, `${f} loads from the repo, not ~/.config`);
  }
  assert.match(SRC, /^OPS_DIR=\$\{\$\{\(%\):-%x\}:A:h\}$/m, 'agents.zsh finds its helpers beside itself');
});

test('Claude dispatch starts the session inside a worktree under <main>/.claude/worktrees/ (source)', () => {
  assert.ok(fn('_bg_wt').includes('dir="$ORBIT_MAIN/.claude/worktrees/${1//\\//-}"'));
  const pick = fn('_task_pick');
  const claude = pick.slice(pick.indexOf('    claude)'), pick.indexOf('    codex|codex-tab)'));
  for (const line of [
    'dir=$(_bg_wt "$ebr")',
    '[[ $dir == "$ORBIT_MAIN"/.claude/worktrees/* ]] && { launch=$dir; inside=1; }',
    'brief=$(_brief claude "$ORBIT_MAIN" "$ebr" "$dir" "$fresh" "$inside")',
    '(local _agent_reserved_dir=$dir; cd "$launch" && unset ORBIT_SESSION_ROLE && _agent_launch claude "$dir" --bg "${yolo[@]}" -n "$name" "$brief")',
  ]) assert.ok(claude.includes(line), `the claude branch of _task_pick keeps: ${line}`);
});

test('wt clean stops only finished background sessions (source)', () => {
  const clean = fn('_wt_clean');
  const m = clean.match(/\[\[ \$bst == \(([^)]*)\) \]\] && bgdone/);
  assert.ok(m, '_wt_clean names the finished session states');
  const finished = new Set(m[1].split('|'));
  for (const s of ['done', 'completed', 'idle', 'failed', 'stopped']) assert.ok(finished.has(s), `${s} counts as finished`);
  for (const s of ['working', 'blocked', 'running', 'waiting']) assert.ok(!finished.has(s), `${s} never counts as finished`);
  assert.ok(clean.includes('bgstop[$root]+=') && clean.includes('else busy[$root]=$tool; fi'), 'an unfinished session keeps its worktree');
  assert.ok(clean.indexOf('_wt_stop ${=bgstop[$wpath]}') < clean.indexOf('_wt_transition _wt_retire "$wpath"'), 'the session is stopped before its folder goes');
});

test('worktree picker refresh: wiring tracks rows and gates initial and pending loads', () => {
  const pick = fn('_wt_pick');
  assert.ok(pick.includes('reload="$pause+reload-sync(source ${(q)OPS_DIR}/agents.zsh; _wt_list)"'));
  assert.ok(pick.includes('pause="unbind(every($_WT_PICK_REFRESH))+unbind(ctrl-r)+bg-cancel"'));
  assert.ok(pick.includes('--bind="start:$pause"'));
  assert.ok(pick.includes('--bind="load:rebind(every($_WT_PICK_REFRESH))+rebind(ctrl-r)"'));
  assert.ok(pick.includes("--bind='esc:untrack-current+abort'"), 'Escape aborts even while tracking blocks input');
  assert.ok(pick.includes('--track --id-nth=1'), 'the cursor follows the path, not the row index');
  assert.ok(pick.includes('--bind="ctrl-r:$reload"'));
  assert.ok(pick.includes('--bind="every($_WT_PICK_REFRESH):bg-transform:'));
  assert.ok(pick.includes('[[ -d $sel ]]'), 'a row whose folder has gone is refused, not entered');
  assert.match(SRC, /^_WT_PICK_REFRESH=\d+$/m);
});

test('the Ops helpers parse', { skip: NO_ZSH }, () => {
  const r = spawnExited('zsh', ['-n', AGENTS], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('task_brief.mjs parses', () => {
  const r = spawnExited(process.execPath, ['--check', join(OPS, 'task_brief.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

// ── Fixture runs of the real zsh functions ──

// A main checkout on staging with an origin, stub scripts/new-worktree.sh and scripts/backlog.sh,
// fake claude, fzf and osascript binaries that log their invocations as JSON lines, and a fake gh whose
// merged PRs are fx.merged([[branch, number, head commit]]) (OPS_GH_FAIL=1: gh fails).
function fixture() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-tooling-')));
  const home = join(base, 'home'), main = join(base, 'main'), origin = join(base, 'origin.git'), bin = join(base, 'bin');
  for (const d of [home, bin, join(base, 'tmp'), join(main, 'scripts')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[init]\n\tdefaultBranch = staging\n');
  const env = {
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), // path-allow: git, zsh and node exercise Ops commands against the scratch checkout
    ORBIT_MAIN: main, ORBIT_WT: join(base, 'wt'), ORBIT_IDEAS: join(base, 'ideas'), CODEX_HOME: join(base, 'codex'), TERM_PROGRAM: '',
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', OPS_LOG: join(base, 'calls.jsonl'),
    OPS_MERGED_FIXTURE: join(base, 'merged.json'), OPS_NO_SIGNAL: '1', OPS_END_TRIES: '3',
  };
  const git = (...a) => {
    const r = spawnExited('git', a, { env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const merged = (prs) => writeFileSync(env.OPS_MERGED_FIXTURE, JSON.stringify(prs.map(([headRefName, number, headRefOid]) => ({ number, headRefName, headRefOid }))));
  const script = (path, body) => { writeFileSync(path, body); chmodSync(path, 0o755); };
  script(join(main, 'scripts', 'new-worktree.sh'), '#!/bin/sh\nexec git worktree add -q "$@"\n');
  script(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh\ncat <<'JSON'\n${LIST_JSON}\nJSON\n`);
  // the project's brief commands: the mint brief echoes what it was given, and the batch-plan brief names the next
  // chore/batch-plan-<date>-<n> branch (--workspace) or prints a brief for it
  script(join(main, 'scripts', 'mint-task-brief.mjs'), "const [id, branch, dir, title, desc] = process.argv.slice(2);\nconsole.log(`Mint ${id} on ${branch} in ${dir}: ${title}${desc ? `\\n> ${desc}` : ''}`);\n");
  script(join(main, 'scripts', 'batch-plan-brief.mjs'), "import { execFileSync } from 'node:child_process';\nimport { join } from 'node:path';\n" +
    "const a = process.argv.slice(2);\nif (a[0] === '--workspace') {\n" +
    "  const d = new Date().toISOString().slice(0, 10);\n" +
    "  const n = execFileSync('git', ['-C', a[1], 'branch', '--list', `chore/batch-plan-${d}-*`], { encoding: 'utf8' }).split('\\n').filter(Boolean).length + 1;\n" +
    "  const branch = `chore/batch-plan-${d}-${n}`;\n  console.log(`${branch}\\n${join(a[1], '.claude', 'worktrees', branch.replace('/', '-'))}`);\n" +
    "} else console.log(`You are planning a batch: ${a[0]} in ${a[1]}`);\n");
  writeFileSync(join(main, '.gitignore'), '.claude/\n');
  adoptFixture(main, { extra: { paths: { worktrees: join(base, 'wt'), ideas: join(base, 'ideas') } } });
  // claude and fzf: log {tool, cwd, argv, stdin} and exit like the real tool would (fzf: esc)
  const logger = (tool, code) => `#!${process.execPath}\nconst fs = require('fs');\n` +
    `const stdin = ${tool === 'fzf' ? "fs.readFileSync(0, 'utf8')" : "''"};\n` +
    `fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: '${tool}', cwd: process.cwd(), argv: process.argv.slice(2), stdin, role: process.env.ORBIT_SESSION_ROLE ?? null }) + '\\n');\n` +
    `process.exit(${code});\n`;
  script(join(bin, 'claude'), logger('claude', 0));
  script(join(bin, 'fzf'), logger('fzf', 130));
  script(join(bin, 'codex'), `#!${process.execPath}\nconst fs = require('fs');\n` +   // `codex mcp list --json`: no servers
    `fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'codex', cwd: process.cwd(), argv: process.argv.slice(2), role: process.env.ORBIT_SESSION_ROLE ?? null }) + '\\n');\n` +
    `if (process.argv.includes('mcp')) process.stdout.write('[]');\n`);
  script(join(bin, 'gh'), '#!/bin/sh\ncase "$*" in *"--state merged"*) [ -n "$OPS_GH_FAIL" ] && exit 1; cat "$OPS_MERGED_FIXTURE" 2>/dev/null || echo "[]" ;;\n*) echo "[]" ;; esac\n');   // never the network
  script(join(bin, 'osascript'), `#!${process.execPath}\nrequire('fs').appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'osascript', argv: process.argv.slice(2) }) + '\\n');\nconsole.log('closed');\n`);
  git('init', '-q', '-b', 'staging', main); hermeticGit(main);
  git('-C', main, 'add', '.');
  git('-C', main, 'commit', '-q', '-m', 'fixture');
  git('init', '-q', '--bare', origin); hermeticGit(origin);
  git('-C', main, 'remote', 'add', 'origin', origin);
  git('-C', main, 'push', '-q', 'origin', 'staging');
  git('-C', main, 'fetch', '-q', 'origin');
  const calls = (tool) => (existsSync(env.OPS_LOG) ? readFileSync(env.OPS_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []) // safety-allow: the stand-ins ran under spawnSync, so they have exited before the read
    .filter((c) => c.tool === tool);
  const cleanup = () => { try { rmSync(base, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the trash sweep may race us */ } };
  return { base, main, env, git, merged, calls, cleanup };
}

// zsh(fx, body, stubs): source agents.zsh in a clean zsh (no rc files), replace the probes of live
// processes with fixture data, then run body. Every process wt clean could signal is a fake one: procs is
// "<pid><TAB><parent pid><TAB><command><TAB><folder><TAB>dies|stays" lines, and the replaced _wt_signal
// only logs "<signal> <pid>" to <base>/signals and marks a "dies" pid dead in <base>/dead.
function zsh(fx, body, { roots = '', sessions = '', holds = '', procs = '', env = {} } = {}) {
  const prelude = [
    `source ${JSON.stringify(AGENTS)}`,
    '_agent_roots() { [[ -n $STUB_ROOTS ]] && print -r -- "$STUB_ROOTS"; return 0; }',
    '_bg_sessions() { [[ -n $STUB_SESSIONS ]] && print -r -- "$STUB_SESSIONS"; return 0; }',
    '_agent_holds() { [[ -n $STUB_HOLDS ]] && print -r -- "$STUB_HOLDS"; return 0; }',
    '_agent_jobs() { return 0; }',
    '_stub_proc() { print -r -- "$STUB_PROCS" | awk -F\'\t\' -v p="$1" \'$1 == p\'; }',
    '_wt_alive() { [[ -n $(_stub_proc "$1") ]] && ! grep -qsx -- "$1" "$STUB_BASE/dead"; }',
    '_wt_whois() { _wt_alive "$1" && _stub_proc "$1" | cut -f2-4; }',
    '_wt_signal() { print -r -- "$1 $2" >> "$STUB_BASE/signals"; [[ $(_stub_proc "$2" | cut -f5) == dies ]] && print -r -- "$2" >> "$STUB_BASE/dead"; return 0; }',
  ].join('\n');
  return spawnExited('zsh', ['-f', '-c', `${prelude}\n${body}`], {
    cwd: fx.main, encoding: 'utf8', timeout: 60_000,
    env: { ...fx.env, STUB_ROOTS: roots, STUB_SESSIONS: sessions, STUB_HOLDS: holds, STUB_PROCS: procs, STUB_BASE: fx.base, ...env },
  });
}

test('menu fixture reads only its own runs: direct zsh children', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  fixtureChainRun(join(fx.main, '.orbit', 'chain'), FIXTURE_RUN);
  const cache = join(fx.base, 'chain-preview');
  mkdirSync(cache);
  const r = zsh(fx, `_ops_preview __batch__ ${JSON.stringify(cache)}`);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(FIXTURE_RUN), r.stdout);
  assert.ok(!r.stdout.includes(LIVE_RUN_SENTINEL), r.stdout);
  // Bare zsh probes also inherit this process; fixture-specific overrides remain allowed.
  assert.deepEqual(Object.keys(process.env).filter(key => key.startsWith('CHAIN_')), []);
});

test('Claude dispatch cuts the worktree under <main>/.claude/worktrees/ and starts the session inside it', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const r = zsh(fx, `_task_select() { printf '%s\\t%s\\n' ${JSON.stringify(TASK.id)} ${JSON.stringify(TASK.title)}; }\n_task_pick claude`, { env: { ORBIT_SESSION_ROLE: "scoping" } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const branch = BRANCH;
  const dir = join(fx.main, '.claude', 'worktrees', branch.replaceAll('/', '-'));
  assert.ok(existsSync(dir), `the worktree exists at ${dir}`);
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), new RegExp(`worktree ${dir}\\nHEAD [0-9a-f]+\\nbranch refs/heads/${branch}\\n`));
  const [call, ...more] = fx.calls('claude');
  assert.equal(more.length, 0, 'one claude launch');
  assert.equal(call.cwd, dir, 'the session starts inside its worktree');
  assert.equal(call.role, null, 'background execution clears inherited scoping');
  assert.deepEqual(call.argv.slice(0, 2), ['--bg', '-n']);
  assert.match(call.argv[2], new RegExp(`^${TASK.id}-fixture-task`));
  assert.match(call.argv[3], /already isolated: do not call EnterWorktree/);
});

test("a project command runs in the main checkout with its arguments, and ORBIT_OPS names Orbit's helpers", { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const r = zsh(fx, `ORBIT_CMD_PROBE='printf "%s|%s|%s\\n" "$PWD"'; cd /; _orbit_cmd probe "$ORBIT_OPS" 'two words'; _orbit_cmd nothing; print -r -- "exit $?"`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(r.stdout.split('\n')[0], `${fx.main}||two words`, 'the caller has no ORBIT_OPS; the command does');
  const sourced = spawnExited('zsh', ['-f', '-c', `source ${JSON.stringify(AGENTS)}; ORBIT_CMD_PROBE='. "$ORBIT_OPS/progress.sh" && ops_phase 1 2'; _orbit_cmd probe ok`], { cwd: fx.main, env: fx.env, encoding: 'utf8' });
  assert.match(sourced.stdout, /▸ 1 of 2 · ok/, 'a project command sources the shared helpers through ORBIT_OPS');
  assert.match(r.stderr, /the project's config names no nothing command/);
  assert.match(r.stdout, /^exit 127$/m);
});

test('ORBIT_* inherited from before the config last changed reload; current ones stay until the next config edit', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  // a terminal app started from an old shell hands every tab that shell's exports: no stamp, PROGRAMS unconfigured
  const show = 'print -r -- "$ORBIT_CHAIN_PLANS|$ORBIT_CMD_BATCH_PLAN_BRIEF|$(_wt_batch_choices | cut -f1 | paste -sd, -)"';
  const stale = zsh(fx, show, { env: { ORBIT_BASE: 'staging', ORBIT_CHAIN_PLANS: '', ORBIT_CMD_BATCH_PLAN_BRIEF: '' } });
  assert.equal(stale.stdout, 'docs/batches|node scripts/batch-plan-brief.mjs|program_status,run_status\n', stale.stderr);
  const r = zsh(fx, [
    'ORBIT_CHAIN_PLANS=kept; source "$OPS_DIR/agents.zsh"; _orbit_here; print -r -- "$ORBIT_CHAIN_PLANS"',
    'touch -t 203001010000 "$ORBIT_MAIN/.orbit/config.json"; _orbit_here; print -r -- "$ORBIT_CHAIN_PLANS"',
  ].join('\n'));
  assert.equal(r.stdout, 'kept\ndocs/batches\n', r.stderr);
});

// ── 10. The BACKLOG pick syncs first ──

test('the BACKLOG pick syncs the main checkout first and refuses to dispatch from one it cannot sync (source)', () => {
  const select = readFileSync(join(OPS, 'backlog.zsh'), 'utf8').match(/^_task_select\(\) \{[^\n]*\n([\s\S]*?)^\}$/m)[1];
  const sync = select.indexOf('_main_sync >&2 || print -r -- "$REPLY" > "$c/stale"');
  assert.ok(sync > 0 && sync < select.indexOf('eval "$rows'), 'the view syncs before it draws, for every caller');
  const pick = fn('_task_pick');
  assert.ok(pick.indexOf('[[ -s $c/stale ]] && stale=$(<"$c/stale")') < pick.indexOf('rm -rf "$c"\n'));
  assert.ok(pick.indexOf('if [[ -n $stale ]]; then') < pick.indexOf('engine=$(printf'), 'refused before the agent choice: Claude and Codex alike');
  assert.doesNotMatch(SRC, /Dispatch anyway/, 'never offers to dispatch from a stale checkout');
  const sync2 = fn('_main_sync');
  assert.match(sync2, /launch-lock\.mjs.*--sync "\$ORBIT_MAIN" "\$ORBIT_BASE"/, 'all main fast-forwards take the shared launch lock');
  assert.match(sync2, /REPLY=\$result/, 'the shared sync failure is reported to the dispatch guard');
  assert.doesNotMatch(sync2, /read -q/, 'it never asks');
});

test('the BACKLOG pick syncs the main checkout first on the Claude and the Codex paths; one it cannot sync is inspection only', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  // fzf notes the main checkout's HEAD as the view opens; FZF_PICK picks a row
  writeFileSync(join(fx.base, 'bin', 'fzf'), `#!${process.execPath}\nconst fs = require('fs'); fs.readFileSync(0);\n` +
    "const head = require('child_process').execFileSync('git', ['-C', process.env.ORBIT_MAIN, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();\n" +
    "fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'fzf', head, argv: process.argv.slice(2) }) + '\\n');\n" +
    // FZF_PICK: d in the row's full view, which leaves the row in the view's <cache>/pick (the agent choice prints it)
    "const enter = process.argv.find((a) => a.startsWith('--bind=enter:execute('));\n" +
    "if (process.env.FZF_PICK && enter) { fs.writeFileSync(enter.match(/_backlog_open (\\S+)/)[1] + '/pick', process.env.FZF_PICK.split('\\t').slice(0, 2).join('\\t') + '\\n'); process.exit(0); }\n" +
    'if (process.env.FZF_PICK) { console.log(process.env.FZF_PICK); process.exit(0); }\nprocess.exit(130);\n');
  const seed = join(fx.base, 'seed');
  fx.git('clone', '-q', '--no-hardlinks', '-b', 'staging', join(fx.base, 'origin.git'), seed); hermeticGit(seed);
  const advance = (m) => { fx.git('-C', seed, 'commit', '-q', '--allow-empty', '-m', m); fx.git('-C', seed, 'push', '-q', 'origin', 'staging'); return fx.git('-C', seed, 'rev-parse', 'HEAD').trim(); };
  const pick = (engine, env = {}) => zsh(fx, `_backlog_guard() { print -r -- $'dispatch\\t\\t'; }\n_task_pick ${engine}`, { env });   // the guard is not under test
  for (const engine of ['claude', 'codex']) {
    const sha = advance(engine);
    const r = pick(engine);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(fx.calls('fzf').at(-1).head, sha, `${engine}: the view opened on the fast-forwarded checkout`);
  }
  const head = advance('while dirty');
  writeFileSync(join(fx.main, 'stray.txt'), 'uncommitted');
  const chosen = { FZF_PICK: `${TASK.id}\t${TASK.title}\tx` };
  for (const engine of ['claude', 'codex']) {
    const r = pick(engine, chosen);
    assert.match(r.stdout, new RegExp(`${TASK.id} not dispatched: the main checkout has uncommitted changes`), r.stderr + r.stdout);
    assert.match(fx.calls('fzf').at(-1).argv.find((a) => a.startsWith('--header=')), /not synced with origin\/staging: the main checkout has uncommitted changes/);
  }
  assert.notEqual(fx.git('-C', fx.main, 'rev-parse', 'HEAD').trim(), head, 'local changes are never fast-forwarded over');
  rmSync(join(fx.main, 'stray.txt'));
  fx.git('-C', fx.main, 'remote', 'set-url', 'origin', join(fx.base, 'missing.git'));
  const r = pick('codex', chosen);
  assert.match(r.stdout, new RegExp(`${TASK.id} not dispatched: could not fetch origin/staging`));
  assert.doesNotMatch(r.stdout + r.stderr, /anyway/i);
  assert.deepEqual([fx.calls('claude'), existsSync(join(fx.main, '.claude', 'worktrees')), existsSync(fx.env.ORBIT_WT)], [[], false, false], 'no session, no worktree');
});

test('wt clean stops only finished background sessions and keeps worktrees whose session is working or blocked', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const states = { a: 'idle', b: 'working', c: 'blocked', d: 'done', e: null };
  const wt = (k) => join(fx.main, '.claude', 'worktrees', k);
  for (const k of Object.keys(states)) fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${k}`, wt(k), 'origin/staging');
  const head = fx.git('-C', fx.main, 'rev-parse', 'origin/staging').trim();
  fx.merged(Object.keys(states).map((k, i) => [`chore/${k}`, 11 + i, head]));   // the merged-PR guard passes
  const live = Object.entries(states).filter(([, s]) => s).map(([k, s], i) => ({ k, s, pid: 101 + i }));
  const r = zsh(fx, '_wt_clean', {
    roots: live.map(({ k, pid }) => `${wt(k)}\tclaude bg (pid ${pid})`).join('\n'),
    sessions: live.map(({ k, s, pid }) => `${pid}\tsess-${k}\t${s}`).join('\n'),
  });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(fx.calls('claude').map((c) => c.argv.join(' ')).sort(), ['stop sess-a', 'stop sess-d'], 'only finished sessions are stopped');
  for (const k of ['a', 'd', 'e']) assert.ok(!existsSync(wt(k)), `${k} (${states[k] ?? 'no session'}) is removed`);
  for (const k of ['b', 'c']) assert.ok(existsSync(wt(k)), `${k} (${states[k]}) is kept`);
  const branches = fx.git('-C', fx.main, 'branch', '--format=%(refname:short)').split('\n');
  assert.deepEqual(branches.filter((b) => b.startsWith('chore/')).sort(), ['chore/b', 'chore/c']);
  assert.match(r.stdout, /keep: agent running: claude bg \(pid 102\)/);
  assert.match(r.stdout, /keep: agent running: claude bg \(pid 103\)/);
});

// Exercise the real provider query after zsh() replaces its process probes. Never run a real Claude.
const realBgSessions = `_bg_sessions() {\n${fn('_bg_sessions')}\n}`;
test('_bg_sessions requests all rows and emits cwd (source)', () => {
  assert.match(fn('_bg_sessions'), /claude agents --json --all/);
  assert.match(fn('_bg_sessions'), /"pid", "id", "state", "cwd"/);
});
function agentRows(fx, rows) {
  writeFileSync(join(fx.base, 'rows.json'), JSON.stringify(rows));
  writeFileSync(join(fx.base, 'bin', 'claude'), `#!${process.execPath}
const fs = require('fs'), cp = require('child_process'), path = require('path');
const argv = process.argv.slice(2), rows = JSON.parse(fs.readFileSync(path.join(process.env.STUB_BASE, 'rows.json')));
if (argv[0] === 'agents') {
  console.log(JSON.stringify(argv.includes('--all') ? rows : rows.filter(r => r.pid || ['working', 'blocked'].includes(r.state))));
} else {
  const row = rows.find(r => r.id === argv[1]);
  const listing = cp.execFileSync('git', ['-C', process.env.ORBIT_MAIN, 'worktree', 'list', '--porcelain'], {encoding: 'utf8'});
  const lock = listing.split('\\n\\n').find(r => r.startsWith('worktree ' + row.cwd + '\\n')) || '';
  fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({tool: 'claude', argv, folder: fs.existsSync(row.cwd), locked: lock.includes('\\nlocked'), transition: fs.existsSync(path.join(process.env.ORBIT_MAIN, '.git', 'orbit-owner.lock'))}) + '\\n');
  if (argv[0] === 'rm') {
    if (process.env.STUB_RM_FAIL) process.exit(1);
    if (process.env.STUB_RESERVE) cp.execFileSync('git', ['-C', process.env.ORBIT_MAIN, 'worktree', 'lock', '--reason', 'orbit:launch=new', row.cwd]);
    if (process.env.STUB_RM_FOLDER) fs.rmSync(row.cwd, {recursive: true, force: true});
  }
}
`);
}
// The row's session lock names a live process (this test's), so the probe's sweep of ended sessions' locks
// (BF-MWTFMEIHMRWH) leaves it for wt clean to judge and release.
const ROW_LOCK = `orbit:session=finished@${process.pid}`;
function rowWorktree(fx, name = 'row') {
  const dir = join(fx.main, '.claude', 'worktrees', name);
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${name}`, dir, 'origin/staging');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', ROW_LOCK, dir);
  fx.merged([[`chore/${name}`, 51, fx.git('-C', fx.main, 'rev-parse', 'HEAD').trim()]]);
  return dir;
}

test('_bg_sessions lists completed rows with their folder', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  agentRows(fx, ['done', 'failed', 'stopped'].map(state => ({id: state, kind: 'background', state, cwd: fx.main})));
  const r = zsh(fx, `${realBgSessions}\n_bg_sessions`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, ['done', 'failed', 'stopped'].map(state => `\t${state}\t${state}\t${fx.main}\n`).join(''));
});

test('wt clean removes the Agent View row', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const dir = rowWorktree(fx);
  const row = (id, state, cwd, pid) => ({id, state, cwd, pid, kind: 'background'});
  const other = join(fx.main, '.claude', 'worktrees', 'other'), blocked = join(fx.main, '.claude', 'worktrees', 'blocked');
  for (const [name, folder] of [['other', other], ['blocked', blocked]]) {
    fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${name}`, folder, 'origin/staging');
  }
  agentRows(fx, [row('done', 'done', dir), row('live', 'done', dir, 101),
    row('other', 'working', other), row('blocked', 'blocked', blocked), row('main', 'done', fx.main), row('gone', 'stopped', join(fx.base, 'gone'))]);
  const stubs = {roots: `${dir}\tclaude bg (pid 101)`};
  const dry = zsh(fx, `${realBgSessions}\n_wt_clean -n`, stubs);
  assert.equal(dry.status, 0, dry.stderr);
  assert.deepEqual(fx.calls('claude'), []);
  const r = zsh(fx, `${realBgSessions}\n_wt_clean`, stubs);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const calls = fx.calls('claude');
  assert.deepEqual(calls.map(c => c.argv), [['stop', 'live'], ['rm', 'done'], ['rm', 'live']]);
  assert.equal(calls[0].locked, true, 'stop precedes unlock');
  for (const c of calls.filter(c => c.argv[0] === 'rm')) {
    assert.equal(c.folder, true, 'rm precedes the folder move');
    assert.equal(c.locked, false, 'rm follows the Orbit unlock');
    assert.equal(c.transition, false, 'Claude never holds the transition lock');
  }
  assert.equal(existsSync(dir), false);
  assert.ok(existsSync(other) && existsSync(blocked), 'processless working and blocked rows keep their own worktrees');
});

test('a session row that cannot be removed keeps the worktree and its lock', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const dir = rowWorktree(fx);
  agentRows(fx, [{id: 'done', kind: 'background', state: 'done', cwd: dir}]);
  const r = zsh(fx, `${realBgSessions}\n_wt_clean`, {env: {STUB_RM_FAIL: '1'}});
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /could not remove session row/);
  assert.ok(existsSync(dir));
  assert.ok(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').includes(`locked ${ROW_LOCK}`));
  assert.match(fx.git('-C', fx.main, 'branch', '--list', 'chore/row'), /chore\/row/);
});

for (const state of ['working', 'blocked', 'idle', 'failed', 'stopped']) {
  test(`wt clean handles a processless ${state} row by cwd`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const dir = rowWorktree(fx);
    // A child cwd still belongs to this worktree, even after that child folder disappears.
    agentRows(fx, [{id: state, kind: 'background', state, cwd: join(dir, 'child folder'), pid: null}]);
    const r = zsh(fx, `${realBgSessions}\n_wt_clean`);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const busy = ['working', 'blocked'].includes(state);
    assert.equal(existsSync(dir), busy);
    assert.deepEqual(fx.calls('claude').map(c => c.argv), ['failed', 'stopped'].includes(state) ? [['rm', state]] : []);
    if (busy) assert.match(r.stdout, /keep: agent running/);
  });
}

for (const scenario of ['dirty', 'no merged PR', 'brainstorm', 'missing cwd', 'similar path']) {
  test(`wt clean does not remove a row for ${scenario}`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const dir = rowWorktree(fx);
    if (scenario === 'dirty') writeFileSync(join(dir, 'untracked'), 'keep');
    if (scenario === 'no merged PR') fx.merged([]);
    if (scenario === 'brainstorm') {
      fx.git('-C', fx.main, 'worktree', 'unlock', dir);
      fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:brainstorm=fixture', dir);
    }
    agentRows(fx, [{id: 'done', kind: 'background', state: 'done', cwd: scenario === 'missing cwd' ? undefined : scenario === 'similar path' ? `${dir}-other` : dir}]);
    const r = zsh(fx, `${realBgSessions}\n_wt_clean`);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.deepEqual(fx.calls('claude'), []);
    if (['dirty', 'no merged PR'].includes(scenario)) assert.ok(existsSync(dir));
  });
}

for (const scenario of ['Claude deletes folder', 'launch reserves during rm', 'move fails']) {
  test(`row removal: ${scenario}`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const dir = rowWorktree(fx);
    agentRows(fx, [{id: 'done', kind: 'background', state: 'done', cwd: dir}]);
    const blockMove = scenario === 'move fails' ? `mv() { [[ $1 == ${JSON.stringify(dir)} ]] && return 1; command mv "$@"; }` : '';
    const r = zsh(fx, `${realBgSessions}\n${blockMove}\n_wt_clean`, {env: {
      STUB_RM_FOLDER: scenario === 'Claude deletes folder' ? '1' : '',
      STUB_RESERVE: scenario === 'launch reserves during rm' ? '1' : '',
    }});
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.deepEqual(fx.calls('claude').map(c => c.argv), [['rm', 'done']]);
    const listing = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
    if (scenario === 'Claude deletes folder') {
      assert.equal(existsSync(dir), false);
      assert.ok(!listing.includes(dir));
      assert.match(r.stdout, /removed 1/);
      assert.equal(fx.git('-C', fx.main, 'branch', '--list', 'chore/row'), '');
    } else {
      assert.ok(existsSync(dir));
      assert.ok(listing.includes(scenario === 'move fails' ? `locked ${ROW_LOCK}` : 'locked orbit:launch=new'), listing);
      assert.match(r.stdout, scenario === 'move fails' ? /could not move the folder/ : /its lock changed after it was judged/);
    }
  });
}

test('worktree picker refresh: idle gating and manual reload enumerate current worktrees', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const wt = (k) => join(fx.main, '.claude', 'worktrees', k);
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/early', wt('early'), 'origin/staging');
  const r = zsh(fx, '_wt_pick');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [call] = fx.calls('fzf');
  assert.match(call.stdin, new RegExp(`^${wt('early')}\\t`, 'm'), 'the first list has the early worktree');
  const bind = (prefix) => call.argv.find((a) => a.startsWith(`--bind=${prefix}`))?.slice(`--bind=${prefix}`.length);
  const action = bind('ctrl-r:');
  assert.match(action, /^unbind\(every\(10\)\)\+unbind\(ctrl-r\)\+bg-cancel\+reload-sync\((.*)\)$/);
  const reloadCommand = action.slice(action.indexOf('reload-sync(') + 'reload-sync('.length, -1);
  // every(N) asks for that same reload only once the keyboard has been idle for 3 seconds
  const timer = bind('every(10):bg-transform:');
  const idle = (secs) => spawnSync('zsh', ['-f', '-c', timer], { encoding: 'utf8', env: { ...fx.env, FZF_IDLE_TIME: String(secs) } }).stdout.trim();
  assert.equal(idle(5), action);
  assert.equal(idle(1), '');
  // fzf runs the reload in a fresh shell: it must see the tree as it is now, not as it was
  fx.git('-C', fx.main, 'worktree', 'remove', wt('early'));
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/late', wt('late'), 'origin/staging');
  const rows = spawnExited('zsh', ['-f', '-c', reloadCommand], { cwd: fx.main, encoding: 'utf8', env: fx.env });
  assert.equal(rows.status, 0, rows.stderr);
  assert.match(rows.stdout, /^__task__\t/, 'the new-task row stays first');
  assert.match(rows.stdout, new RegExp(`^${wt('late')}\\t`, 'm'));
  assert.doesNotMatch(rows.stdout, new RegExp(wt('early')));
});

test("wt mint mints through the project's mint command and opens Claude on its mintBrief", { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const title = 'Fixture mint';
  const desc = 'The fixture needs minting. Done: it is minted.';
  const branch = 'chore/mint-fixture-mint';
  const dir = join(fx.env.ORBIT_WT, branch.replaceAll('/', '-'));
  // stub scripts/mint-task.sh: log {cwd, argv}, make the worktree folder, print the result like the real one
  const stub = join(fx.main, 'scripts', 'mint-task.sh');
  writeFileSync(stub, `#!${process.execPath}\nconst fs = require('fs');\n` +
    `fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'mint-task', cwd: process.cwd(), argv: process.argv.slice(2) }) + '\\n');\n` +
    `fs.mkdirSync(${JSON.stringify(dir)}, { recursive: true });\n` +
    `console.log(JSON.stringify({ id: ${JSON.stringify(TASK.id)}, branch: ${JSON.stringify(branch)}, worktree: ${JSON.stringify(dir)} }));\n`);
  chmodSync(stub, 0o755);
  // The name box reads the terminal: with fzf present it is the shared Ops input box (ops_fzf --mode
  // input, pinned by ops-ui.test.mjs), without it _ops_vared; the stubs type the title.
  // The description comes from $EDITOR on a temp file: the stub editor types it above the scissors line
  // (ops-backlog.test.mjs drives the long and failing cases). _agent_tab opens a Ghostty tab: the stub
  // records its role, folder, title and command.
  const tab = join(fx.base, 'tab');
  const editor = join(fx.base, 'editor.sh');
  writeFileSync(editor, '#!/bin/sh\n{ printf \'%s\\n\' "$FIXTURE_DESC"; cat "$1"; } > "$1.new" && mv "$1.new" "$1"\n');
  chmodSync(editor, 0o755);
  const r = zsh(fx, [
    `ops_fzf() { print -r -- '${title}'; }`,
    `_ops_vared() { REPLY='${title}'; }`,
    `_agent_tab() { print -rl -- "$1" "$2" "$3" > ${JSON.stringify(tab)}; print -r -- "$4" > ${JSON.stringify(`${tab}.cmd`)}; }`,
    '_wt_mint',
  ].join('\n'), { env: { EDITOR: editor, FIXTURE_DESC: desc } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const [call, ...more] = fx.calls('mint-task');
  assert.equal(more.length, 0, 'one mint');
  assert.equal(call.cwd, fx.main);
  assert.deepEqual(call.argv, ['--root', fx.env.ORBIT_WT, title]);
  assert.deepEqual(readFileSync(tab, 'utf8').split('\n').slice(0, 3), ['claude', dir, `🟠 mint ${TASK.id}`], 'role, folder, tab title');
  // the tab runs the command it is given: split it as the shell will, and take claude's one argument
  const run = spawnExited('zsh', ['-f', '-c', 'args=( ${(z)"$(<$1)"} ); print -r -- ${(Q)args[-1]}', 'zsh', `${tab}.cmd`], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const unquoted = run.stdout;
  const expected = spawnExited(process.execPath, [join(fx.main, 'scripts', 'mint-task-brief.mjs'), TASK.id, branch, dir, title, desc], { encoding: 'utf8' });
  assert.equal(expected.status, 0, expected.stderr);
  assert.equal(unquoted, expected.stdout, 'claude starts on the project\'s brief, with the description, byte for byte');
  assert.ok(unquoted.includes(`> ${desc}`), 'the description reached the brief');
});

// Prompt failures must cancel even if the terminal left a valid partial answer.
for (const [label, action, answers, failedPrompt] of [
  ['mint title', '_wt_mint', ['Fixture mint'], 1],
  ['brainstorm topic', '_wt_brainstorm', ['Fixture idea', 'codex'], 1],
  ['brainstorm agent', '_wt_brainstorm', ['Fixture idea', 'codex'], 2],
  ['program action', '_wt_batch', ['run_status'], 1],
  ['memory action', '_ops_memory', ['review'], 1],
]) {
  test(`no-fzf ${label}: a failed prompt cancels before acting on a partial answer`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const temp = join(fx.base, 'prompt-cache'); mkdirSync(temp);
    const result = join(fx.base, 'prompt-result');
    const r = zsh(fx, [
      'function command { [[ $1 == -v && $2 == fzf ]] && return 1; builtin command "$@"; }',
      `answers=(${answers.map(s => JSON.stringify(s)).join(' ')}); prompts=0`,
      `_ops_vared() { (( ++prompts )); REPLY=$answers[$prompts]; (( prompts != ${failedPrompt} )); }`,
      // Model the same terminal result for a caller that still uses bare vared.
      'vared() { local field=${@[-1]} rc; _ops_vared "$2"; rc=$?; eval "$field=\\$REPLY"; return $rc; }',
      '_wt_mint_desc() { print unexpected-description; return 1; }',
      '_bs_refresh() { print -u2 unexpected-refresh; return 1; }',
      '_wt_batch_status() { print unexpected-run; }',
      '_ops_memory_review() { print unexpected-review; }',
      `${action}; print -r -- "rc=$?"`,
    ].join('\n'), { env: { TMPDIR: temp, OPS_MEMORY_DIR: join(fx.base, 'memory'), OPS_RESULT_FILE: result } });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(existsSync(result) && readFileSync(result, 'utf8').trim(), 'cancelled');
    assert.match(r.stdout, /rc=0/);
    assert.doesNotMatch(r.stdout + r.stderr, /unexpected-/);
    assert.deepEqual(readdirSync(temp).filter(s => s.startsWith('ops-memory.')), [], 'the cancelled memory browser releases its temporary cache');
  });
}

test('no-fzf action prompts dispatch the answer returned by _ops_vared', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const r = zsh(fx, [
    'function command { [[ $1 == -v && $2 == fzf ]] && return 1; builtin command "$@"; }',
    '_ops_vared() { REPLY=run_status; }; _wt_batch_status() { print selected-run; }; _wt_batch',
    '_ops_vared() { REPLY=review; }; _ops_memory_review() { print selected-review; }; _ops_memory',
  ].join('\n'), { env: { OPS_MEMORY_DIR: join(fx.base, 'memory') } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /^selected-run$/m);
  assert.match(r.stdout, /^selected-review$/m);
});

// ── 6. The CLEAN UP view ──

const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

test('fit and visibleWidth share Unicode terminal cells, ignore ANSI and cut with …', () => {
  assert.equal(visibleWidth('\x1b[1m🟣 codex\x1b[0m'), 8);
  const cut = fit('\x1b[1m🟣 codex 4275 working\x1b[0m', 10);
  assert.equal(visibleWidth(cut), 10);
  assert.ok(plain(cut).endsWith('…'));
  assert.equal(prState({ statusCheckRollup: [{ conclusion: 'SUCCESS' }, { conclusion: 'SKIPPED' }], mergeStateStatus: 'CLEAN' }), 'checks green');
  assert.equal(prState({ statusCheckRollup: [{ conclusion: 'FAILURE' }, { status: 'IN_PROGRESS' }], mergeStateStatus: 'DIRTY' }), '1 failing, conflicts');
});

// A check run as gh prints it for a workflow job: its run id in detailsUrl, and when it started.
const runCheck = (run, status, conclusion, startedAt, name = 'ci-ok', workflowName = 'test') => ({ __typename: 'CheckRun',
  name, workflowName, status, conclusion, detailsUrl: `https://github.com/example/orbit/actions/runs/${run}/job/${run}1`, startedAt });

test('prState judges the checks by the newest workflow run on the head, not by every run GitHub keeps (#1233)', () => {
  // #1233 on 2026-11-10: run 42764789781 failed at 10:04, then run 42798261611 on the same head passed at 10:33.
  const oldFailure = runCheck(42764789781, 'COMPLETED', 'FAILURE', '2026-11-10T10:04:19Z');
  const newSuccess = runCheck(42798261611, 'COMPLETED', 'SUCCESS', '2026-11-10T10:33:20Z');
  assert.equal(prState({ statusCheckRollup: [oldFailure, newSuccess] }), 'checks green');
  assert.equal(prState({ statusCheckRollup: [newSuccess, oldFailure] }), 'checks green', 'in whatever order gh prints them');
  // The newest run still decides when it is pending or red.
  const oldSuccess = runCheck(100, 'COMPLETED', 'SUCCESS', '2026-11-10T10:00:00Z');
  assert.equal(prState({ statusCheckRollup: [oldSuccess, runCheck(200, 'COMPLETED', 'FAILURE', '2026-11-10T11:00:00Z')] }), '1 failing');
  assert.equal(prState({ statusCheckRollup: [oldSuccess, runCheck(200, 'IN_PROGRESS', '', '2026-11-10T11:00:00Z')] }), '1 pending');
  // Every check of the newest run counts, and each workflow keeps its own newest run.
  assert.equal(prState({ statusCheckRollup: [oldFailure, newSuccess, runCheck(42798261611, 'COMPLETED', 'FAILURE', '2026-11-10T10:33:20Z', 'test-ubuntu')] }), '1 failing');
  assert.equal(prState({ statusCheckRollup: [runCheck(50, 'COMPLETED', 'FAILURE', '2026-11-10T09:00:00Z', 'lint', 'lint'), newSuccess] }), '1 failing');
});

test('prState still counts a failure whose run cannot be placed', () => {
  const newSuccess = runCheck(42798261611, 'COMPLETED', 'SUCCESS', '2026-11-10T10:33:20Z');
  const unplaced = { __typename: 'CheckRun', name: 'ci-ok', workflowName: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'not a url' };
  assert.equal(prState({ statusCheckRollup: [newSuccess, unplaced] }), '1 failing');
  assert.equal(prState({ statusCheckRollup: [newSuccess, { __typename: 'StatusContext', context: 'deploy', state: 'ERROR' }] }), '1 failing');
});

// Records as _wt_clean --preview and agent_holds.mjs print them, and a git that answers from a table.
const NOW = 2_000_000_000;
const REC = [
  `AGENT\tcodex:10\tcodex\t10\t\tinteractive\tworking\t${NOW - 3 * 3600}\t/w/orch\t\tKant`,
  `AGENT\tclaude:20\tclaude\t20\t\tinteractive\tworking\t${NOW - 9 * 3600}\t/w/mint\tmint session\t`,
  `AGENT\tclaude:40\tclaude\t40\tclaude:20\tinteractive\tworking\t${NOW - 600}\t/w/unit\tunit 7\t`,
  `AGENT\tcodex:11\tcodex\t11\t\tinteractive\tdone\t${NOW - 14 * 3600}\t/w/batch\t\tHuygens`,
  `HOLD\t/w/orch\tcodex:10\tfolder\t${NOW}\tKant`,
  `HOLD\t/w/u11\tcodex:11\tworkdir\t${NOW - 3600}\tHuygens`,
  `HOLD\t/w/u7\tcodex:10\tedit\t${NOW - 120}\tKant`,
  `HOLD\t/w/refresh\tclaude:20\tcd\t${NOW - 300}\t`,
  'WT\t/w/elig\tchore/done\t1\t\t3m\t1h\t2h #1040\tstops finished session abc',
  'WT\t/w/orch\tfix/unit-6\t0\tT-AAAAAAAAAAAA T-BBBBBBBBBBBB\t0m\t9m\tnot yet\t\tagent\x1fcodex (pid 10)\tunmerged\x1f6',
  'WT\t/w/u7\tfix/unit-7\t0\t\t1m\t9m\tnot yet\t\theld\x1fcodex:10\tunmerged\x1f6\tdirty\x1f7 2',
  'WT\t/w/mint\tchore/mint\t0\t\t17m\t6h\tno own work\t\tagent\x1fclaude (pid 20)',
  'WT\t/w/refresh\tchore/mint-refresh\t0\tT-Q86S5BP5YD5V\t18m\t18m\tnot yet\t\theld\x1fclaude:20\tunmerged\x1f1',
  'WT\t/w/unit\tfix/chain-unit\t0\t\t1m\t1m\tnot yet\t\tagent\x1fclaude (pid 40)',
  'WT\t/w/free\tfix/old\t0\t\t2d\t2d\tnot yet\t\tlocked\x1fworking on it\tunmerged\x1f1',
  'WT\t/w/u11\tfix/unit-11\t0\t\t1h\t1h\tnot yet\t\tunmerged\x1f15\trest\x1fcodex:11',
].join('\n');
const GIT = {
  '/w/orch rev-list origin/staging..HEAD': 'a1\na2\na3\na4\na5\na6\n',
  '/w/orch rev-list origin/staging..HEAD --not --remotes': 'a4\na5\na6\n',
  '/w/u7 rev-list origin/staging..HEAD': 'a1\na2\na3\na4\na5\na6\n',
  '/w/u7 rev-list origin/staging..HEAD --not --remotes': 'a4\na5\na6\n',
  '/w/u7 rev-list --count HEAD --not --remotes fix/unit-6': '0\n',
  '/w/refresh rev-list origin/staging..HEAD': 'r1\n',
  '/w/free rev-list origin/staging..HEAD': 'f1\n',
  '/w/free rev-list origin/staging..HEAD --not --remotes': 'f1\n',
  '/w/u11 rev-list origin/staging..HEAD': Array.from({ length: 15 }, (_, i) => `u${i}`).join('\n'),
};
const fakeGit = (cwd, args) => {
  const k = `${cwd} ${args.join(' ')}`;
  if (k in GIT) return GIT[k];
  if (args[0] === 'rev-list' && args[1] === 'origin/staging..origin/fix/unit-5') return 'a1\na2\na3\n';
  if (args[0] === 'rev-list' && args[1] === 'origin/staging..origin/chore/mint-refresh') return 'r1\n';
  if (args[0] === 'rev-list' && args[1] === '--count') return '3\n';
  return '';
};
const PRS = [
  { number: 1042, headRefName: 'fix/unit-5', mergeStateStatus: 'CLEAN', statusCheckRollup: [{ conclusion: 'SUCCESS' }] },
  { number: 1043, headRefName: 'chore/mint-refresh', mergeStateStatus: 'BLOCKED', statusCheckRollup: [{ status: 'IN_PROGRESS' }] },
];

test('the clean-up view groups kept worktrees under the agent holding them and lists every blocker', () => {
  const out = render({ text: REC, width: 100, prs: PRS, git: fakeGit, now: NOW });
  const lines = out.split('\n').map(plain);
  for (const l of out.split('\n')) assert.ok(visibleWidth(l) <= 100, `wider than the pane: ${plain(l)}`);
  const at = (re) => { const i = lines.findIndex((l) => re.test(l)); assert.ok(i >= 0, `no line matches ${re}\n${lines.join('\n')}`); return i; };
  assert.match(lines[at(/^ELIGIBLE NOW \(1\)/)], /EDITED  COMMIT  MERGED\s*$/, 'the section heading carries the column titles');
  at(/^  ✓ chore\/done\s+3m\s+1h  2h #1040/);
  at(/^      session   stops finished session abc$/);
  at(/^KEPT \(7\)/);
  // the orchestrator envelopes its own folder and the worktree its sub-agent edits, stacked by commits
  const codex = at(/^🟣 codex 10 · working · up 3h · orch$/);
  assert.equal(lines[codex + 1], '│    subagents Kant');
  assert.match(lines[codex + 2], /^├─ fix\/unit-6 /);
  assert.equal(lines[codex + 3], '│    tasks     T-AAAAAAAAAAAA T-BBBBBBBBBBBB');
  assert.equal(lines[codex + 4], '│  ✗ agent     codex 10 runs in this folder');
  assert.equal(lines[codex + 5], '│  ✗ commits   6 not in staging: 3 in PR #1042 (checks green), 3 only local');
  assert.match(lines[codex + 6], /^└─ fix\/unit-7 /);
  assert.equal(lines[codex + 7], '   ✗ agent     Kant edited files here 2m ago');
  assert.equal(lines[codex + 8], '   ✗ commits   6 not in staging: 3 in PR #1042 (checks green), 3 only local (all also on fix/unit-6)');
  assert.equal(lines[codex + 9], '   ✗ files     7 uncommitted, 2 untracked');
  // a session envelopes the worktree it cd'd into and its chain unit agent, nested one level deeper
  const claude = at(/^🟠 claude 20 · working · up 9h · mint session$/);
  assert.match(lines[claude + 1], /^├─ chore\/mint\s+17m/);
  assert.equal(lines[claude + 2], '│  ✗ agent     claude 20 runs in this folder');
  assert.match(lines[claude + 3], /^├─ chore\/mint-refresh\s+18m/);
  assert.equal(lines[claude + 4], '│    tasks     T-Q86S5BP5YD5V');
  assert.equal(lines[claude + 5], '│  ✗ agent     claude 20 worked here by path (cd / git -C) 5m ago');
  assert.equal(lines[claude + 6], '│  ✗ commits   1 not in staging, all in PR #1043 (1 pending, blocked)');
  assert.equal(lines[claude + 7], '└─ 🟠 claude 40 · working · up 10m · unit 7');
  assert.match(lines[claude + 8], /^   └─ fix\/chain-unit\s+1m/);
  assert.equal(lines[claude + 9], '      ✗ agent     claude 40 runs in this folder');
  // what no live agent holds comes last, with every blocker
  const free = at(/^⚪ no live agent$/);
  assert.ok(free > codex && free > claude);
  assert.match(lines[free + 1], /^└─ fix\/old /);
  assert.equal(lines[free + 2], '   ✗ locked    working on it');
  assert.equal(lines[free + 3], '   ✗ commits   1 not in staging, only local');
  // an agent whose turn is done still groups what it worked in, on a plain line: it blocks nothing
  const batch = at(/^🟣 codex 11 · turn done · up 14h · batch$/);
  assert.ok(batch < free, 'agent groups come before the worktrees no live agent holds');
  assert.equal(lines[batch + 1], '│    subagents Huygens');
  assert.match(lines[batch + 2], /^└─ fix\/unit-11 /);
  assert.equal(lines[batch + 3], '     agent     Huygens ran commands here 1h ago; turn done, not blocking');
  assert.equal(lines[batch + 4], '   ✗ commits   15 not in staging, pushed, no PR');
  assert.equal(lines.at(-1), '1 eligible · 7 kept: 6 under 3 agents, 1 under no live agent');
});

test('the clean-up view cuts every line to a narrow pane instead of wrapping', () => {
  const out = render({ text: REC, width: 64, prs: PRS, git: fakeGit, now: NOW });
  for (const l of out.split('\n')) assert.ok(visibleWidth(l) <= 64, `wider than the pane: ${plain(l)}`);
  const ids = Array.from({ length: 14 }, (_, i) => `T-${String(i).padStart(12, '0')}`).join(' ');
  const tasks = plain(render({ text: `WT\t/w/x\tfix/x\t0\t${ids}\t1m\t1m\tnot yet\t\tlocked\x1f`, width: 80, git: () => '', now: NOW }))
    .split('\n').find((l) => l.includes('tasks'));
  assert.equal(parse(`WT\t/w/x\tfix/x\t0\t${ids}`).wts[0].tasks.length, 14);
  assert.match(tasks, /T-000000000000 .* \+\d+$/, 'a long task list ends in +N, on one line');
});

test('commitsText says when a worktree\'s local commits are all on another branch too', () => {
  const wt = { path: '/w/u7', branch: 'fix/unit-7' };
  assert.equal(commitsText(wt, { git: fakeGit, prs: null, others: ['fix/unit-6'] }), '6 not in staging: 3 pushed, 3 only local (all also on fix/unit-6)');
  assert.equal(commitsText({ path: '/w/none', branch: 'x' }, { git: fakeGit, prs: PRS, others: [] }), null, 'nothing ahead: no line');
});

test('wt clean judges every blocker, keeps what a live agent holds by path, and hands the preview to clean_view.mjs (source)', () => {
  const clean = fn('_wt_clean');
  for (const b of ['why+=(detached)', 'why+=("locked"', 'why+=("agent"', 'why+=("job"', 'why+=("held"', 'why+=("unmerged"', 'why+=("nested"', 'why+=("dirty"']) {
    assert.ok(clean.includes(b), `_wt_clean collects ${b}`);
  }
  assert.doesNotMatch(clean, /elif[^\n]*reason=/, 'no first-blocker-wins chain');
  assert.ok(clean.includes('[[ $rtype == HOLD ]] || continue'), 'holds come from agent_holds.mjs');
  assert.ok(clean.includes(`if [[ $hhow != child ]] && { (( \${finished[(Ie)$hkey]} )) || [[ $hkey =~ '^claude:([0-9]+)$' && -n \${bgdone[$match[1]]} ]]; }; then`),
    'an agent whose turn is done, or a finished background session, holds by path only to group; a process it started still blocks');
  assert.ok(clean.includes(`awk -F'\\t' '$1 == "AGENT" && ($7 == "done" || $7 == "idle") {print $2}'`), 'turn done = agent_holds.mjs status done or idle');
  assert.ok(clean.includes('OPS_PRS_FILE=$_OPS_PRS node "$OPS_DIR/clean_view.mjs"'));
  assert.match(menuFn('_ops_preview'), /node "\$OPS_DIR\/for_you.mjs" worktrees "\$2"/, 'the Ops pane shares local facts; --preview keeps the full cleanup view');
  assert.doesNotMatch(SRC, /_wtc_/, 'the old printf rows are gone');
});

test('wt clean releases Orbit session locks: an agent-free orbit-locked worktree goes, another lock keeps one, a hand-deleted one is pruned', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const wt = (k) => join(fx.main, '.claude', 'worktrees', k);
  for (const k of ['owned', 'foreign', 'deleted', 'launching', 'expired']) fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${k}`, wt(k), 'origin/staging');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=sess-done', wt('owned'));
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:launch=${Date.now()}`, wt('launching'));
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:launch=${Date.now() - 11 * 60 * 1000}`, wt('expired'));
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'ops brainstorm space', wt('foreign'));
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', 'orbit:session=codex:1', wt('deleted'));
  rmSync(wt('deleted'), { recursive: true, force: true });
  const r = zsh(fx, '_wt_clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const list = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
  assert.ok(!list.includes(wt('owned')) && !existsSync(wt('owned')), `the orbit-locked worktree is removed: ${plain(r.stdout)}`);
  assert.match(plain(r.stdout), /chore\/owned +✓ removed/);
  assert.match(list, new RegExp(`worktree ${wt('foreign')}\\n[^]*?locked ops brainstorm space`), 'another lock keeps its worktree');
  assert.match(plain(r.stdout), /chore\/foreign +· keep: locked/);
  assert.ok(!list.includes(wt('deleted')), 'a hand-deleted folder with an Orbit lock is unlocked and pruned');
  assert.ok(list.includes(wt('launching')) && existsSync(wt('launching')), 'a launch still starting keeps its worktree');
  assert.match(plain(r.stdout), /chore\/launching +· keep: locked \(launching\)/);
  assert.ok(!list.includes(wt('expired')) && !existsSync(wt('expired')), 'an expired launch lock is released');
  assert.match(plain(r.stdout), /chore\/expired +✓ removed/);
});

test('BF-MVFY8EG09GCY: wt clean reads the same inspection and write holds as dispatch', { skip: NO_ZSH }, (t) => {
  const fx = fixture(); t.after(fx.cleanup);
  const target = join(fx.main, '.claude', 'worktrees', 'inspected');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/inspected', target, 'origin/staging');
  const own = join(fx.base, 'inspector'), sessions = join(fx.base, 'hold-sessions'), projects = join(fx.base, 'hold-projects');
  for (const dir of [own, sessions, join(projects, '-enc')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(sessions, '105.json'), JSON.stringify({ sessionId: 's-105', status: 'busy', cwd: own }));
  const procs = join(fx.base, 'hold-procs.json');
  writeFileSync(procs, JSON.stringify([{ pid: 105, ppid: 1, args: 'claude', cwd: own }]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: projects };
  for (const [command, held] of [['git -C TARGET status --short', false], ['git -C TARGET add .', true], ['cd TARGET && git status', true]]) {
    writeFileSync(join(projects, '-enc', 's-105.jsonl'), JSON.stringify({ timestamp: '2026-10-23T00:00:00Z', cwd: own,
      message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: command.replace('TARGET', target) } }] } }));
    const holds = format(collect({ worktrees: [fx.main, own, target], main: fx.main, env }));
    const r = zsh(fx, '_wt_clean -n', { holds });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    if (held) assert.match(plain(r.stdout), /keep: held by claude:105/, command);
    else assert.match(plain(r.stdout), /chore\/inspected +✓ would remove/, command);
    assert.ok(existsSync(target), 'the dry run preserves the worktree');
  }
});

test('wt clean keeps a launch-locked worktree when the owner query prints nothing', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const wt = join(fx.main, '.claude', 'worktrees', 'unknown');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/unknown', wt, 'origin/staging');
  fx.git('-C', fx.main, 'worktree', 'lock', '--reason', `orbit:launch=${Date.now() - 11 * 60 * 1000}`, wt);
  const r = zsh(fx, '_wt_owner() { return 1; }\n_wt_clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(existsSync(wt), `kept: ${plain(r.stdout)}`);
  assert.match(plain(r.stdout), /chore\/unknown +· keep: locked \(launching\)/);
});

for (const { delay, age } of [{ delay: 0, age: '1m' }, { delay: 61, age: '2m' }]) {
test(`wt clean keeps a landed worktree a live agent works in by path, and the preview lists every blocker${delay ? ' (delayed-age across a minute)' : ''}`, { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const wt = (k) => join(fx.main, '.claude', 'worktrees', k);
  for (const k of ['held', 'free', 'finished', 'busy', 'rested', 'running']) fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${k}`, wt(k), 'origin/staging');
  fx.git('-C', wt('busy'), 'commit', '-q', '--allow-empty', '-m', 'wip');
  writeFileSync(join(wt('busy'), '.gitignore'), '.claude/\nmore\n');
  // Only the renderer reads fixture time; Git, shell polling and deadlines stay real.
  const now = 2_000_000_000;
  const clock = readerClock(fx.base, join(OPS, 'clean_view.mjs'), (now + delay) * 1000);
  const holds = [
    `AGENT\tcodex:9\tcodex\t9\t\tinteractive\tworking\t${now - 60}\t/elsewhere\t\tKant`,
    `HOLD\t${wt('held')}\tcodex:9\tworkdir\t${now - 60}\tKant`,
    `HOLD\t${wt('finished')}\tclaude:77\tcd\t${now - 60}\t`,
    // codex 8's turn is done: what it worked in by path goes, a process it left running keeps its folder
    `AGENT\tcodex:8\tcodex\t8\t\tinteractive\tdone\t${now - 3600}\t/elsewhere\t\tHuygens`,
    `HOLD\t${wt('rested')}\tcodex:8\tworkdir\t${now - 600}\tHuygens`,
    `HOLD\t${wt('running')}\tcodex:8\tchild\t${now}\t`,
  ].join('\n');
  const opts = { holds, sessions: '77\tsess-f\tidle', env: { FZF_PREVIEW_COLUMNS: '100' } };
  const pv = zsh(fx, `${clock.shell}\n_wt_clean --preview`, opts);
  assert.equal(pv.status, 0, pv.stderr + pv.stdout);
  const lines = plain(pv.stdout).split('\n');
  assert.ok(lines.some((l) => /^ELIGIBLE NOW \(3\)/.test(l)), pv.stdout);
  assert.ok(lines.some((l) => /^  ✓ chore\/rested /.test(l)), 'a by-path hold of an agent whose turn is done does not block');
  assert.ok(lines.some((l) => /^  ✓ chore\/free /.test(l)) && lines.some((l) => /^  ✓ chore\/finished /.test(l)), 'a finished background session holds nothing');
  const assertHold = (out) => {
    const rows = plain(out).split('\n');
    const codex = rows.findIndex((l) => new RegExp(`^🟣 codex 9 · working · up ${age} · elsewhere$`).test(l));
    assert.ok(codex > 0, out);
    assert.match(rows[codex + 2], /^└─ chore\/held /);
    assert.match(rows[codex + 3], new RegExp(`✗ agent {5}Kant ran commands here ${age} ago$`));
  };
  assertHold(pv.stdout);
  const free = lines.findIndex((l) => /^⚪ no live agent$/.test(l));
  assert.match(lines[free + 1], /^└─ chore\/busy /);
  assert.match(lines[free + 2], /✗ commits {3}1 not in staging, only local$/);
  assert.match(lines[free + 3], /✗ files {5}1 uncommitted$/);
  for (const l of pv.stdout.split('\n')) assert.ok(visibleWidth(l) <= 100, `wider than the pane: ${plain(l)}`);
  // the Ops menu's pane is the same judgement as counts and names (CLEAN UP itself prints every blocker)
  const sum = plain(zsh(fx, '_ops_preview __worktrees__', opts).stdout);
  assert.match(sum, /^3 eligible now · 3 kept {2}\(.*not in staging 1.*\)$/m, sum);
  for (const k of ['rested', 'free', 'finished']) assert.match(sum, new RegExp(`^  ✓ chore/${k}$`, 'm'));
  assert.doesNotMatch(sum, /chore\/(held|busy|running)/, 'kept worktrees are counted, not listed');

  const dry = zsh(fx, '_wt_clean -n', opts);
  assert.equal(dry.status, 0, dry.stderr);
  const eligible = (out) => [...plain(out).matchAll(/^  ✓ (\S+)/gm)].map((m) => m[1]).sort();
  assert.deepEqual([...plain(dry.stdout).matchAll(/\] (\S+) +✓ would remove/g)].map((m) => m[1]).sort(), eligible(pv.stdout), 'preview and dry run agree on eligibility');
  assert.match(dry.stdout, /keep: held by codex:9 \(works here by path\)/);
  const stale = zsh(fx, `${clock.shell}\n_wt_clean --preview`, { ...opts, holds: holds.replaceAll('codex:9', 'codex:19').replace('\tcodex\t9\t', '\tcodex\t19\t') });
  assert.equal(stale.status, 0, stale.stderr);
  assert.throws(() => assertHold(stale.stdout), assert.AssertionError, 'a stale agent identity cannot satisfy the hold check');
  const missing = zsh(fx, `${clock.shell}\n_wt_clean --preview`, { ...opts, holds: holds.split('\n').filter((l) => !l.startsWith(`HOLD\t${wt('held')}\t`)).join('\n') });
  assert.equal(missing.status, 0, missing.stderr);
  assert.throws(() => assertHold(missing.stdout), assert.AssertionError, 'an absent hold cannot satisfy the hold check');
  assert.ok(eligible(missing.stdout).includes('chore/held'), 'without its hold the landed worktree is eligible');

  const r = zsh(fx, '_wt_clean', opts);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  for (const k of ['held', 'busy', 'running']) assert.ok(existsSync(wt(k)), `${k} is kept`);
  for (const k of ['free', 'finished', 'rested']) assert.ok(!existsSync(wt(k)), `${k} is removed`);
  assert.match(r.stdout, /keep: held by codex:9 \(works here by path\)/);
  assert.match(r.stdout, /keep: held by codex:8 \(works here by path\)/, 'a process it started still runs in running');
  assert.match(r.stdout, /keep: unmerged: 1 commit\(s\) not in origin\/staging; uncommitted changes \(1 files\)/, 'every blocker, not just the first');
});
}

// words(cmd): the words a shell makes of a command line (the tab evals it), env prefixes included.
function words(cmd, shell = 'sh') {
  const r = spawnExited(shell, ['-c', 'eval "set -- $1"; printf "%s\\0" "$@"', shell, cmd], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.split('\0').slice(0, -1);
}

// ── 9. CLEAN UP ends finished interactive sessions ──

// sitting(fx, agents, stays): a landed worktree chore/<k> per agent [k, tool, pid, status], each with that
// live interactive agent in it, as zsh() stubs: roots and holds as _agent_roots and agent_holds.mjs print
// them, and fake processes (parent pid 9<pid>) that die on the first signal unless their pid is in stays.
function sitting(fx, agents, stays = []) {
  const now = Math.floor(Date.now() / 1000);
  const wt = (k) => join(fx.main, '.claude', 'worktrees', k);
  for (const [k] of agents) fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${k}`, wt(k), 'origin/staging');
  return {
    wt,
    roots: agents.map(([k, tool, pid]) => `${wt(k)}\t${tool} (pid ${pid})`).join('\n'),
    holds: agents.flatMap(([k, tool, pid, st]) => [`AGENT\t${tool}:${pid}\t${tool}\t${pid}\t\tinteractive\t${st}\t${now - 60}\t${wt(k)}\t\t`,
      `HOLD\t${wt(k)}\t${tool}:${pid}\tfolder\t${now}\t`]).join('\n'),
    procs: agents.map(([k, tool, pid]) => `${pid}\t9${pid}\t${tool}\t${wt(k)}\t${stays.includes(pid) ? 'stays' : 'dies'}`).join('\n'),
  };
}
const signals = (fx) => (existsSync(join(fx.base, 'signals')) ? readFileSync(join(fx.base, 'signals'), 'utf8').trim().split('\n') : []);
const headOf = (fx) => fx.git('-C', fx.main, 'rev-parse', 'origin/staging').trim();

function lsofHoldEnv(t, fx, { cwd, escaped = cwd, files = [], error = false, empty = false }) {
  const pid = process.pid; // definitely alive: an unreadable cwd must not become an exited process
  const rows = `${pid} 1 ?? Fri Oct 30 01:00:00 2026 codex\n`;
  const ps = localePs(t, { args: ['-ww', '-axo', 'pid=,ppid=,tty=,lstart=,args='], utf8: rows, c: rows });
  const output = path => empty ? `p${pid}\nfcwd\n` : `p${pid}\nfcwd\nn${path}\n` + files.map(f => `f10\nn${f}\n`).join('');
  const PATH = localeLsof(t, [
    { args: ['-p', String(pid), '-F', 'pfn'], utf8: output(cwd), c: output(escaped), error },
    { args: ['-a', '-d', 'cwd', '-p', String(pid), '-F', 'pn'], utf8: empty ? '' : `p${pid}\nn${cwd}\n`, c: empty ? '' : `p${pid}\nn${escaped}\n`, error },
  ], `${ps.split(':')[0]}:${fx.env.PATH}`);
  return { ...fx.env, PATH, OPS_PROCS: '', OPS_CLAUDE_SESSIONS: join(fx.base, 'sessions'), OPS_CLAUDE_PROJECTS: join(fx.base, 'projects') };
}

for (const [name, escaped] of lsofNames) {
  test(`BF-MVTFKAUISYN0: roots retains the agent in wt-${name}`, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const s = sitting(fx, [[`wt-${name}`, 'codex', process.pid, 'working']]);
    const dir = s.wt(`wt-${name}`), env = lsofHoldEnv(t, fx, { cwd: dir, escaped: dir.replace(name, escaped) });
    for (const LC_ALL of ['C.UTF-8', 'C']) {
      const got = roots({ env: { ...env, LC_ALL } });
      assert.equal(got.length, 1, LC_ALL);
      assert.equal(got[0].root, dir);
    }
  });

  test(`BF-MVTFKAUISYN0: liveProcs preserves the folder hold and cleanup keeps wt-${name}`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const s = sitting(fx, [[`wt-${name}`, 'codex', process.pid, 'working']]);
    const dir = s.wt(`wt-${name}`), env = lsofHoldEnv(t, fx, { cwd: dir, escaped: dir.replace(name, escaped) });
    for (const LC_ALL of ['C.UTF-8', 'C']) {
      const got = collect({ main: fx.main, worktrees: [dir], env: { ...env, LC_ALL } });
      assert.deepEqual([...got.holds.values()].map(h => [h.wt, h.how]), [[dir, 'folder']], LC_ALL);
      const r = zsh(fx, `_agent_holds() {\n${fn('_agent_holds')}\n}\n_wt_clean`, { env: { ...env, LC_ALL } });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.ok(existsSync(dir), `${LC_ALL}: ${r.stdout}`);
      assert.match(plain(r.stdout), /keep: held by codex:/);
    }
  });
}

for (const mode of ['error', 'empty', 'partial-error']) {
  test(`BF-MVTFKAUISYN0: ${mode} lsof refuses cleanup of a live agent's worktree`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const s = sitting(fx, [['wt-é', 'codex', process.pid, 'working']]), dir = s.wt('wt-é');
    const env = { ...lsofHoldEnv(t, fx, { cwd: dir, error: mode !== 'empty', empty: mode !== 'partial-error' }), LC_ALL: 'C.UTF-8' };
    assert.throws(() => collect({ main: fx.main, worktrees: [dir], env }), /cannot inspect .*cleanup refused/);
    const r = zsh(fx, `_agent_holds() {\n${fn('_agent_holds')}\n}\n_wt_clean`, { env });
    assert.notEqual(r.status, 0, r.stderr + r.stdout);
    assert.ok(existsSync(dir), 'an incomplete scan never makes the folder free');
    assert.match(r.stderr + r.stdout, /cannot inspect|cannot verify|could not verify|refus/);
  });
}

for (const mode of ['error', 'empty', 'partial-error']) {
  test(`BF-MVTFKAUISYN0: _wt_whois with ${mode} lsof keeps the idle agent's worktree`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const s = sitting(fx, [['wt-é', 'claude', 4242, 'idle']]);
    fx.merged([['chore/wt-é', 77, headOf(fx)]]);
    const ps = localePs(t, { args: ['-o', 'ppid=,comm=', '-p', '4242'], utf8: '11 claude\n', c: '11 claude\n' });
    const PATH = localeLsof(t, [{ args: ['-a', '-p', '4242', '-d', 'cwd', '-Fn'], error: mode !== 'empty', utf8: mode === 'partial-error' ? `p4242\nn${s.wt('wt-é')}\n` : 'p4242\n' }], `${ps.split(':')[0]}:${fx.env.PATH}`);
    const r = zsh(fx, `_wt_whois() {\n${fn('_wt_whois')}\n}\n_wt_clean`, { ...s, env: { PATH, LC_ALL: 'C' } });
    assert.ok(existsSync(s.wt('wt-é')), r.stdout + r.stderr);
    assert.deepEqual(signals(fx), []);
    assert.match(plain(r.stdout), /keep: could not stop session/);
  });
}

for (const [name, escaped] of lsofNames) {
  test(`BF-MVTFKAUISYN0: index lock in wt-${name} belongs to the running git`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const dir = join(fx.base, `wt-${name}`); fx.git('init', '-q', dir); hermeticGit(dir);
    const lock = join(dir, '.git', 'index.lock'); writeFileSync(lock, '');
    const PATH = localeLsof(t, [
      { args: ['-a', '-p', String(process.pid), '-d', 'cwd', '-Fn'], utf8: `p${process.pid}\nn${dir}\n`, c: `p${process.pid}\nn${dir.replace(name, escaped)}\n` },
      { args: ['-t', lock], status: 1 }, // git is between writes, with no open descriptor on the lock
    ], fx.env.PATH);
    for (const LC_ALL of ['C.UTF-8', 'C']) {
      const r = zsh(fx, `pgrep() { print ${process.pid}; }; ps() { return 0; }; _index_lock_ok ${JSON.stringify(dir)}`, { env: { PATH, LC_ALL } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(plain(r.stdout), /held by a running git/);
      assert.doesNotMatch(r.stdout, /stale git lock|Remove it/);
      assert.ok(existsSync(lock));
    }
  });
}

for (const mode of ['error', 'empty']) {
  test(`BF-MVTFKAUISYN0: ${mode} lsof never offers to remove a live git's index lock`, { skip: NO_ZSH }, t => {
    const fx = fixture(); t.after(fx.cleanup);
    const lock = join(fx.main, '.git', 'index.lock'); writeFileSync(lock, '');
    const PATH = localeLsof(t, [
      { args: ['-a', '-p', String(process.pid), '-d', 'cwd', '-Fn'], error: mode === 'error', utf8: `p${process.pid}\n` },
      { args: ['-t', lock], status: 1 },
    ], fx.env.PATH);
    const r = zsh(fx, `pgrep() { print ${process.pid}; }; _index_lock_ok ${JSON.stringify(fx.main)}`, { env: { PATH, LC_ALL: 'C' } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout, /stale git lock|Remove it/);
    assert.ok(existsSync(lock));
  });
}

test('ends finished interactive session: an idle claude or codex in a landed worktree is ended before it goes; a working or waiting one keeps it', (t) => {
  const clean = fn('_wt_clean');
  assert.ok(clean.includes(`elif [[ $tool =~ '^(claude|codex) \\(pid ([0-9]+)\\)$' ]] && (( \${finished[(Ie)$match[1]:$match[2]]} && ! \${nostop[(Ie)$match[1]:$match[2]]} )); then`),
    'only an interactive agent whose turn is done (status done or idle) is ended, never a chain supervisor');
  assert.ok(clean.includes('else busy[$root]=$tool; fi'), 'any other agent keeps its folder');
  assert.ok(clean.indexOf('! _wt_end "$wpath" ${=istop[$wpath]}') > 0 && clean.indexOf('! _wt_end "$wpath"') < clean.indexOf('_wt_transition _wt_retire "$wpath"'), 'ended before its folder goes');
  const end = fn('_wt_end');
  assert.ok(end.includes('for sig in INT TERM; do') && !/KILL|-9\b/.test(end), 'SIGINT, then SIGTERM, never SIGKILL: the conversation stays resumable');
  assert.ok(end.includes('[[ $comm == "${k%%:*}" ]] || continue') && end.includes('[[ $(_agent_root "$cwd") == "$w" ]] || continue'), 'a pid that is no longer that agent there is never signalled');
  assert.match(SRC, /^_wt_signal\(\) \{ \[\[ -z \$OPS_NO_SIGNAL \]\] && kill -s "\$1" "\$2" 2>\/dev\/null; \}$/m, 'the one place it signals');
  if (NO_ZSH) return t.diagnostic(NO_ZSH);
  const fx = fixture();
  t.after(fx.cleanup);
  const agents = [['cdone', 'claude', 4101, 'idle'], ['cwork', 'claude', 4102, 'working'], ['cwait', 'claude', 4103, 'waiting'],
    ['xdone', 'codex', 4104, 'done'], ['xwork', 'codex', 4105, 'working'], ['xwait', 'codex', 4106, 'waiting']];
  const s = sitting(fx, agents);
  fx.merged(agents.map(([k], i) => [`chore/${k}`, 30 + i, headOf(fx)]));
  const r = zsh(fx, '_wt_clean', s);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = plain(r.stdout);
  assert.deepEqual(signals(fx).sort(), ['INT 4101', 'INT 4104'], 'only the finished sessions are signalled, and SIGINT ended them');
  for (const k of ['cdone', 'xdone']) assert.ok(!existsSync(s.wt(k)), `${k} is removed`);
  assert.match(out, /chore\/cdone +✓ removed \(ended idle session claude 4101\)/);
  assert.match(out, /chore\/xdone +✓ removed \(ended idle session codex 4104\)/);
  for (const [k, tool, pid] of agents.filter(([, , , st]) => st === 'working' || st === 'waiting')) {
    assert.ok(existsSync(s.wt(k)), `${k} is kept`);
    assert.match(out, new RegExp(`chore/${k} +· keep: agent running: ${tool} \\(pid ${pid}\\)`));
  }
});

test('the merged pull request list is fetched at most once a minute', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  writeFileSync(join(fx.base, 'bin', 'gh'), `#!/bin/sh
case "$*" in *"--state merged"*)
  echo fetch >> "$HOME/merged-calls"
  [ -n "$OPS_GH_FAIL" ] && exit 1
  cat "$OPS_MERGED_FIXTURE" 2>/dev/null || echo '[]' ;;
*) echo '[]' ;; esac
`);
  const count = () => readFileSync(join(fx.env.HOME, 'merged-calls'), 'utf8').trim().split('\n').length;
  const probe = (env = {}) => {
    // Set the main path after sourcing, as the real entry point does.
    const r = zsh(fx, `ORBIT_MAIN=$CACHE_MAIN; _wt_clean -n; rc=$?; rm -rf "$_OPS_PR_CACHE"; exit $rc`, {
      env: { ORBIT_MAIN: '', CACHE_MAIN: fx.main, ...env },
    });
    assert.equal(r.status, 0, r.stderr + r.stdout);
  };
  probe();
  probe();
  assert.equal(count(), 1, 'fresh shells share the list within the minute');
  const cacheDir = join(fx.env.HOME, '.cache', 'orbit', 'merged-prs');
  const [name] = readdirSync(cacheDir);
  assert.equal(name, `${createHash('sha256').update(fx.main).digest('hex')}.json`);
  const cache = join(cacheDir, name);
  assert.deepEqual(JSON.parse(readFileSync(cache, 'utf8')), []);
  const age = (seconds) => { const date = new Date(Date.now() + seconds * 1000); utimesSync(cache, date, date); };
  age(-120); probe();
  assert.equal(count(), 2, 'expired list is fetched again');
  age(3600); probe();
  assert.equal(count(), 3, 'future timestamp is stale');
  const other = fixture();
  t.after(other.cleanup);
  probe({ CACHE_MAIN: other.main });
  assert.equal(count(), 4, 'another main checkout under the same HOME gets its own list');
  assert.equal(readdirSync(cacheDir).length, 2);
  writeFileSync(cache, '{broken'); probe();
  assert.equal(count(), 5, 'malformed JSON is refetched even while fresh');
  age(-120); probe({ OPS_GH_FAIL: '1' });
  assert.equal(count(), 6);
  assert.ok(!existsSync(cache), 'failed refresh drops the expired list');
  assert.deepEqual(signals(fx), [], 'a failed query ends no session');
  assert.equal(readdirSync(cacheDir).length, 1, 'no temporary file survives failure');
});

test('merged pr guard: no session, interactive or background, is ended unless a merged PR carried its HEAD; a gh failure ends none', (t) => {
  const clean = fn('_wt_clean');
  assert.ok(clean.includes('for k in ${=merged[${wbranch:-/}]}; do git -C "$wpath" merge-base --is-ancestor HEAD "${k#*:}" 2>/dev/null && { pr=${k%%:*}; break; }; done'),
    'a merged PR of the branch counts only when it carried HEAD (a reused branch name does not)');
  assert.ok(clean.includes('if [[ -n ${istop[$wpath]}${bgstop[$wpath]}${bgremove[$wpath]} ]]; then') && clean.includes('why+=("nopr"'), 'interactive sessions and background rows with or without a process alike');
  const refresh = fn('_ops_merged_refresh');
  assert.ok(refresh.includes('gh pr list --state merged --limit 200') && refresh.includes('else rm -f "$tmp" "$file"; fi'), 'one gh call, cached; a failure leaves none known');
  assert.ok(fn('_wt_probe').includes('_ops_merged_refresh & pids+=($!)'));
  assert.ok(fn('_wt_why').includes('nopr)     out+=("no merged PR, so its finished session stays: $d") ;;'));
  if (NO_ZSH) return t.diagnostic(NO_ZSH);
  const fx = fixture();
  t.after(fx.cleanup);
  const old = headOf(fx);
  fx.git('-C', fx.main, 'commit', '-q', '--allow-empty', '-m', 'newer staging');
  fx.git('-C', fx.main, 'push', '-q', 'origin', 'staging');
  fx.git('-C', fx.main, 'fetch', '-q', 'origin');
  // interactive: a merged PR at HEAD, a fresh worktree with none, and a branch name an older merged PR used
  const s = sitting(fx, [['ipr', 'claude', 4301, 'idle'], ['ifresh', 'claude', 4302, 'idle'], ['ireused', 'codex', 4303, 'done']]);
  for (const k of ['bgpr', 'bgfresh', 'noagent']) fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${k}`, s.wt(k), 'origin/staging');
  const stubs = { ...s, roots: `${s.roots}\n${s.wt('bgpr')}\tclaude bg (pid 4304)\n${s.wt('bgfresh')}\tclaude bg (pid 4305)`, sessions: '4304\tsess-pr\tidle\n4305\tsess-fresh\tdone' };
  fx.merged([['chore/ipr', 41, headOf(fx)], ['chore/ireused', 9, old], ['chore/bgpr', 42, headOf(fx)]]);
  const failed = zsh(fx, '_wt_clean', { ...stubs, env: { OPS_GH_FAIL: '1' } });
  assert.equal(failed.status, 0, failed.stderr + failed.stdout);
  assert.deepEqual([signals(fx), fx.calls('claude')], [[], []], 'gh failed: no merged PR is known, so no session is ended');
  for (const k of ['ipr', 'ifresh', 'ireused', 'bgpr', 'bgfresh']) assert.ok(existsSync(s.wt(k)), `${k} is kept while gh fails`);
  assert.ok(!existsSync(s.wt('noagent')), 'a worktree with no agent keeps today\'s rules');
  assert.match(plain(failed.stdout), /chore\/ipr +· keep: no merged PR, so its finished session stays: claude \(pid 4301\)/);
  assert.deepEqual(readdirSync(join(fx.env.HOME, '.cache', 'orbit', 'merged-prs')), [], 'no merged-PR cache survives a gh failure');
  const r = zsh(fx, '_wt_clean', stubs);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const out = plain(r.stdout);
  assert.deepEqual(signals(fx), ['INT 4301'], 'only the interactive session with a merged PR is ended');
  assert.deepEqual(fx.calls('claude').map((c) => c.argv.join(' ')), ['stop sess-pr'], 'only the background session with a merged PR is stopped');
  for (const k of ['ipr', 'bgpr']) assert.ok(!existsSync(s.wt(k)), `${k} is removed`);
  for (const k of ['ifresh', 'ireused', 'bgfresh']) assert.ok(existsSync(s.wt(k)), `${k} is kept`);
  assert.match(out, /chore\/ifresh +· keep: no merged PR, so its finished session stays: claude \(pid 4302\)/, 'a fresh worktree with an idle agent says why');
  assert.match(out, /chore\/ireused +· keep: no merged PR, so its finished session stays: codex \(pid 4303\)/);
  assert.match(out, /chore\/bgfresh +· keep: no merged PR, so its finished session stays: claude bg \(pid 4305\) session sess-fresh/);
});

test('interactive stop note: CLEAN UP and wt clean -n list the worktree as eligible, naming the idle session they will end', (t) => {
  const text = [
    `AGENT\tclaude:4401\tclaude\t4401\t\tinteractive\tidle\t${NOW - 600}\t/w/landed\tmint session\t`, `HOLD\t/w/landed\tclaude:4401\tfolder\t${NOW}\t`,
    'WT\t/w/landed\tchore/landed\t1\t\t5m\t1h\t30m #77\tends idle session claude 4401\trest\x1fclaude:4401',
    `AGENT\tcodex:4402\tcodex\t4402\t\tinteractive\tdone\t${NOW - 600}\t/w/fresh\t\t`, `HOLD\t/w/fresh\tcodex:4402\tfolder\t${NOW}\t`,
    'WT\t/w/fresh\tchore/fresh\t0\t\t1m\t1h\tno own work\tends idle session codex 4402\tnopr\x1fcodex (pid 4402)',
  ].join('\n');
  const lines = render({ text, width: 120, git: () => '', now: NOW }).split('\n').map(plain);
  const at = (re) => { const i = lines.findIndex((l) => re.test(l)); assert.ok(i >= 0, `no line matches ${re}\n${lines.join('\n')}`); return i; };
  assert.equal(lines[at(/^  ✓ chore\/landed /) + 1], '      session   ends idle session claude 4401', 'eligible, naming the session it ends');
  const codex = at(/^🟣 codex 4402 · turn done · up 10m · fresh$/);
  assert.match(lines[codex + 1], /^└─ chore\/fresh /, 'a session kept by the guard groups its worktree');
  assert.equal(lines[codex + 2], '   ✗ session   codex (pid 4402): turn done, but no merged PR yet, so it stays');
  const tip = render({ text, width: 120, git: () => '', now: NOW, tips: true }).split('\n').find((l) => l.includes('✓') && l.includes('chore/landed'));
  assert.match(tip, /Its session goes first: ends idle session claude 4401\. The conversation stays resumable/);
  if (NO_ZSH) return t.diagnostic(NO_ZSH);
  const fx = fixture();
  t.after(fx.cleanup);
  const s = sitting(fx, [['landed', 'claude', 4411, 'idle'], ['fresh', 'codex', 4412, 'done']]);
  fx.merged([['chore/landed', 77, headOf(fx)]]);
  const pv = zsh(fx, '_wt_clean --preview', { ...s, env: { FZF_PREVIEW_COLUMNS: '120' } });
  assert.equal(pv.status, 0, pv.stderr + pv.stdout);
  const view = plain(pv.stdout).split('\n');
  assert.equal(view[view.findIndex((l) => /^  ✓ chore\/landed /.test(l)) + 1], '      session   ends idle session claude 4411');
  assert.ok(view.some((l) => l === '   ✗ session   codex (pid 4412): turn done, but no merged PR yet, so it stays'), pv.stdout);
  const dry = zsh(fx, '_wt_clean -n', s);
  assert.match(plain(dry.stdout), /chore\/landed +✓ would remove \(ends idle session claude 4411\)/);
  assert.deepEqual(signals(fx), [], 'neither the view nor the dry run ends anything');
  assert.ok(existsSync(s.wt('landed')));
});

test('closes agent tab: once the agent has exited, the tab Ops opened for it closes; an agent that will not exit keeps its worktree', (t) => {
  const launch = fn('_agent_launch');
  assert.ok(launch.indexOf('_agent_tab_record') > launch.indexOf('_agent_term   #'), 'the launch notes the tab _agent_tab opened, once its terminal id is known');
  assert.ok(fn('_agent_tab_record').includes('print -r -- "$_AGENT_TERM" > "$_OPS_TABS/$$"'));
  assert.match(SRC, /^_OPS_TABS="\$HOME\/\.cache\/ops\/tabs"$/m, 'outside the repo');
  const close = fn('_ghostty_close');
  assert.ok(close.includes("-e 'close t'") && close.includes('does not start with ((item 2 of argv) & "/")'), 'it closes that terminal only while its shell is in the worktree');
  const end = fn('_wt_end');
  assert.ok(end.indexOf('_wt_alive "$pid" && return 1') < end.indexOf('_ghostty_close "$term" "$w"'), 'the tab closes only after the agent has exited');
  assert.ok(end.includes('[[ -n $cwd ]] || return 1'), 'a live agent whose folder cannot be read keeps its worktree');
  if (NO_ZSH) return t.diagnostic(NO_ZSH);
  const fx = fixture();
  t.after(fx.cleanup);
  const tabs = join(fx.env.HOME, '.cache', 'ops', 'tabs');
  // the launch: a tab Ops opened records its terminal id under the shell's pid; any other tab clears it
  const rec = zsh(fx, 'typeset -g _AGENT_TERM=term-9; _agent_launch claude "$PWD"; print -r -- "pid=$$ rec=$(<$_OPS_TABS/$$)"; _AGENT_TERM=; _agent_launch claude "$PWD"; [[ -e $_OPS_TABS/$$ ]] || print cleared');
  assert.equal(rec.status, 0, rec.stderr + rec.stdout);
  assert.match(rec.stdout, /^pid=\d+ rec=term-9\ncleared$/m);
  const s = sitting(fx, [['taba', 'claude', 4501, 'idle'], ['tabb', 'claude', 4502, 'idle'], ['tabc', 'codex', 4503, 'done'], ['tabd', 'claude', 4504, 'idle']], [4502]);
  s.procs = s.procs.replace(`\tclaude\t${s.wt('tabd')}\t`, '\tclaude\t\t');   // tabd's agent is alive, its folder unreadable
  fx.merged(['taba', 'tabb', 'tabc', 'tabd'].map((k, i) => [`chore/${k}`, 50 + i, headOf(fx)]));
  mkdirSync(tabs, { recursive: true });
  writeFileSync(join(tabs, '94501'), 'term-A\n');
  writeFileSync(join(tabs, '94502'), 'term-B\n');   // tabc's codex runs in a tab Ops did not open: no note
  const r = zsh(fx, '_wt_clean', s);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(signals(fx).sort(), ['INT 4501', 'INT 4502', 'INT 4503', 'TERM 4502'], 'SIGINT, SIGTERM for the one that stays, never SIGKILL');
  assert.deepEqual(fx.calls('osascript').map((c) => c.argv.slice(-2)), [['term-A', s.wt('taba')]], 'only the tab Ops opened, of an agent that exited, is closed');
  assert.ok(!existsSync(s.wt('taba')) && !existsSync(join(tabs, '94501')), 'its worktree goes and the note with it');
  assert.ok(!existsSync(s.wt('tabc')), 'an agent in a tab Ops did not open is still ended');
  assert.ok(existsSync(s.wt('tabb')) && existsSync(join(tabs, '94502')), 'never removed under a live agent');
  assert.match(plain(r.stdout), /chore\/tabb +· keep: could not stop session claude 4502/);
  assert.ok(existsSync(s.wt('tabd')) && /chore\/tabd +· keep: could not stop session claude 4504/.test(plain(r.stdout)), 'nor under one whose folder it cannot read');
});

test('an interactive dispatch records its exit', (t) => {
  const launch = fn('_agent_launch');
  const record = launch.indexOf('dispatch_tab.mjs" record');
  assert.ok(record > launch.indexOf('} always {') && record < launch.indexOf('print -r -- ${rc:-130} > "$exitf"'), 'the record is the first thing the exit path does, before the watcher is told');
  assert.ok(!/_TAB_WATCH_PID[^\n]*dispatch_tab/.test(launch), 'it does not wait on a live tab watcher');
  if (NO_ZSH) return t.diagnostic(NO_ZSH);
  const fx = fixture();
  t.after(fx.cleanup);
  const TASK = 'EN-TABEXIT00001';
  const wt = join(fx.base, 'wt', 'tab-exit');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `feat/${TASK.toLowerCase()}-records-its-exit`, wt, 'origin/staging');
  const bin = join(fx.base, 'bin', 'claude');
  writeFileSync(bin, '#!/bin/sh\nexit "${STUB_RC:-0}"\n'); chmodSync(bin, 0o755);
  // no Ghostty here, so no tab watcher starts: the record is written all the same
  const failed = zsh(fx, `_agent_launch claude ${JSON.stringify(wt)} --session-id session-7 brief; print -r -- "rc=$?"`, { env: { STUB_RC: '7' } });
  assert.match(failed.stdout, /^rc=7$/m, failed.stderr + failed.stdout);
  const tabs = join(fx.main, '.orbit', 'dispatch-tab');
  const [name, ...rest] = readdirSync(tabs);
  assert.deepEqual(rest, [], 'one record, and no temporary file left beside it');
  const rec = JSON.parse(readFileSync(join(tabs, name), 'utf8'));
  assert.deepEqual([rec.task, rec.worktree, rec.provider, rec.session, rec.exit_code], [TASK, realpathSync(wt), 'claude', 'session-7', 7]);
  assert.ok(Date.parse(rec.ended) >= Date.parse(rec.started), JSON.stringify(rec));
  assert.equal(name, `${rec.id}.json`);
  const [verdict] = laneOutcomes({ state: join(fx.main, '.orbit'), probe: () => null });
  assert.deepEqual([verdict.task, verdict.verdict, verdict.source, verdict.exit_code], [TASK, 'failed', 'tab', 7], 'the lane reader includes it');
  // a session outside any task worktree (the main checkout), and a background launch, leave no record
  const other = zsh(fx, '_agent_launch claude "$PWD" hello; _agent_launch claude ' + JSON.stringify(wt) + ' --bg -n fixture brief', { env: { AGENT_SHARE: '1' } });
  assert.equal(other.status, 0, other.stderr + other.stdout);
  assert.deepEqual(readdirSync(tabs), [name]);
});

// ── 8. Ops → PROGRAMS: retired planning, program status and run history ──
test('PROGRAMS retains status and history without planning (source)', () => {
  const choices = fn('_wt_batch_choices');
  assert.match(choices, /program_status '📊  Program status'/);
  assert.match(choices, /run_status '📊  Run history'/);
  assert.doesNotMatch(choices, /program_plan|ORBIT_CHAIN_PLANS/);
  assert.doesNotMatch(fn('_wt_batch'), /program_plan|_wt_program_plan/);
  assert.match(fn('_wt_batch'), /program_status\) _wt_program_status/);
  assert.match(fn('_wt_batch'), /run_status\) _wt_batch_status/);
  for (const text of [SRC, MENU]) assert.doesNotMatch(text, /New program/);
  assert.match(MENU, /Programs are retired/);
  assert.match(MENU, /DRAIN \(orbit drain\)/);
});

for (const configured of [false, true]) test(`PROGRAMS offers only status and history with planning config ${configured}`, { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const before = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
  const setup = [
    `ORBIT_CHAIN_PLANS=${configured ? 'docs/batches' : ''}`,
    'ORBIT_CMD_PROGRAM_BRIEF="node scripts/custom-program.mjs"',
    '_wt_program_plan() { print unexpected-planning; }',
    '_wt_program_status() { print selected-program-status; }',
    '_wt_batch_status() { print selected-run-history; }',
  ].join('\n');
  const rows = zsh(fx, `${setup}\n_wt_batch_choices`);
  assert.equal(rows.status, 0, rows.stderr);
  assert.deepEqual(plain(rows.stdout).trim().split('\n'), [
    'program_status\t📊  Program status', 'run_status\t📊  Run history',
  ]);
  for (const [choice, expected] of [
    ['program_status', 'selected-program-status'], ['run_status', 'selected-run-history'],
    ['program_plan', null], ['plan', null], ['start', null],
  ]) {
    const r = zsh(fx, `${setup}\nops_fzf() { cat >/dev/null; print ${choice}; }; _wt_batch`);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    if (expected) assert.match(r.stdout, new RegExp(expected));
    else assert.doesNotMatch(r.stdout, /unexpected-planning|selected-/);
  }
  assert.equal(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), before, 'inspection never creates a planning worktree');
});

test('PROGRAMS program status keeps an empty view open and offers refresh and back keys', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const setup = 'functions[_browser_fzf]=$functions[ops_fzf]; ops_fzf() { if [[ "$*" == *"--title programs --prompt programs"* ]]; then cat >/dev/null; print program_status; else _browser_fzf "$@"; fi; };';
  const plain = zsh(fx, `${setup}\n_wt_batch`);
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /No program has been initialised yet/);
  const viewed = zsh(fx, `${setup}\n_ops_toast() { print unexpected-toast; }; _wt_batch`, { env: { OPS_ASSUME_TTY: '1' } });
  assert.equal(viewed.status, 0, viewed.stderr);
  assert.doesNotMatch(viewed.stdout, /unexpected-toast/);
  const [view] = fx.calls('fzf');
  assert.ok(view, 'program status opens the browser even before the first program');
  assert.match(view.stdin, /No program has been initialised yet/);
  assert.ok(view.argv.includes('--track') && view.argv.includes('--id-nth=1'));
  assertProbeTick(view.argv, 'program_watch.mjs');
  assert.ok(view.argv.some(a => a.startsWith('--preview=') && a.includes('--detail {1}')));
  const pw = view.argv.find(a => a.startsWith('--preview-window=')) ?? assert.fail('a preview window');
  assert.ok(!pw.split(/[=,()]/).includes('wrap') && pw.split(/[=,()]/).includes('nowrap'), `fzf does not wrap the dashboard: ${pw}`);
  assert.ok(view.argv.some(a => a.includes('enter:abort,q:abort,left:abort')));
});

// The view's tick is the change probe, never a timed reload; ctrl-r shares its load lifecycle. The
// stamp lives only while the view is open.
function assertProbeTick(argv, watcher) {
  assert.ok(!argv.some(a => a.includes('every(3):reload-sync')), 'no timed reload');
  const tick = argv.find(a => a.startsWith('--bind=every(3):bg-transform:'));
  assert.ok(tick, 'the tick runs the change probe');
  for (const part of [`/${watcher} `, ' --changed', ' --runs ', ' --stamp ']) assert.ok(tick.includes(part), `the tick passes ${part.trim()}`);
  assert.ok(argv.some(a => /^--bind=ctrl-r:unbind\(every\(3\)\)\+unbind\(ctrl-r\)\+bg-cancel\+reload-sync\(.* --rows\)\+refresh-preview$/.test(a)), 'ctrl-r pauses overlapping refreshes');
  assert.ok(argv.includes('--bind=load:rebind(every(3))+rebind(ctrl-r)'), 'publication rearms refresh');
  assert.ok(argv.includes('--bind=esc:untrack-current+abort'), 'Escape aborts pending tracked loads');
  const stamp = tick.match(/--stamp (\S+)$/)?.[1].replace(/\\(.)/g, '$1');
  assert.ok(stamp && !existsSync(stamp), 'the stamp is removed when the view closes');
}

test('Program status and Run history tick through the change probe, not a timed reload (source)', () => {
  const src = readFileSync(AGENTS, 'utf8');
  for (const [name, watcher, probe] of [['_wt_program_status', 'program_watch', '"$draw --changed --runs ${(q)runs} --stamp ${(q)stamp}"'],
    ['_wt_batch_status', 'chain_watch', '"$draw --changed --stamp ${(q)stamp}"']]) {
    const body = src.match(new RegExp(`^${name}\\(\\) \\{\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`agents.zsh defines ${name}()`);
    assert.match(body, new RegExp(`draw="node \\$\\{\\(q\\)OPS_DIR\\}/${watcher}\\.mjs `));
    assert.ok(body.includes(`probe=${probe}`), `${name} probes with its watcher's --changed`);
    assert.ok(body.includes('--bind="every(3):bg-transform:$probe"'), `${name} ticks through the probe`);
    assert.ok(body.includes('--bind="ctrl-r:$pause+reload-sync($draw --rows)+refresh-preview"'), `${name} keeps ctrl-r`);
    assert.doesNotMatch(body, /every\(\d+\):reload/, `${name} has no timed reload`);
    assert.match(body, /stamp=\$\(mktemp [^\n]+\n\s+probe=[^\n]+\n\s+pause=[^\n]+\n\s+\{\n(?:[^\n]*\n)*?\s+eval "\$probe" >\/dev\/null/, `${name} stamps before it draws`);
    assert.match(body, /\} always \{ rm -f -- "\$stamp" "\$stamp\.scroll" "\$stamp\.scroll\.tmp" "\$stamp\.scroll\.lock"; \}/, `${name} removes its stamp and viewport cache`);
  }
});

// ── 10. Chain runs live in PROGRAMS, not the header ──
const menuFn = (name) => MENU.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'))?.[1] ?? assert.fail(`ops_menu.zsh defines ${name}()`);
const SUPERVISOR = 'f0a3b2c1-0000-4000-8000-00000000000a';

// chainRun(dir, run, {authorised}): a live chain run as run.mjs leaves it, in unit 1 of a three-unit plan.
function chainRun(dir, run, { authorised = true } = {}) {
  const at = (m) => new Date(Date.now() - m * 60_000).toISOString().replace(/\.\d+Z$/, 'Z');
  mkdirSync(join(dir, run), { recursive: true });
  writeFileSync(join(dir, run, 'log.jsonl'), `${[
    { ts: at(10), event: 'supervisor-start', session_id: SUPERVISOR, run_id: run, first_unit: 1 },
    { ts: at(9), event: 'agent-launched', session_id: 'agent-1', unit: 1, pid: 4242, model: 'opus', budget_usd: 60 },
    { ts: at(5), event: 'unit-start', session_id: 'agent-1', unit: 1, plan_unit: 'u1' },
  ].map((e) => JSON.stringify(e)).join('\n')}\n`);
  writeFileSync(join(dir, run, 'run.json'), JSON.stringify({ run_id: run, first_unit: 1, supervisor_pid: process.pid, supervisor_started_at: at(0), plan_snapshot: { units: [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }], limits: { unit_cap: 12, wall_clock_hours: 6 } } }));
  if (authorised) writeFileSync(join(dir, run, 'authorisation.md'), 'granted\n');
}

test('header carries no chain band: the menu header keeps its centred identity, and chain status lives in the PROGRAMS pane (source)', () => {
  const VIEW_SRC = readFileSync(join(OPS, 'ops_view.sh'), 'utf8'), WATCH_SRC = readFileSync(join(OPS, 'chain_watch.mjs'), 'utf8');
  // the menu writes its header once: the wordmark, checkout and last result (ops-ui.test.mjs)
  assert.deepEqual(MENU.match(/> "\$_OPS_CACHE\/header"/g), ['> "$_OPS_CACHE/header"'], 'one write to the header');
  assert.match(menuFn('_ops_cache_start'), /^ {2}\{\n {4}OPS_LIST_COLUMNS=\$\(_ops_list_width\) sh "\$OPS_DIR\/ops_view\.sh" header\n {4}if \(\( \$#_OPS_LAST \)\); then [^\n]*; fi\n {2}\} > "\$_OPS_CACHE\/header"$/m);
  assert.match(menuFn('ops'), /--header="\$\(<"\$_OPS_CACHE\/header"\)"/);
  // the chain watch job builds PROGRAMS's pane; no band, no header generation, no redraw of the header
  const put = menuFn('_ops_chain_put');
  assert.match(put, /_ops_preview __batch__ "\$c"/);
  assert.doesNotMatch(put, /header|--live/, '_ops_chain_put never writes the header');
  assert.doesNotMatch(MENU, /header\.gen|header\.seen|header\.base|chain_watch\.mjs" --live/, 'ops_menu.zsh has no header band');
  assert.doesNotMatch(menuFn('ops'), /transform-header/, 'the main menu never transforms its header; subviews can report their actions');
  assert.doesNotMatch(VIEW_SRC, /header\.gen|header\.seen|header\.base/, 'ops_view.sh keeps no header generation');
  const tick = VIEW_SRC.slice(VIEW_SRC.indexOf('\ntick() {'), VIEW_SRC.indexOf('\n}\n', VIEW_SRC.indexOf('\ntick() {')));
  assert.doesNotMatch(tick, /header/, 'the menu tick never redraws the header (the BACKLOG view\'s regen redraws its own)');
  assert.doesNotMatch(WATCH_SRC, /--live|liveBand/, 'chain_watch.mjs has no band to give');
  assert.match(menuFn('_ops_preview'), /cat "\$2\/batch\.panel"/, 'the shared reader heads the PROGRAMS pane');
  assert.match(menuFn('_ops_chain_watch'), /node "\$OPS_DIR\/menu_programs\.mjs" "\$c" "\$_OPS_CHAIN_POLL"/, 'one process owns both run and program reads');
});

// The first row can appear before the builder's other startup publishers have finished. A slow
// publisher can still hold that old row snapshot and overwrite the next reading. Wait for each
// real job's first poll boundary; the builder reaches it only after waiting for its child panes.
// Keep every production job, watch/put function and renderer running. These wrappers add markers
// only; a subshell's sleeps cannot mark its parent's startup complete.
const CACHE_JOBS = ['cache_build', 'chain_watch', 'mq_watch', 'tokens_watch', 'load_watch'];
function watcherStartup(delayedRow = '') {
  return [
    ...CACHE_JOBS.flatMap(job => [
      `functions[_fixture_${job}]=$functions[_ops_${job}]`,
      `_ops_${job}() { local _fixture_job=${job} _fixture_level=$ZSH_SUBSHELL; _fixture_${job} "$@"; local rc=$?; : > "$1/fixture.${job}.ready"; return $rc; }`,
    ]),
    ...['chain', 'mq', 'tokens', 'load'].flatMap(job => [
      `functions[_fixture_${job}_put]=$functions[_ops_${job}_put]`,
      `_ops_${job}_put() { _fixture_${job}_put "$@"; : > "$1/fixture.${job}_watch.ready"; }`,
    ]),
    'sleep() { if [[ $_fixture_job == cache_build && $ZSH_SUBSHELL == $_fixture_level ]]; then : > "$_OPS_CACHE/fixture.cache_build.ready"; fi; command sleep "$@"; }',
    // Hold one real startup renderer after it has captured the initial reading. This models a
    // scheduler pause under suite load, without slowing the watcher or replacing its output.
    ...(delayedRow ? [
      'functions[_fixture_menu_state]=$functions[_ops_menu_state]',
      'functions[_fixture_state_request]=$functions[_ops_state_request]',
      // Invalidate the old frame under its lock so the test still holds a real
      // render when another startup publisher has already drawn the same inputs.
      '_ops_state_request() { _fixture_state_request "$@" || return; if [[ $_fixture_delay == 1 && $2 == attention ]]; then rm -f "$1/menu.inputs"; fi; }',
      `_ops_menu_state() { local c=$1; if [[ $_fixture_job == cache_build ]] && mkdir "$c/fixture.delayed" 2>/dev/null; then
        for i in {1..160}; do [[ -r $c/${delayedRow}.row ]] && break; command sleep 0.25; done
        local _fixture_delay=1; _fixture_menu_state "$@"; : > "$c/fixture.delayed.done"
      else _fixture_menu_state "$@"; fi; }`,
      'sh() { if [[ $_fixture_delay == 1 && $2 == raw_rows && $5 == off ]]; then : > "$c/fixture.captured"; for i in {1..160}; do [[ -e $c/fixture.release ]] && break; command sleep 0.25; done; fi; command sh "$@"; }',
    ] : []),
  ].join('\n');
}
const watcherReady = [
  ': > "$c/fixture.release"',
  `for i in {1..160}; do ready=1; for job in ${CACHE_JOBS.join(' ')}; do [[ -e $c/fixture.$job.ready ]] || ready=0; done; (( ready )) && break; command sleep 0.25; done`,
  '(( ready )) || { print -u2 -- "cache startup did not finish: $(ls $c/fixture.*)"; _ops_cache_stop; exit 1; }',
].join('\n');
const watcherCaptured = 'for i in {1..160}; do [[ -e $c/fixture.captured ]] && break; command sleep 0.25; done; [[ -e $c/fixture.captured ]] || { _ops_cache_stop; exit 1; }';

test('header carries no chain band: with a chain run live and the menu open, the header keeps the wordmark', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const runs = join(fx.base, 'runs'), staged = join(fx.base, 'staged');
  chainRun(runs, 'live-run'); chainRun(staged, 'late-run');
  const r = zsh(fx, [
    watcherStartup(),
    '_OPS_CHAIN_POLL=0.2; _ops_cache_start; c=$_OPS_CACHE',
    watcherReady,
    'for i in {1..160}; do grep -q "live-run" $c/pane.__batch__ 2>/dev/null && break; sleep 0.25; done',
    // More watch rounds, observed: a later round picks up a second run moved into place, where a pause proved nothing.
    `mv ${JSON.stringify(join(staged, 'late-run'))} ${JSON.stringify(join(runs, 'late-run'))}`,
    'for i in {1..160}; do grep -q "late-run" $c/pane.__batch__ 2>/dev/null && break; sleep 0.25; done',
    'print -r -- "HEADER<<$(<$c/header)>> gen=$([[ -e $c/header.gen ]] && print yes || print none)"',
    'print -r -- "PANE<<$(<$c/pane.__batch__)>>"',
    '_ops_cache_stop',
  ].join('\n'), { env: { CHAIN_RUNS_DIR: runs, COLUMNS: '200' } });
  assert.equal(r.status, 0, r.stderr);
  const wordmark = readFileSync(new URL('../assets/wordmark.txt', import.meta.url), 'utf8').trimEnd();
  const header = plain(r.stdout).match(/HEADER<<([\s\S]*?)>> gen=none/)[1];
  assert.equal(header.split('\n').map(l => l.trim()).join('\n'), wordmark.split('\n').map(l => l.trim()).join('\n'));
  assert.doesNotMatch(header, /main checkout:/);
  const pane = plain(r.stdout.match(/PANE<<([\s\S]*?)>>/)[1]);
  assert.match(pane, /^Chain runs {2}2 live\n/, 'both runs are in the PROGRAMS pane');
  for (const run of ['live-run', 'late-run']) assert.match(pane, new RegExp(`╭─ ${run} ─+╮`), run);   // two tiles share a row
  assert.match(pane, /│ 🔨 building +│/);
});

test('batch row flags a run that needs you: "PROGRAMS · N live runs · N needs you", highlighted while any run needs you, plain with none live', () => {
  const batch = (counts, lit = 'on') => spawnExited('sh', [join(OPS, 'ops_view.sh'), 'rows', '0', '0', lit, '0', '', counts], { encoding: 'utf8' })
    .stdout.split('\n').find((l) => l.startsWith('__batch__\t'));
  const label = (counts) => plain(batch(counts)).split('\t')[1];
  assert.equal(label('2 1'), '  🧭  PROGRAMS · 2 live runs · 1 needs you ');
  assert.match(batch('2 1'), /\x1b\[1;38;2;247;118;142m🧭 {2}PROGRAMS · 2 live runs · 1 needs you \x1b\[0m$/, 'highlighted: input red');
  assert.equal(label('2 0'), '  🧭  PROGRAMS · 2 live runs');
  assert.doesNotMatch(batch('2 0'), /38;2;247;118;142m/, 'live, nobody needed: not highlighted');
  for (const none of ['', '0 0', '0 3', '2', 'x y']) assert.equal(label(none), '  🧭  PROGRAMS: status and run history', `plain for ${JSON.stringify(none)}`);
  assert.equal(batch('2 1', 'on'), batch('2 1', 'off'), 'it never flashes');
  // the rows carry the chain counts the chain watch writes; only a change in them redraws the rows
  const state = menuFn('_ops_menu_state');
  assert.match(state, /\[\[ -r \$c\/batch\.count \]\] && batch=\$\(<"\$c\/batch\.count"\)/);
  for (const lit of ['off', 'on']) assert.ok(state.includes(`rows "\${behind:-0}" "\${ahead:-0}" ${lit} "\${stranded:-0}" "$backlog" "$batch"`), `the ${lit} frame gets them`);
  assert.match(menuFn('_ops_chain_put'), /if \[\[ \$\(<"\$c\/batch\.count\.new"\) == "\$was" \]\]; then rm -f "\$c\/batch\.count\.new"\n {2}else mv -f "\$c\/batch\.count\.new" "\$c\/batch\.count"; _ops_menu_state "\$c" >\/dev\/null; fi/);
});

test('batch row flags a run that needs you: with the menu open, the row lights while the supervisor waits on you and calms when it works', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const runs = join(fx.base, 'runs'), sessions = join(fx.base, 'sessions');
  chainRun(runs, 'asking-run');
  mkdirSync(sessions);
  // Claude Code's registry record for the supervisor: a live pid (this test's), waiting on a permission prompt
  const record = (status) => JSON.stringify({ pid: process.pid, sessionId: SUPERVISOR, status });
  writeFileSync(join(sessions, `${process.pid}.json`), record('waiting'));
  const r = zsh(fx, [
    watcherStartup(),
    '_OPS_CHAIN_POLL=0.2; _ops_cache_start; c=$_OPS_CACHE',
    watcherReady,
    'for i in {1..160}; do grep -q "needs you" $c/menu.on 2>/dev/null && break; sleep 0.25; done',
    'print -r -- "ASKING<<$(grep __batch__ $c/menu.on)>> count=$(<$c/batch.count)"',
    `print -r -- ${JSON.stringify(record('busy'))} > ${JSON.stringify(join(sessions, `${process.pid}.json`))}`,   // you answered
    'for i in {1..160}; do grep -q "needs you" $c/menu.on 2>/dev/null || break; sleep 0.25; done',
    'print -r -- "WORKING<<$(grep __batch__ $c/menu.on)>> count=$(<$c/batch.count)"',
    '_ops_cache_stop',
  ].join('\n'), { env: { CHAIN_RUNS_DIR: runs, OPS_CLAUDE_SESSIONS: sessions, FORCE_COLOR: '1' } });   // ops selects colour for its cache
  assert.equal(r.status, 0, r.stderr);
  assert.match(plain(r.stdout), /ASKING<<__batch__\t {2}🧭 {2}PROGRAMS · 1 live runs · 1 needs you >> count=1 1/);
  assert.match(r.stdout, /ASKING<<[^\n]*\x1b\[1;38;2;247;118;142m/, 'highlighted');
  assert.match(plain(r.stdout), /WORKING<<__batch__\t {2}🧭 {2}PROGRAMS · 1 live runs>> count=1 0/);
});

// ── 11. Ops → MERGE QUEUE: the merge coordinator at a glance ──
const VIEW_SH = join(OPS, 'ops_view.sh');
const mqRow = (advisory, lit = 'on') => spawnExited('sh', [VIEW_SH, 'rows', '0', '0', lit, '0', '', '', advisory], { encoding: 'utf8' })
  .stdout.split('\n').find((l) => l.startsWith('__mq__\t'));

test('ops menu offers MERGE QUEUE: in MAINTAIN carries the advisory level, stands out while PR flow is stopped, and its pane is built in the background (source)', () => {
  assert.match(readFileSync(VIEW_SH, 'utf8'), /^__mq__\t\$\{OPS_INFO\}🚦  MERGE QUEUE: prepares, the queue and an advisory\$\{OPS_RESET\}$/m, 'the row, before the first status build, coloured through ops/style.sh (EN-MV3IAFFWEXJ0)');
  const label = (advisory) => plain(mqRow(advisory)).split('\t')[1];
  assert.equal(label(''), '  🚦  MERGE QUEUE: prepares, the queue and an advisory');
  assert.equal(label('ready'), '  🚦  MERGE QUEUE · ready');
  assert.equal(label('busy 1 queued · 1 preparing'), '  🚦  MERGE QUEUE · busy · 1 queued · 1 preparing');
  assert.equal(label('wait #802 behind #700'), '  🚦  MERGE QUEUE · wait · #802 behind #700');
  assert.equal(label('fix #1204 ejected'), '  🚦  MERGE QUEUE · fix · #1204 ejected');
  assert.equal(label('stale stale lock'), '  🚦  MERGE QUEUE · stale · stale lock');
  assert.equal(label('unknown unreadable'), '  🚦  MERGE QUEUE · unknown · unreadable');
  assert.equal(label('stop staging red'), '  🚦  MERGE QUEUE · stop · staging red ');
  assert.match(mqRow('stop staging red'), /\x1b\[1;7;38;2;255;158;100m🚦 {2}MERGE QUEUE · stop · staging red \x1b\[0m$/, 'stopped: reverse amber');
  for (const calm of ['ready', 'busy 1 queued', 'wait staging running', 'fix #1 ejected', 'unknown unreadable']) assert.doesNotMatch(mqRow(calm), /7;38;2;255;158;100m/, `${calm}: not highlighted`);
  assert.equal(mqRow('stop staging red', 'on'), mqRow('stop staging red', 'off'), 'it never flashes');
  // the rows carry the advisory the watch writes; a change in it redraws them
  const state = menuFn('_ops_menu_state');
  assert.match(state, /\[\[ -r \$c\/mq\.row \]\] && mq=\$\(<"\$c\/mq\.row"\)/);
  for (const lit of ['off', 'on']) assert.ok(state.includes(`rows "\${behind:-0}" "\${ahead:-0}" ${lit} "\${stranded:-0}" "$backlog" "$batch" "$mq"`), `the ${lit} frame gets it`);
  assert.match(menuFn('_ops_mq_put'), /mv -f "\$c\/mq\.row\.new" "\$c\/mq\.row"/);
  assert.match(menuFn('_ops_mq_put'), /_ops_queue_source "\$c" ok/);
  assert.match(menuFn('_ops_mq_put'), /_ops_queue_source "\$c" failed/);
  assert.match(menuFn('_ops_mq_put'), /_ops_menu_state "\$c" >\/dev\/null/);
  // the pane: the status module, given the cache, at the preview's width; built by the watch job, never by fzf
  assert.match(menuFn('_ops_preview'), /_ops_mq_status --pane --width="\$\{FZF_PREVIEW_COLUMNS:-80\}" --row-file "\$2\/mq\.row\.new" \|\| return 1/);
  assert.match(MENU, /^_ops_mq_status\(\) \{ ORBIT_STATE_DIR=\$\{ORBIT_STATE_DIR:-\$ORBIT_MAIN\/\.orbit\} _orbit_cmd merge_status "\$@"; \}$/m,
    "the project's mergeStatus command on the main checkout's own .orbit, whatever the shell's cwd");
  assert.match(menuFn('_ops_mq_put'), /_ops_preview __mq__ "\$c" > "\$c\/\.mq\.tmp"/);
  assert.match(menuFn('_ops_mq_watch'), /while sleep \$_OPS_MQ_POLL && \[\[ -d \$c \]\] && kill -0 \$\$ 2>\/dev\/null; do _ops_mq_put "\$c"; done/);
  assert.match(menuFn('_ops_cache_start'), /_ops_mq_watch "\$_OPS_CACHE" >\/dev\/null 2>&1 <\/dev\/null &!\n {2}typeset -g _OPS_MQER=\$!/);
  assert.match(menuFn('_ops_cache_stop'), /for job in [^\n]*\$_OPS_MQER[^\n]*; do _ops_stop_tree "\$job"; done/, 'closing the menu stops it, so Ops makes no GitHub call while closed');
  assert.doesNotMatch(menuFn('_ops_cache_build'), /__mq__/, 'not the builder: its own watch keeps it live');
  // enter: the full-screen view, a shared-style view that redraws itself every _OPS_MQ_POLL seconds until esc
  assert.match(menuFn('ops'), /^ {6}__mq__\) _ops_mq_view ;;/m);
  const view = menuFn('_ops_mq_view');
  assert.ok(view.includes("ops_fzf --title 'merge queue' --mode view"), 'the shared fzf style, read only');
  assert.match(view, /--bind="every\(\$_OPS_MQ_POLL\):unbind\(every\(\$_OPS_MQ_POLL\)\)\+reload-sync\(\$draw\)"/);
  assert.match(view, /--bind='enter:abort,q:abort,left:abort'/);
  assert.doesNotMatch(view.match(/local draw=.*$/m)[0], /source|agents\.zsh/, 'the redraw runs the command alone');
});

test("ops menu offers MERGE QUEUE: with the menu open its pane is the project's mergeStatus --pane, rebuilt by its watch, and the row follows its advisory", { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  // the project's mergeStatus: its advisory comes from a file the test changes; every call is logged
  const advisory = join(fx.base, 'advisory'), calls = join(fx.base, 'mq.log');
  writeFileSync(advisory, 'busy 1 preparing');
  writeFileSync(join(fx.main, 'scripts', 'merge-status.mjs'), `import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
const a = process.argv.slice(2); appendFileSync(${JSON.stringify(calls)}, a.join(' ') + ' state=' + process.env.ORBIT_STATE_DIR + '\\n');
const adv = readFileSync(${JSON.stringify(advisory)}, 'utf8').trim(); const [level, ...rest] = adv.split(' ');
const row = a.find((x) => x.startsWith('--row-file')) ? a[a.indexOf('--row-file') + 1] : null;
if (row) writeFileSync(row, adv + '\\n');
console.log(\`\${level === 'ready' ? '✓' : '↻'} MERGE QUEUE · \${level}\\n  \${rest.join(' ') || 'ready for more PRs'}\`);
`);
  const r = zsh(fx, [
    watcherStartup('mq'),
    '_OPS_MQ_POLL=0.2; _ops_cache_start; c=$_OPS_CACHE',
    watcherCaptured,
    'print -r -- "INITIAL row=$(<$c/mq.row) pane-gen=$(<$c/gen.__mq__)"',
    watcherReady,
    'for i in {1..160}; do grep -q "MERGE QUEUE · busy" $c/menu.on 2>/dev/null && break; sleep 0.25; done',
    'g0=$(<$c/gen.__mq__); m0=$(<$c/menu.gen)',
    'print -r -- "BUSY<<$(<$c/pane.__mq__)>> row=$(grep __mq__ $c/menu.on)"',
    `print -r -- ready > ${JSON.stringify(advisory)}`,
    'for i in {1..160}; do g1=$(<$c/gen.__mq__); m1=$(<$c/menu.gen); grep -q "MERGE QUEUE · ready" $c/menu.on 2>/dev/null && (( ${g1:-0} > g0 && ${m1:-0} > m0 )) && break; sleep 0.25; done',
    watcherReady,
    'print -r -- "READY<<$(<$c/pane.__mq__)>> row=$(grep __mq__ $c/menu.on)"',
    'print -r -- "GEN=$g0>$g1 MENU=$m0>$m1 ALIVE=$(kill -0 $_OPS_MQER 2>/dev/null && print yes)"',
    '_ops_cache_stop',
    'print -r -- "VIEW<<$(_ops_mq_view --plain)>>"',
  ].join('\n'), { env: { COLUMNS: '160' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /INITIAL row=busy 1 preparing pane-gen=[1-9]\d*/, 'the real watch publishes its initial row and pane before the fixture baseline');
  const generations = r.stdout.match(/GEN=(\d+)>(\d+) MENU=(\d+)>(\d+) ALIVE=yes/);
  assert.ok(generations, `watcher stays alive: ${r.stdout}`);
  const [, g0, g1, m0, m1] = generations.map(Number);
  assert.ok(g1 > g0, 'changed pane advances its generation');
  assert.ok(m1 > m0, 'changed row advances the menu generation');
  const part = (tag) => plain(r.stdout.match(new RegExp(`${tag}<<([\\s\\S]*?)>>`))?.[1] ?? assert.fail(`${tag}: ${r.stdout}`));
  assert.match(part('BUSY'), /^↻ MERGE QUEUE · busy\n {2}1 preparing\n/, 'the pane is the command\'s own');
  assert.match(part('BUSY'), /\nThe merge queue at a glance: every running enqueue/);
  assert.match(plain(r.stdout), /row=__mq__\t {2}🚦 {2}MERGE QUEUE · busy · 1 preparing/);
  assert.match(part('READY'), /^✓ MERGE QUEUE · ready\n/);
  assert.match(plain(r.stdout), /row=__mq__\t {2}🚦 {2}MERGE QUEUE · ready/);
  assert.match(part('VIEW'), /^✓ MERGE QUEUE · ready\n/, 'enter without a terminal prints the status once');
  const lines = readFileSync(calls, 'utf8').trim().split('\n');
  assert.ok(lines.length >= 2 && lines.every((l) => l.includes('--pane') || l === `state=${join(fx.main, '.orbit')}` || l.endsWith(`state=${join(fx.main, '.orbit')}`)), lines.join('\n'));
  assert.ok(lines.every((l) => l.endsWith(`state=${join(fx.main, '.orbit')}`)), 'run with the main checkout\'s .orbit as its state dir');
});

// ── 12. Ops → MEMORY: consolidate, review and swap, from a temporary memory folder ──
const INBOX_HEADER = '# Memory inbox: pending index rows, drained only by /memory-consolidate';   // memory-row-validator.mjs
const memRows = (view = VIEW_SH, memory = '', lit = 'on', stranded = '0') => spawnExited('sh', [view, 'rows', '0', '0', lit, stranded, '', '', '', memory], { encoding: 'utf8' })
  .stdout.split('\n').filter(Boolean);

// memFixture(fx, {pending, proposal}): a memory folder (its own git repo, last swapped 2026-09-23) whose inbox holds
// `pending` valid rows; with `proposal`, the three files /memory-consolidate writes. snapshot() reads every file
// (content and mtime) and the repo's HEAD and status, to prove nothing was written.
function memFixture(fx, { pending = 3, proposal = false } = {}) {
  const dir = join(fx.base, 'memory');
  mkdirSync(join(dir, '_archive'), { recursive: true });
  const topic = (f) => writeFileSync(join(dir, f), `---\nname: ${f}\ndescription: ${f}\nmetadata:\n  type: procedural\n---\nbody\n`);
  topic('feedback-alpha.md'); topic('procedural-beta.md');
  const head = ['# Project: Cross-Session Memory', '> Index only: one row per memory, detail lives in the topic file.', ''];
  const index = [...head, '## Feedback', '- [alpha](feedback-alpha.md) - Before filing a finding', '', '## Procedural', '- [beta](procedural-beta.md) - When running beta', ''];
  writeFileSync(join(dir, 'MEMORY.md'), index.join('\n'));
  const rows = [];
  for (let i = 1; i <= pending; i += 1) { topic(`procedural-r${i}.md`); rows.push(`- [r${i}](procedural-r${i}.md) - When r${i} applies`); }
  writeFileSync(join(dir, 'MEMORY.inbox.md'), [INBOX_HEADER, '', '## Procedural', ...rows, ''].join('\n'));
  const git = (...a) => fx.git('-C', dir, ...a);
  git('init', '-q', '-b', 'main', dir); hermeticGit(dir);
  git('add', '.');
  spawnExited('git', ['-C', dir, 'commit', '-q', '-m', 'memory-consolidate: swap in 2026-09-22 proposal'],
    { env: { ...fx.env, GIT_AUTHOR_DATE: '2026-09-23T10:00:00Z', GIT_COMMITTER_DATE: '2026-09-23T10:00:00Z' } });
  if (proposal) {
    writeFileSync(join(dir, 'MEMORY.proposed.md'), [...index.slice(0, -1), ...rows, ''].join('\n'));
    writeFileSync(join(dir, '_archive', 'ARCHIVE.proposed.md'), '# Archive list (proposed)\n');
    const sha = createHash('sha256').update(readFileSync(join(dir, 'MEMORY.inbox.md'))).digest('hex');
    writeFileSync(join(dir, 'MEMORY.proposed.summary.md'), `# Memory consolidation proposal\n\n## Baseline (MEMORY.md)\n- 2 rows, 0 dangling\n\n## After (MEMORY.proposed.md)\n- ${2 + pending} rows, 0 dangling\n\n## Rows added (${pending})\n\n## Swap commands\n\n` +
      `test "$(cat MEMORY.inbox.md 2>/dev/null | shasum -a 256 | cut -d' ' -f1)" = "${sha}" || exit 1\ncp MEMORY.md _archive/MEMORY.2026-10-04.md\n`);
    git('add', '.'); git('commit', '-q', '-m', 'memory-consolidate: proposal');
  }
  const snapshot = () => {
    const files = {};
    const walk = (d) => { for (const n of readdirSync(d, { withFileTypes: true })) {
      if (n.name === '.git') continue;
      const f = join(d, n.name);
      if (n.isDirectory()) walk(f); else files[f.slice(dir.length)] = `${readFileSync(f, 'utf8')}@${statSync(f).mtimeMs}`;
    } };
    walk(dir);
    return { files, head: git('rev-parse', 'HEAD'), status: git('status', '--porcelain') };
  };
  return { dir, snapshot };
}

test('ops menu offers MEMORY: in MAINTAIN shows the inbox against the trigger and flashes like PULL once due; NOT LANDED stays reachable (source)', () => {
  const label = (memory, lit = 'on') => plain(memRows(VIEW_SH, memory, lit).find((l) => l.startsWith('__memory__\t'))).split('\t')[1];
  const raw = (memory, lit) => memRows(VIEW_SH, memory, lit).find((l) => l.startsWith('__memory__\t'));
  assert.ok(memRows().some(l => l.startsWith('__sep_maintain__\t')));
  assert.equal(label(''), '  🧠  MEMORY: consolidate, review and swap', 'before the count is known');
  assert.equal(label('12 25 0'), '  🧠  MEMORY · 12/25');
  assert.equal(raw('12 25 0', 'on'), raw('12 25 0', 'off'), 'under the trigger it never flashes');
  assert.equal(label('31 25 0'), '  🧠  MEMORY · 31/25 · consolidate ');
  assert.match(raw('31 25 0', 'on'), /\x1b\[1;7;35m🧠 {2}MEMORY · 31\/25 · consolidate \x1b\[0m$/, 'lit: reverse video');
  assert.notEqual(raw('31 25 0', 'on'), raw('31 25 0', 'off'), 'at or over the trigger the two frames differ: it flashes');
  assert.equal(label('25 25 0'), '  🧠  MEMORY · 25/25 · consolidate ', 'the trigger itself is due (/memory-consolidate: 25 or more)');
  assert.equal(label('31 25 1'), '  🧠  MEMORY · 31/25 · consolidate · proposal waiting ');
  assert.equal(label('3 25 1'), '  🧠  MEMORY · 3/25 · proposal waiting');
  // NOT LANDED and MERGE QUEUE remain reachable in MAINTAIN.
  const withStranded = memRows(VIEW_SH, '31 25 0', 'on', '2');
  assert.equal(plain(withStranded.find(l => l.startsWith('__stranded__'))), '__stranded__\t  📤  2 tasks not landed');
  assert.match(plain(withStranded.find(l => l.startsWith('__mq__'))), /^__mq__\t {2}🚦/);
  // the menu: the count reaches the rows and the flash, the pane is built in the background, enter runs _ops_memory
  const state = menuFn('_ops_menu_state');
  assert.match(state, /\[\[ -r \$c\/memory\.count \]\] && memory=\$\(<"\$c\/memory\.count"\)/);
  for (const lit of ['off', 'on']) assert.ok(state.includes(`rows "\${behind:-0}" "\${ahead:-0}" ${lit} "\${stranded:-0}" "$backlog" "$batch" "$mq" "$memory"`));
  assert.match(state, /m\[2\] > 0 && m\[1\] >= m\[2\]/, 'only a positive memory trigger flashes the menu like PULL');
  assert.match(menuFn('_ops_local_collect'), /_ops_preview __memory__ "\$c"/, 'built by the shared local collector, never by fzf');
  assert.match(menuFn('_ops_cache_build'), /_ops_local_collect "\$stage" "\$local_at"/, 'the existing background worker owns collection');
  assert.match(menuFn('ops'), /^ {6}__memory__\) _ops_run MEMORY _ops_memory ;;$/m);
  for (const line of ['consolidate) _ops_memory_consolidate ;;', 'review) _ops_memory_review ;;', 'swap) _ops_memory_swap ;;']) assert.ok(menuFn('_ops_memory').includes(line), line);
});

test('MEMORY pane reads the lint and the proposal: the lint line, the last swap, a waiting proposal\'s numbers, the flash, and nothing written to the memory folder', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const mem = memFixture(fx, { pending: 26, proposal: true });
  const before = mem.snapshot();
  const r = zsh(fx, ['c=$(mktemp -d); _ops_cache_put $c __memory__', 'print -r -- "PANE<<$(<$c/pane.__memory__)>>"',
    'print -r -- "COUNT=$(<$c/memory.count)"', 'COLUMNS=300; _ops_menu_state $c >/dev/null',
    'print -r -- "FLASH=$([[ -f $c/menu.flash ]] && print 1 || print 0) ROW=$(grep __memory__ $c/menu.on)"', 'rm -rf $c'].join('\n'),
  { env: { OPS_MEMORY_DIR: mem.dir } });
  assert.equal(r.status, 0, r.stderr);
  const pane = plain(r.stdout.match(/PANE<<([\s\S]*?)>>/)[1]);
  // BF-MV8ZQSFVSX1Y: the preview said 'Enter: consolidate (a Claude tab), review ..., or swap', the Enter-to-choose flow
  // of 2026-10-05; Enter opens the topic browser and the actions are its chords, which a waiting proposal names first.
  assert.match(pane, /^A proposal is waiting for review: Enter, then ctrl-s \(or alt-s\) swaps it in; ctrl-v \(or alt-r\) reads it\.$/m, 'while a proposal waits, the first line says so and names the swap key');
  assert.equal(pane.indexOf('A proposal is waiting for review:'), 0, 'it is the first line');
  assert.match(pane, /Enter opens the topic\s+browser; its keys: ctrl-t \(or alt-c\) consolidate/, 'Enter opens the browser; consolidate, review and swap are its keys');
  assert.doesNotMatch(pane, /Enter: consolidate/);
  assert.match(pane, /^memory-index-lint .*2 rows.*inbox 26 rows pending$/m, 'the lint line: rows, dangling links, orphans, inbox pending');
  assert.match(pane, /^last swap: 2026-09-23$/m, "the memory repo's last swap commit");
  assert.match(pane, /The waiting proposal \(MEMORY\.proposed\.summary\.md\):\n[\s\S]*## Baseline \(MEMORY\.md\)\n {2}- 2 rows, 0 dangling\n {2}## After \(MEMORY\.proposed\.md\)\n {2}- 28 rows, 0 dangling/, 'its before and after numbers');
  assert.match(r.stdout, /^COUNT=26 25 1$/m);
  assert.match(plain(r.stdout), /FLASH=1 ROW=__memory__\t {2}🧠 {2}MEMORY · 26\/25 · consolidate · proposal waiting/);
  assert.deepEqual(mem.snapshot(), before, 'building the pane wrote nothing to the memory folder');
  // under the trigger, with no proposal: no flash
  const calm = memFixture({ ...fx, base: join(fx.base, 'calm') }, { pending: 4 });
  const c = zsh(fx, 'c=$(mktemp -d); _ops_cache_put $c __memory__; _ops_menu_state $c >/dev/null; print -r -- "COUNT=$(<$c/memory.count) FLASH=$([[ -f $c/menu.flash ]] && print 1 || print 0)"; print -r -- "FIRST=$(head -1 $c/pane.__memory__)"; rm -rf $c',
    { env: { OPS_MEMORY_DIR: calm.dir } });
  assert.match(c.stdout, /COUNT=4 25 0 FLASH=0/);
  assert.match(plain(c.stdout), /^FIRST=Claude's cross-session memory/m, 'with no proposal the preview opens on what memory is');
});

test('MEMORY consolidate opens Claude on /memory-consolidate in a new tab; with a proposal waiting it starts no second run and points at swap and review', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const tab = join(fx.base, 'tab');
  const stub = `_agent_tab() { print -rl -- "$@" > ${JSON.stringify(tab)}; }`;
  const fresh = memFixture({ ...fx, base: join(fx.base, 'fresh') }, { pending: 30 });
  let before = fresh.snapshot();
  const r = zsh(fx, `${stub}\n_ops_memory_consolidate`, { env: { OPS_MEMORY_DIR: fresh.dir } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readFileSync(tab, 'utf8').trim().split('\n'), ['claude', fx.main, '🧠 memory-consolidate', 'claude /memory-consolidate'],
    'Claude, in the main checkout, on the unchanged command');
  assert.match(r.stdout, /writes only the three proposal files/);
  assert.deepEqual(fresh.snapshot(), before, 'starting it wrote nothing to the memory folder');
  rmSync(tab);
  const waiting = memFixture({ ...fx, base: join(fx.base, 'waiting') }, { pending: 30, proposal: true });
  before = waiting.snapshot();
  const w = zsh(fx, `${stub}\n_ops_memory_consolidate`, { env: { OPS_MEMORY_DIR: waiting.dir } });
  assert.equal(w.status, 0, w.stderr);
  assert.equal(existsSync(tab), false, 'no second consolidation');
  assert.match(plain(w.stdout), /^A proposal is already waiting: swap it in .* or review it /m);
  assert.deepEqual(waiting.snapshot(), before);
  // the command it opens is the repo's own, which writes only the proposal (memory-workflow-contract.test.mjs pins it)
  assert.match(readFileSync(join(OPS, '..', 'plugin', 'commands', 'memory-consolidate.md'), 'utf8'), /the only outputs are the four proposal artefacts/);
});

// BF-MV8ZQSFVSX1Y: with a proposal waiting, consolidate re-printed the whole summary and diff under fzf's execute, which
// the browser redrew over at once, so the key looked dead (the operator pressed it four times, then swapped from a shell).
test('MEMORY consolidate with a proposal waiting: one line naming the swap and review keys, no summary or diff, result "proposal waiting: swap or review it"', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const tab = join(fx.base, 'tab'), result = join(fx.base, 'result');
  const stub = `_agent_tab() { print -rl -- "$@" > ${JSON.stringify(tab)}; }`;
  const waiting = memFixture(fx, { pending: 30, proposal: true });
  const before = waiting.snapshot();
  const w = zsh(fx, `${stub}\n_ops_memory_consolidate`, { env: { OPS_MEMORY_DIR: waiting.dir, OPS_RESULT_FILE: result } });
  assert.equal(w.status, 0, w.stderr);
  assert.equal(existsSync(tab), false, 'no second consolidation');
  const lines = plain(w.stdout).trim().split('\n');
  assert.equal(lines.length, 1, `one line, not the review dump:\n${plain(w.stdout)}`);
  assert.equal(lines[0], 'A proposal is already waiting: swap it in (ctrl-s or alt-s) or review it (ctrl-v or alt-r) before consolidating again.');
  assert.doesNotMatch(plain(w.stdout), /MEMORY\.proposed\.summary\.md|^diff |^\+- \[r1\]/m, 'neither the summary nor the diff');
  assert.equal(readFileSync(result, 'utf8'), 'proposal waiting: swap or review it\n');
  assert.deepEqual(waiting.snapshot(), before, 'wrote nothing to the memory folder');
  // the pause that keeps the line on screen under fzf's redraw is tty-guarded: without a terminal (here) it does not wait
  assert.match(menuFn('_ops_memory_consolidate'), /\[\[ -t 0 \]\]/);
});

test('MEMORY review is read-only: the summary and the diff of the proposal against MEMORY.md, or that none is waiting; and swap through Ops refuses without a terminal', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const mem = memFixture(fx, { pending: 2, proposal: true });
  const before = mem.snapshot();
  const r = zsh(fx, '_ops_memory_review --plain', { env: { OPS_MEMORY_DIR: mem.dir } });
  assert.equal(r.status, 0, r.stderr);
  const out = plain(r.stdout);
  assert.match(out, /^MEMORY\.proposed\.summary\.md\n# Memory consolidation proposal\n/);
  assert.match(out, /^diff MEMORY\.md MEMORY\.proposed\.md\n/m);
  assert.match(out, /^\+- \[r1\]\(procedural-r1\.md\) - When r1 applies$/m, 'the diff shows the rows the proposal adds');
  assert.deepEqual(mem.snapshot(), before, 'review wrote nothing');
  // swap from Ops runs the reviewed script, which refuses here: no terminal to read a typed confirmation from
  const procs = join(fx.base, 'memory-procs.json'); writeFileSync(procs, '[]'); // the subprocess must not scan the host's agents
  const s = zsh(fx, '_ops_memory_swap; print -r -- "rc=$?"', { env: { OPS_MEMORY_DIR: mem.dir, OPS_PROCS: procs } });
  assert.match(s.stdout, /rc=1/);
  assert.match(s.stdout + s.stderr, /terminal/);
  assert.deepEqual(mem.snapshot(), before, 'the refused swap changed nothing');
  assert.match(menuFn('_ops_memory_swap'), /node "\$ORBIT_HOME\/plugin\/scripts\/memory-swap\.mjs" --dir "\$\(_ops_memory_dir\)"/);
  // nothing in the review writes: no redirect, move, copy or removal
  assert.doesNotMatch(menuFn('_ops_memory_review'), /(^|[^<2&])>\s*["$]|\bmv\b|\bcp\b|\brm\b|\btee\b/m);
  const none = memFixture({ ...fx, base: join(fx.base, 'none') }, { pending: 2 });
  const n = zsh(fx, '_ops_memory_review --plain', { env: { OPS_MEMORY_DIR: none.dir } });
  assert.match(n.stdout, /No proposal is waiting in .*: run consolidate first\./);
});


// ── 13. Ops → TOKENS: model and GitHub budgets at a glance ──
const tokRows = (tokens, lit = 'on', stranded = '0') => spawnExited('sh', [VIEW_SH, 'rows', '0', '0', lit, stranded, '', '', '', '', tokens], { encoding: 'utf8' })
  .stdout.split('\n').filter(Boolean);
const tokRow = (tokens, lit) => tokRows(tokens, lit).find((l) => l.startsWith('__tokens__\t'));

test('ops menu offers TOKENS: in CONFIG reads the worst provider, yellow at warn and amber at stop; its pane is built by its own watch (source)', () => {
  const label = (tokens) => plain(tokRow(tokens)).split('\t')[1];
  assert.equal(label(''), '  📊  TOKENS: model and GitHub budgets', 'before the first build: no key, plain');
  assert.equal(label('none'), '  📊  TOKENS: model and GitHub budgets', 'no provider has a percentage');
  assert.equal(label('ok claude 42'), '  📊  TOKENS · claude 42%');
  assert.equal(label('warn codex 86'), '  📊  TOKENS · codex 86%');
  assert.equal(label('stop open router 97'), '  📊  TOKENS · open router 97%', 'a provider name may hold spaces');
  assert.match(tokRow('warn codex 86'), /\x1b\[1;38;2;224;175;104m📊 {2}TOKENS · codex 86%\x1b\[0m$/, 'yellow at or above warn');
  assert.match(tokRow('stop codex 97'), /\x1b\[1;38;2;255;158;100m📊 {2}TOKENS · codex 97%\x1b\[0m$/, 'amber at or above stop');
  assert.doesNotMatch(tokRow('ok claude 42'), /1;38;2;(?:224;175;104|255;158;100)m/, 'calm under warn');
  assert.equal(tokRow('stop codex 97', 'on'), tokRow('stop codex 97', 'off'), 'it never flashes');
  const rows = tokRows('warn codex 86', 'on', '2');
  assert.deepEqual(rows.map(l => l.split('\t')[0]).slice(-4), ['__tokens__', '__load__', '__keep_awake__', '__terminal__']);
  assert.match(readFileSync(VIEW_SH, 'utf8'), /__tokens__\) echo TOKENS ;;/, 'its loader names it');
  // the rows carry the level the watch writes; a change in it redraws them
  const state = menuFn('_ops_menu_state');
  assert.match(state, /\[\[ -r \$c\/tokens\.row \]\] && tokens=\$\(<"\$c\/tokens\.row"\)/);
  for (const lit of ['off', 'on']) assert.ok(state.includes(`rows "\${behind:-0}" "\${ahead:-0}" ${lit} "\${stranded:-0}" "$backlog" "$batch" "$mq" "$memory" "$tokens"`), `the ${lit} frame gets it`);
  assert.match(menuFn('_ops_tokens_put'), /if \[\[ -r \$c\/tokens\.row && \$\(<"\$c\/tokens\.row\.new"\) == \$\(<"\$c\/tokens\.row"\) \]\]; then rm -f "\$c\/tokens\.row\.new"\n {2}else mv -f "\$c\/tokens\.row\.new" "\$c\/tokens\.row"; _ops_menu_state "\$c" >\/dev\/null; fi/);
  // the pane: tokens.mjs at the preview's width, given the cache; built by its watch job, never by fzf or the builder
  assert.match(menuFn('_ops_preview'), /^ {4}__tokens__\)\n(?: {6}#.*\n)* {6}\[\[ -n \$2 \]\] && node "\$OPS_DIR\/tokens\.mjs" --pane --width="\$\{FZF_PREVIEW_COLUMNS:-80\}" --row-file "\$2\/tokens\.row\.new"/m);
  assert.match(menuFn('_ops_tokens_put'), /_ops_preview __tokens__ "\$c" > "\$c\/\.tokens\.tmp"/);
  assert.match(menuFn('_ops_tokens_watch'), /while sleep \$_OPS_TOKENS_POLL && \[\[ -d \$c \]\] && kill -0 \$\$ 2>\/dev\/null; do _ops_tokens_put "\$c"; done/);
  assert.match(menuFn('_ops_cache_start'), /_ops_tokens_watch "\$_OPS_CACHE" >\/dev\/null 2>&1 <\/dev\/null &!\n {2}typeset -g _OPS_TOKENER=\$!/);
  assert.match(menuFn('_ops_cache_stop'), /for job in [^\n]*\$_OPS_TOKENER[^\n]*; do _ops_stop_tree "\$job"; done/, 'closing the menu stops it');
  assert.doesNotMatch(menuFn('_ops_cache_build'), /__tokens__/, 'not the builder: its own watch keeps it live');
  // fzf's tick only reads the cache: no network call on it
  const view = readFileSync(VIEW_SH, 'utf8');
  assert.doesNotMatch(view.match(/^tick\(\) \{[\s\S]*?^\}$/m)[0], /tokens\.mjs|\bgh\b|node/, 'the tick runs nothing');
  // enter: a full-screen view that redraws itself every _OPS_TOKENS_POLL seconds until esc
  assert.match(menuFn('ops'), /^ {6}__tokens__\) _ops_tokens_view ;;/m);
  const tv = menuFn('_ops_tokens_view');
  assert.ok(tv.includes("ops_fzf --title 'tokens' --mode view"), 'the shared fzf style, read only');
  assert.match(tv, /--bind='enter:abort,q:abort,left:abort'/);
  assert.doesNotMatch(tv.match(/local draw=.*$/m)[0], /source|agents\.zsh/, 'the redraw runs the command alone');
});

test('ops menu publication refuses a missing cache without leaving a lock or files', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const cache = join(fx.env.TMPDIR, 'closed-cache');
  const r = zsh(fx, '_ops_menu_state "$TMPDIR/closed-cache"');
  assert.equal(r.status, 1, r.stderr);
  assert.equal(existsSync(cache), false, 'a closed menu is not resurrected');
});

test('ops menu publication refuses an unusable lock file instead of spinning', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const cache = join(fx.env.TMPDIR, 'unlocked-cache');
  mkdirSync(cache);
  mkdirSync(join(cache, '.menu.lock'));
  const r = spawnExited('zsh', ['-f', '-c', `
    source ${JSON.stringify(AGENTS)}
    print entered-publication
    _ops_menu_state "$TMPDIR/unlocked-cache"
  `], { cwd: fx.main, env: fx.env, encoding: 'utf8', timeout: 10_000 });
  assert.match(r.stdout, /entered-publication/, 'the lock attempt was reached');
  assert.equal(r.status, 1, `lock acquisition must fail without waiting: ${r.error?.message || r.stderr}`);
  assert.deepEqual(readdirSync(cache), ['.menu.lock'], 'no partial publication remains');
});

test('ops menu offers TOKENS: a delayed older menu publisher cannot lose a newer refresh', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const r = zsh(fx, `
    c=$TMPDIR/publication; mkdir "$c"
    print 'warn codex 85' > "$c/tokens.row"
    _ops_menu_state "$c" >/dev/null
    _ops_menu_state "$c" >/dev/null
    print -r -- "UNCHANGED=$(<$c/menu.gen)"
    print 'warn codex 86' > "$c/tokens.row"
    functions[_fixture_menu_state]=$functions[_ops_menu_state]
    sh() {
      if [[ $fixture_old == 1 && $2 == raw_rows && $5 == off ]]; then
        : > "$c/captured"
        local gate_deadline=$(( SECONDS + 70 )); while [[ ! -e $c/release && -d "$c" ]] && (( SECONDS < gate_deadline )); do command sleep 0.01; done; [[ -e $c/release ]] || exit 1
      fi
      command sh "$@"
    }
    # Observe the newer lock attempt without replacing the lock or renderer.
    zsystem() {
      if [[ $fixture_new == 1 && $1 == flock && $2 != -u ]]; then : > "$c/contended"; fi
      builtin zsystem "$@"
    }
    (fixture_old=1; _ops_menu_state "$c" >/dev/null) & old=$!
    for i in {1..400}; do [[ -e $c/captured ]] && break; command sleep 0.01; done
    [[ -e $c/captured ]] || exit 2
    print 'stop codex 97' > "$c/tokens.row"
    (fixture_new=1; _ops_menu_state "$c" >/dev/null; : > "$c/new.done") & newer=$!
    for i in {1..400}; do [[ -e $c/new.done || -e $c/contended ]] && break; command sleep 0.01; done
    [[ -e $c/new.done || -e $c/contended ]] || exit 3
    : > "$c/release"
    wait $old $newer
    print -r -- "ROW=$(<$c/tokens.row) GEN=$(<$c/menu.gen)"
    cat "$c/menu.on" "$c/menu.off"
    zsystem flock -t 0 -f check_lock "$c/.menu.lock" || exit 4
    zsystem flock -u "$check_lock"
  `, { env: { COLUMNS: '160' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /UNCHANGED=1/, "identical row inputs do not republish");
  assert.match(r.stdout, /ROW=stop codex 97 GEN=3/);
  assert.equal((plain(r.stdout).match(/TOKENS · codex 97%/g) || []).length, 2, 'both frames retain the newest row after every publisher finishes');
  assert.doesNotMatch(plain(r.stdout), /TOKENS · codex 86%/, 'an unchanged next poll must not leave stale rows behind');
});

for (const { delay, age, aged } of [
  { delay: 0, age: '0m ago', aged: '1m ago' },
  { delay: 61_000, age: '1m ago', aged: '2m ago' },
]) {
test(`ops menu offers TOKENS: with the menu open its watch builds the pane from local files and the row follows the worst provider${delay ? ' (delayed-age across a minute)' : ''}`, { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  // a Codex rollout at 86% of its 5-hour window, under the fixture's CODEX_HOME; no gh at all
  const now = Date.now();
  const clock = readerClock(fx.base, join(OPS, 'tokens.mjs'), now + delay);
  const d = new Date(now), day = [String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')];
  const dir = join(fx.env.CODEX_HOME, 'sessions', ...day);
  mkdirSync(dir, { recursive: true });
  const event = (pct) => JSON.stringify({ timestamp: d.toISOString(), type: 'event_msg', payload: { type: 'token_count',
    rate_limits: { primary: { used_percent: pct, window_minutes: 300, resets_at: Math.floor(now / 1000) + 3600 }, secondary: null } } });
  const rollout = join(dir, 'rollout-x.jsonl');
  writeFileSync(rollout, `${event(86)}\n`);
  const r = zsh(fx, [
    clock.shell,
    `functions[_fixture_tokens_watch]=$functions[_ops_tokens_watch]
    _ops_tokens_watch() { local _fixture_tokens=1; _fixture_tokens_watch "$@"; }
    functions[_fixture_menu_state]=$functions[_ops_menu_state]
    _ops_menu_state() {
      local refreshed=0 rc
      [[ $_fixture_tokens == 1 && $(<"$1/tokens.row") == 'stop codex 97' ]] && refreshed=1
      _fixture_menu_state "$@"; rc=$?
      if (( refreshed && rc == 0 )); then : > "$1/fixture.tokens-refreshed"; fi
      return $rc
    }`,
    '_OPS_TOKENS_POLL=0.2; _ops_cache_start; c=$_OPS_CACHE',
    // Await this watch's complete publication, not unrelated startup scans. The
    // delayed-publisher case above proves a late startup writer cannot undo it.
    'for i in {1..160}; do g0=$(<$c/gen.__tokens__); m0=$(<$c/menu.gen); grep -q "TOKENS · codex 86%" $c/menu.on 2>/dev/null && grep -q "Codex  86%" $c/pane.__tokens__ 2>/dev/null && (( ${g0:-0} > 0 && ${m0:-0} > 0 )) && break; sleep 0.25; done',
    'print -r -- "INITIAL row=$(<$c/tokens.row) pane-gen=$g0"',
    'print -r -- "WARN<<$(<$c/pane.__tokens__)>> row=$(grep __tokens__ $c/menu.on)"',
    `print -r -- ${JSON.stringify(event(97))} >> ${JSON.stringify(rollout)}`,
    'for i in {1..160}; do g1=$(<$c/gen.__tokens__); m1=$(<$c/menu.gen); [[ -e $c/fixture.tokens-refreshed ]] && grep -q "TOKENS · codex 97%" $c/menu.on 2>/dev/null && (( ${g1:-0} > g0 && ${m1:-0} > m0 )) && break; sleep 0.25; done',
    'print -r -- "WATCHER=$([[ -e $c/fixture.tokens-refreshed ]] && print done)"',
    'print -r -- "STOP row=$(grep __tokens__ $c/menu.on)"',
    'print -r -- "STOPPANE<<$(<$c/pane.__tokens__)>>"',
    'print -r -- "GEN=$g0>$g1 MENU=$m0>$m1 ALIVE=$(kill -0 $_OPS_TOKENER 2>/dev/null && print yes)"',
    // No new rollout: only elapsed reader time may change this pane.
    clock.set(now + delay + 61_000),
    `for i in {1..160}; do g2=$(<$c/gen.__tokens__); grep -q "rollout ${aged}" $c/pane.__tokens__ 2>/dev/null && (( \${g2:-0} > g1 )) && break; sleep 0.25; done`,
    'print -r -- "AGED<<$(<$c/pane.__tokens__)>> gen=$g2"',
    '_ops_cache_stop',
    'print -r -- "VIEW<<$(_ops_tokens_view --plain)>>"',
  ].join('\n'), { env: { COLUMNS: '160', ORBIT_TOKENS_GH: join(fx.base, 'no-gh'), FORCE_COLOR: '1' } });   // ops selects colour for its cache
  assert.equal(r.status, 0, JSON.stringify({ error: r.error?.message, signal: r.signal, stdout: r.stdout, stderr: r.stderr }));
  assert.match(r.stdout, /INITIAL row=warn codex 86 pane-gen=[1-9]\d*/, 'the real watch publishes its initial row and pane before input changes');
  assert.match(r.stdout, /WATCHER=done/, 'TOKENS itself completed the changed menu publication; another startup writer cannot substitute');
  const generations = r.stdout.match(/GEN=(\d+)>(\d+) MENU=(\d+)>(\d+) ALIVE=yes/);
  assert.ok(generations, `watcher stays alive: ${r.stdout}`);
  const [, g0, g1, m0, m1] = generations.map(Number);
  assert.ok(g1 > g0, 'changed pane advances its generation');
  assert.ok(m1 > m0, 'changed row advances the menu generation');
  const part = (tag) => plain(r.stdout.match(new RegExp(`${tag}<<([\\s\\S]*?)>>`))?.[1] ?? assert.fail(`${tag}: ${r.stdout}`));
  assert.match(part('WARN'), new RegExp(`● Codex {2}86% · rollout ${age}\\n {2}5h +█+░+ +86% {2}resets `), 'the pane is tokens.mjs\'s own: a bar per window');
  assert.match(part('WARN'), /○ GitHub {2}unavailable/);
  assert.match(part('WARN'), /\nyellow from 80%, amber from 95%/, 'the legend at the foot');
  assert.doesNotMatch(part('WARN'), /How close you are/, 'the description is the full view\'s, not the preview\'s');
  assert.match(r.stdout, /row=__tokens__\t {2}\x1b\[1;38;2;224;175;104m📊 {2}TOKENS · codex 86%/, 'yellow');
  assert.match(r.stdout, /STOP row=__tokens__\t {2}\x1b\[1;38;2;255;158;100m📊 {2}TOKENS · codex 97%/, 'amber once past stop');
  const assertRefresh = (pane, generation, previous, expectedAge) => {
    assert.match(pane, new RegExp(`● Codex {2}97% · rollout ${expectedAge}\\n {2}5h +█+░+ +97% {2}resets `), 'current provider, percentage and exact age');
    assert.ok(generation > previous, 'the current pane has a newer generation');
  };
  assertRefresh(part('STOPPANE'), g1, g0, age);
  const g2 = Number(r.stdout.match(/AGED<<[\s\S]*?>> gen=(\d+)/)?.[1]);
  assertRefresh(part('AGED'), g2, g1, aged);
  assert.throws(() => assertRefresh(part('WARN'), g1, g0, age), assert.AssertionError, 'stale provider event is rejected even with a newer generation');
  assert.throws(() => assertRefresh(part('STOPPANE'), g2, g1, aged), assert.AssertionError, 'cached pane from before the clock advance is rejected');
  assert.throws(() => assertRefresh(part('AGED'), g1, g1, aged), assert.AssertionError, 'correct pane without a refresh is rejected');
  assertRefresh(part('VIEW'), g2, g1, aged);
  assert.equal(readFileSync(rollout, 'utf8'), `${event(86)}\n${event(97)}\n`, 'advancing the reader clock leaves rollout timestamps and bytes unchanged');
  assert.match(part('VIEW'), /\nHow close you are to the limits/, 'with its description');
});
}

test('current-shell and new-tab Codex task dispatch deliver the same project brief, safely quoted', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const dir = join(fx.base, 'wt', 'existing');
  fx.git('-C', fx.main, 'worktree', 'add', '-b', BRANCH, dir, 'origin/staging');
  const prompt = 'Custom task brief: quotes " and apostrophe \' and $literal\nAcceptance: finish it; close_with: backlog done fixture';
  const custom = join(fx.main, 'scripts', 'custom-brief.mjs');
  writeFileSync(custom, `console.log(${JSON.stringify(prompt)});`);
  const setup = `_task_select() { printf '%s\\t%s\\n' '${TASK.id}' 'Fixture'; }; _backlog_guard() { printf 'continue\\towned task\\t%s\\n' "$EXISTING"; }; ORBIT_CMD_TASK_BRIEF='node scripts/custom-brief.mjs';`;
  const current = zsh(fx, `${setup}\n_task_pick codex; read -rz prepared; print -r -- "prepared=$prepared"; eval "$prepared"`, { env: { EXISTING: dir, ORBIT_SESSION_ROLE: "scoping" } });
  assert.equal(current.status, 0, current.stderr + current.stdout);
  const first = fx.calls('codex').at(-1);
  assert.equal(first.cwd, dir); assert.deepEqual(first.argv, [...CODEX_CONTRACT, prompt]);
  assert.equal(first.role, null, "current-shell execution clears inherited scoping");
  const lock = () => fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').match(/locked (orbit:session=codex:\d+)/)?.[1];
  const firstLock = lock();
  assert.ok(firstLock, 'Codex dispatch reserves its worktree with a lasting lock');
  // the first session is still live there: a second dispatch is refused and its lock stays
  const holds = `HOLD\t${dir}\tcodex:4242\tfolder`;
  const refused = zsh(fx, `${setup}\n_codex_tab() { (cd "$1" && eval "$3"); }; _task_pick codex-tab`, { holds, env: { EXISTING: dir } });
  assert.equal(refused.status, 1, refused.stderr + refused.stdout);
  assert.match(refused.stderr, /already has an agent \(codex:4242\)/);
  assert.equal(fx.calls('codex').length, 1, 'never dispatched next to a live agent');
  assert.equal(lock(), firstLock);
  // once it has finished (no live hold), the next dispatch takes its lock over
  const tab = zsh(fx, `${setup}\n_codex_tab() { (cd "$1" && eval "$3"); }; _task_pick codex-tab`, { env: { EXISTING: dir } });
  assert.equal(tab.status, 0, tab.stderr + tab.stdout);
  assert.deepEqual(fx.calls('codex').at(-1).argv, first.argv);
  assert.ok(lock() && lock() !== firstLock, 'the finished session\'s lock is taken over');
});

test('stranded resume reuses dirty work, locates holders, cancels cleanly and creates remote-only worktrees', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const id = 'T-RESUME000001', branch = 'chore/mint-resume', dir = join(fx.base, 'wt', 'resume');
  fx.git('-C', fx.main, 'worktree', 'add', '-b', branch, dir, 'origin/staging');
  const file = join(dir, 'docs', 'backlog', 't-resume000001.md');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `---\nid: ${id}\ntitle: Resume fixture\nstatus: TODO\n---\nExisting criteria\n`);
  fx.git('-C', dir, 'add', file); fx.git('-C', dir, 'commit', '-m', 'stranded task');
  writeFileSync(file, readFileSync(file, 'utf8') + 'Uncommitted refinement\n');
  const setup = `ops_fzf() { cat >/dev/null; [[ -n $RESUME_ENGINE ]] && print -r -- "$RESUME_ENGINE"; return 0; }; _agent_tab() { (cd "$2" && eval "$4"); };`;
  let r = zsh(fx, `${setup}\n_wt_resume '${id}'`, { env: { RESUME_ENGINE: 'codex' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(fx.calls('codex').length, 1);
  const call = fx.calls('codex')[0]; assert.equal(call.cwd, dir);
  assert.deepEqual(call.argv.slice(0, -1), CODEX_CONTRACT);
  assert.match(call.argv.at(-1), /Uncommitted refinement/);
  assert.match(call.argv.at(-1), /grants no consent to commit, push, open or merge/);
  assert.match(call.argv.at(-1), /orbit yolo rules/);
  assert.match(fx.git('-C', dir, 'status', '--porcelain'), /t-resume000001/);
  const holds = `AGENT\tcodex:999\tcodex\t999\t\tinteractive\tworking\t\t${dir}\tfixture\nHOLD\t${dir}\tcodex:999\tfolder`;
  r = zsh(fx, `${setup}\n_wt_resume '${id}'`, { holds, env: { RESUME_ENGINE: 'claude' } });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /already has an agent/);
  assert.equal(fx.calls('claude').length, 0);
  r = zsh(fx, `${setup}\n_agent_holds() { return 1; }; _wt_resume '${id}'`, { env: { RESUME_ENGINE: 'codex' } });
  assert.equal(r.status, 1, r.stderr); assert.match(r.stderr, /cannot verify live agents/);
  assert.equal(fx.calls('codex').length, 1, 'failed holder probe never dispatches');
  const before = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
  r = zsh(fx, `${setup}\n_wt_resume '${id}'`, { env: { RESUME_ENGINE: '' } });
  assert.equal(r.status, 0, r.stderr); assert.equal(fx.calls('codex').length, 1);
  assert.equal(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), before);
  fx.git('-C', dir, 'add', file); fx.git('-C', dir, 'commit', '-m', 'refinement');
  fx.git('-C', dir, 'push', 'origin', branch);
  fx.git('-C', fx.main, 'worktree', 'unlock', dir);   // resume locked it to its Codex session
  fx.git('-C', fx.main, 'worktree', 'remove', dir); fx.git('-C', fx.main, 'branch', '-D', branch);
  const refs = fx.git('-C', fx.main, 'ls-remote', 'origin');
  r = zsh(fx, `${setup}\n_wt_resume '${id}'`, { env: { RESUME_ENGINE: 'codex' } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const remoteCall = fx.calls('codex').at(-1);
  assert.equal(fx.git('-C', remoteCall.cwd, 'branch', '--show-current').trim(), branch);
  assert.equal(fx.git('-C', fx.main, 'ls-remote', 'origin'), refs, 'resume never pushes or lands');
  assert.deepEqual(remoteCall.argv.slice(0, -1), CODEX_CONTRACT);
  assert.match(remoteCall.argv.at(-1), /Uncommitted refinement/);
});

test('PROGRAMS and wt chain browse share every run, selected detail, refresh and no completion toast', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const runs = join(fx.base, 'separate-runs');
  for (let i = 0; i < 8; i++) {
    const dir = join(runs, `old-${i}`); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'run.json'), '{}');
    writeFileSync(join(dir, 'log.jsonl'), JSON.stringify({ event: 'supervisor-stop', ts: '2020-01-01T00:00:00Z', reason: `reason-${i}` }) + '\n');
  }
  const before = readFileSync(join(runs, 'old-7', 'log.jsonl'), 'utf8');
  const r = zsh(fx, `_ops_toast() { print unexpected-toast; }; functions[_browser_fzf]=$functions[ops_fzf]; ops_fzf() { if [[ \"$*\" == *'--title programs --prompt programs'* ]]; then cat >/dev/null; print run_status; else _browser_fzf \"$@\"; fi; }; _wt_batch; wt chain --browse`, { env: { CHAIN_RUNS_DIR: runs, OPS_ASSUME_TTY: '1' } });
  assert.equal(r.status, 0, r.stderr); assert.doesNotMatch(r.stdout, /unexpected-toast/);
  const calls = fx.calls('fzf'); assert.equal(calls.length, 2);
  for (const c of calls) {
    assert.equal(c.stdin.trim().split('\n').length, 8);
    assert.match(c.stdin, /old-7/);
    assert.ok(c.argv.includes('--track') && c.argv.includes('--id-nth=1'));
    assertProbeTick(c.argv, 'chain_watch.mjs');
    assert.ok(c.argv.some(a => a.startsWith('--preview=') && a.includes('--detail {1}')));
  }
  const detail = spawnExited(process.execPath, [join(OPS, 'chain_watch.mjs'), '--runs', runs, '--detail', 'old-7'], { cwd: fx.main, env: fx.env, encoding: 'utf8' });
  assert.equal(detail.status, 0, detail.stderr); assert.match(detail.stdout, /reason-7/);
  assert.equal(readFileSync(join(runs, 'old-7', 'log.jsonl'), 'utf8'), before);
  assert.equal(fx.calls('claude').length, 0); assert.equal(fx.calls('codex').length, 0);
});

test('stranded resume chooses among branches, recreates local-only work and rejects stale choices', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const id = 'T-RESUME000002', branch = 'chore/mint-local', dir = join(fx.base, 'wt', 'local');
  fx.git('-C', fx.main, 'worktree', 'add', '-b', branch, dir, 'origin/staging');
  const file = join(dir, 'docs', 'backlog', 't-resume000002.md');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `---\nid: ${id}\ntitle: Local continuation\nstatus: TODO\n---\nKeep this work\n`);
  fx.git('-C', dir, 'add', file); fx.git('-C', dir, 'commit', '-m', 'local task');
  fx.git('-C', fx.main, 'branch', 'chore/mint-other', branch);
  fx.git('-C', fx.main, 'worktree', 'remove', dir);
  const setup = `ops_fzf() { cat >/dev/null; if [[ "$*" == *'which stranded branch'* ]]; then print -r -- "$RESUME_BRANCH"; else print claude; fi; }; _agent_tab() { (cd "$2" && eval "$4"); };`;
  let r = zsh(fx, `${setup}\n_wt_resume '${id}'`, { env: { RESUME_BRANCH: '' } });
  assert.equal(r.status, 0, r.stderr); assert.equal(fx.calls('claude').length, 0);
  r = zsh(fx, `${setup}\n_wt_resume '${id}'`, { env: { RESUME_BRANCH: 'chore/deleted' } });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /no longer stranded/);
  assert.equal(fx.calls('claude').length, 0);
  r = zsh(fx, `${setup}\n_wt_resume '${id}'`, { env: { RESUME_BRANCH: branch } });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const call = fx.calls('claude')[0];
  assert.equal(fx.git('-C', call.cwd, 'branch', '--show-current').trim(), branch);
  assert.match(call.argv[0], /Keep this work/);
});

test('R8: failed agent probes stop cleanup and failed status never reads clean', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const result = zsh(fx, '_agent_holds() { return 7; }; _wt_clean --summary');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cleanup refused/);
  const dirty = zsh(fx, '_wt_dirty /path/that/does/not/exist');
  assert.equal(dirty.status, 1);
  assert.equal(dirty.stdout, '');
});

// BF-MVEWBSCR3A6B: a dispatch refused after it cut the task worktree (the live-agent check failing) left the
// worktree and branch behind, so the task looked in flight to the next dispatch.
test('a dispatch refused after cutting its worktree removes it and its new branch while untouched, never one with work', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const pick = (engine, take) => zsh(fx, [
    `_task_select() { printf '%s\\t%s\\n' ${JSON.stringify(TASK.id)} ${JSON.stringify(TASK.title)}; }`,
    `_backlog_guard() { print -r -- $'dispatch\\t\\t'; }`,
    '_agent_holds() { return 1; }',   // cannot verify live agents: the real _wt_take refuses
    take ? `_wt_take() { ${take}; }` : '',
    `_task_pick ${engine}`,
  ].join('\n'));
  const dirs = { claude: join(fx.main, '.claude', 'worktrees', BRANCH.replaceAll('/', '-')), 'codex-tab': join(fx.env.ORBIT_WT, BRANCH.replaceAll('/', '-')) };
  const branchExists = () => fx.git('-C', fx.main, 'branch', '--list', BRANCH).trim() !== '';
  for (const engine of ['claude', 'codex-tab']) {
    const r = pick(engine);
    assert.notEqual(r.status, 0, `${engine}: refused`);
    assert.match(r.stderr, /cannot verify live agents/, `${engine}: ${r.stderr}`);
    assert.ok(!existsSync(dirs[engine]), `${engine}: the untouched worktree is removed`);
    assert.ok(!branchExists(), `${engine}: the branch it created is deleted`);
    assert.equal(fx.calls('claude').length + fx.calls('codex').length, 0, `${engine}: no agent started`);
  }
  for (const [touch, what] of [['print stray > "$1/stray"', 'a change'], ['git -C "$1" commit -q --allow-empty -m work', 'a commit']]) {
    const r = pick('claude', `${touch}; return 1`);
    assert.notEqual(r.status, 0);
    assert.ok(existsSync(dirs.claude), `a worktree with ${what} is kept`);
    assert.ok(branchExists(), `its branch is kept with ${what}`);
    fx.git('-C', fx.main, 'worktree', 'remove', '--force', dirs.claude);
    fx.git('-C', fx.main, 'branch', '-D', BRANCH);
  }
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', BRANCH, dirs.claude, 'origin/staging');
  const before = pick('claude', 'return 1');
  assert.notEqual(before.status, 0);
  assert.ok(existsSync(dirs.claude) && branchExists(), 'a worktree that existed before the attempt is never removed');
  // A branch name without the task's token (a project's taskBrief, a ledger branch): the dispatch does not find
  // the worktree as the task's, and wt reuses the one that has the branch checked out. Still never removed.
  fx.git('-C', fx.main, 'worktree', 'remove', '--force', dirs.claude);
  fx.git('-C', fx.main, 'branch', '-D', BRANCH);
  const other = 'feat/named-elsewhere', otherDir = join(fx.env.ORBIT_WT, 'feat-named-elsewhere');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', other, otherDir, 'origin/staging');
  const reused = zsh(fx, [
    `_task_select() { printf '%s\\t%s\\n' ${JSON.stringify(TASK.id)} ${JSON.stringify(TASK.title)}; }`,
    `_backlog_guard() { print -r -- $'dispatch\\t\\t'; }`,
    `_task_brief() { [[ $3 == --branch ]] && { print -r -- ${other}; return; }; print brief; }`,
    '_agent_holds() { return 1; }',
    '_task_pick codex-tab',
  ].join('\n'));
  assert.match(reused.stderr, /cannot verify live agents/, reused.stderr);
  assert.ok(existsSync(otherDir), 'a worktree wt reused for the branch is never removed');
  assert.match(fx.git('-C', fx.main, 'branch', '--list', other), /named-elsewhere/);
});

// BF-MVEX7TIP7717: _wt_take reads holds as the dispatch guard does: a done or idle agent's by-path hold stops nothing.
test('_wt_take refuses a worktree a live agent works in, not one a done or idle agent only named by path', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const dir = join(fx.main, '.claude', 'worktrees', 'held');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'feat/held', dir, 'origin/staging');
  const take = (status, how) => zsh(fx, `_wt_take ${JSON.stringify(dir)} --check`, {
    holds: [`AGENT\tclaude:67484\tclaude\t67484\t\tinteractive\t${status}\t0\t/elsewhere\tplanning\t`, `HOLD\t${dir}\tclaude:67484\t${how}\t0\t`].join('\n'),
  });
  for (const [status, how] of [['idle', 'cd'], ['done', 'edit'], ['idle', 'cwd']]) {
    const r = take(status, how);
    assert.equal(r.status, 0, `${status} ${how}: ${r.stderr}`);
  }
  for (const [status, how] of [['working', 'cd'], ['waiting', 'edit'], ['', 'cd'], ['idle', 'folder'], ['idle', 'child']]) {
    const r = take(status, how);
    assert.equal(r.status, 1, `${status || 'unknown'} ${how} holds it`);
    assert.match(r.stderr, /already has an agent \(claude:67484\)/);
  }
});

// BF-MVT0K4WO5EWA: the real _agent_holds over fake processes, session records, transcripts and a rollout. A source of
// the wrong kind once read as no touches, so cleanup removed and a launch took a worktree a live agent worked in.
test('unreadable transcript holds refuse cleanup and launch', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const wt = (k) => join(fx.main, '.claude', 'worktrees', k);
  for (const k of ['held', 'free']) fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', `chore/${k}`, wt(k), 'origin/staging');
  const claudeHome = join(fx.base, 'claude-home'), codexHome = join(fx.base, 'codex-home');
  const sessions = join(fx.base, 'hold-sessions'), projects = join(fx.base, 'hold-projects'), rollout = join(fx.base, 'rollout-106.jsonl');
  for (const dir of [claudeHome, codexHome, sessions, join(projects, '-enc')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(sessions, '105.json'), JSON.stringify({ sessionId: 's-105', status: 'busy', cwd: claudeHome }));
  const transcript = join(projects, '-enc', 's-105.jsonl');
  writeFileSync(transcript, JSON.stringify({ timestamp: '2026-10-29T00:00:00Z', cwd: claudeHome,
    message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: `cd ${wt('held')} && git status` } }] } }) + '\n');
  writeFileSync(rollout, [
    { type: 'session_meta', payload: { id: 'r-106', cwd: codexHome } },
    { type: 'event_msg', payload: { type: 'task_started' } },
    { type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: JSON.stringify({ cmd: 'ls', workdir: wt('held') }) } },
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  const procs = join(fx.base, 'hold-procs.json');
  writeFileSync(procs, JSON.stringify([
    { pid: 105, ppid: 1, args: 'claude', cwd: claudeHome },
    { pid: 106, ppid: 1, args: 'codex', cwd: codexHome, files: [rollout] },
  ]));
  const env = { OPS_PROCS: procs, OPS_CLAUDE_SESSIONS: sessions, OPS_CLAUDE_PROJECTS: projects };
  const real = `_agent_holds() {\n${fn('_agent_holds')}\n}`;   // the fixture stubs it; this is the real scan
  const run = (body) => zsh(fx, `${real}\n${body}`, { env });
  const launches = () => fx.calls('claude').length;
  const locked = (dir) => fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').split('\n\n').some((b) => b.startsWith(`worktree ${dir}\n`) && /\nlocked/.test(b));

  // readable sources: both agents hold `held` by path; `free` is nobody's
  const dry = run('_wt_clean -n');
  assert.equal(dry.status, 0, dry.stderr + dry.stdout);
  assert.match(plain(dry.stdout), /chore\/held +· keep: held by claude:105 \(works here by path\); held by codex:106 \(works here by path\)/);
  assert.match(plain(dry.stdout), /chore\/free +✓ would remove/);
  const refused = run(`_agent_launch claude ${JSON.stringify(wt('held'))} --bg -n fixture`);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /not started: .*held already has an agent \(claude:105\scodex:106\)/);
  assert.equal(launches(), 0);

  for (const [source, kind, what, code] of [
    [projects, 'file', 'Claude projects', 'ENOTDIR'],
    [transcript, 'dir', 'Claude transcript', 'EISDIR'],
    [rollout, 'dir', 'Codex rollout', 'EISDIR'],
  ]) {
    renameSync(source, `${source}.saved`);
    if (kind === 'file') writeFileSync(source, 'the wrong kind'); else mkdirSync(source);
    const named = `hold scan incomplete: cannot read ${what} ${source} (${code})`;
    const clean = run('_wt_clean');
    assert.equal(clean.status, 1, `${what}: ${clean.stdout}`);
    assert.ok(clean.stdout.includes(named), clean.stdout);   // the probe's spinner prints what failed
    assert.match(clean.stderr, /cleanup refused: live-agent checks failed/);
    for (const k of ['held', 'free']) assert.ok(existsSync(wt(k)), `${what}: cleanup removes no worktree (${k})`);
    const launch = run(`_agent_launch claude ${JSON.stringify(wt('free'))} --bg -n fixture`);
    assert.notEqual(launch.status, 0, `${what}: ${launch.stdout}`);
    assert.ok(launch.stderr.includes(named), launch.stderr);
    assert.match(launch.stderr, /not started: cannot verify live agents/);
    if (what === 'Claude projects') {   // the Ops pane and the dispatch guard read the same scan
      const pane = run('_wt_clean --summary');
      assert.equal(pane.status, 1);
      assert.ok(pane.stderr.includes(named), pane.stderr);
      const dispatch = run(`_wt_take ${JSON.stringify(wt('free'))}`);
      assert.notEqual(dispatch.status, 0);
      assert.ok(dispatch.stderr.includes(named), dispatch.stderr);
      assert.match(dispatch.stderr, /not dispatched: cannot verify live agents/);
    }
    assert.equal(launches(), 0, `${what}: no agent started`);
    assert.ok(!locked(wt('free')), `${what}: nothing reserved`);
    rmSync(source, { recursive: true, force: true }); renameSync(`${source}.saved`, source);
  }

  // missing sources are no record: a session with no transcripts yet and a rollout gone since lsof listed it
  rmSync(projects, { recursive: true }); rmSync(rollout);
  const launched = run(`_agent_launch claude ${JSON.stringify(wt('held'))} --bg -n fixture`);
  assert.equal(launched.status, 0, launched.stderr + launched.stdout);
  assert.equal(launches(), 1);
  assert.ok(locked(wt('held')), 'the launch reserved its worktree');
  const cleaned = run('_wt_clean');
  assert.equal(cleaned.status, 0, cleaned.stderr + cleaned.stdout);
  assert.ok(!existsSync(wt('free')), 'with no hold evidence the landed worktree goes');
  assert.ok(existsSync(wt('held')), 'the worktree the launch reserved stays');
});

test('R10: PULL refuses a checkout on a feature branch', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  fx.git('-C', fx.main, 'switch', '-q', '-c', 'feature');
  const result = zsh(fx, '_ops_pull');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /checkout is not on/);
});

test('R14: authoritative folder holds keep worktrees when the compatibility probe misses them', { skip: NO_ZSH }, t => {
  const fx = fixture(); t.after(fx.cleanup);
  const dir = join(fx.main, '.claude/worktrees/held');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'held', dir, 'staging');
  const r = zsh(fx, '_wt_clean --summary', { holds: `HOLD\t${dir}\tclaude:12345\tfolder\t0\t` });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /0 eligible now/);
});

// DO-MVFY8EB7VJZI: every dispatched brief, whatever its worktree case, warns off looking into another task's worktree
test('the dispatched brief says never to cd into or git -C another task\'s worktree, and how to read it instead', () => {
  const wt = '/repo/.claude/worktrees/fixture';
  const cases = [
    ['unassigned', []],
    ['fresh', [BRANCH, wt, '1']],
    ['fresh, launched inside', [BRANCH, wt, '1', '1']],
    ['existing worktree', [BRANCH, wt]],
    ['existing worktree, launched inside', [BRANCH, wt, '', '1']],
    ['existing branch only', [BRANCH]],
  ];
  for (const mode of ['codex', 'claude']) {
    for (const [name, args] of cases) {
      const text = brief([TASK.id, mode, '/repo', ...args]);
      const where = text.split('## Where to work\n')[1].split('\n## ')[0];
      assert.match(where, /Never cd into, or run git -C against, another task's worktree: Orbit reads that as working there and blocks that task's dispatch/, `${mode}: ${name}`);
      assert.match(where, /read its files by absolute path, or run git log or git show <branch>:<path> from your own worktree/, `${mode}: ${name}`);
    }
  }
});

test('batch and repository agent rules explain worktree holds and safe inspection', () => {
  const unit = readFileSync(join(OPS, '..', 'chain/briefs/AGENT.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(unit, /Never cd into, or run git -C against, another unit's or task's worktree/);
  assert.match(unit, /hold scan reads that as working there and blocks its dispatch/);
  assert.match(unit, /Read its files by absolute path, or `git show <branch>:<path>`/);
  const rules = readFileSync(join(OPS, '..', 'AGENTS.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(rules, /Never cd into, or run git -C against, another session's worktree, even to read/);
  assert.match(rules, /hold scan .*blocks that task's dispatch/);
  assert.match(rules, /Read its files by absolute path, or run `git log`\/`git show <branch>:<path>` from your own worktree/);
});

test('repository and Ops docs reserve interactive dispatch for the operator', () => {
  const rules = readFileSync(join(OPS, '..', 'AGENTS.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(rules, /Dispatch is the operator's\./);
  assert.match(rules, /pick interactively and sync the main checkout/);
  assert.match(rules, /hands the operator a ranked dispatch list instead/);
  const menu = readFileSync(join(OPS, '..', 'docs/OPS-MENU.md'), 'utf8')
    .split('**No double dispatch.**')[1].split('\n\n')[0].replace(/\s+/g, ' ');
  assert.match(menu, /read its files by path instead of running `cd` or `git -C` there/);
  assert.match(menu, /Dispatch itself is interactive and the operator's/);
  assert.match(menu, /pick and the agent choice are fzf pickers/);
  assert.match(menu, /Claude dispatch first syncs the main checkout/);
});

test('standalone dispatch uses affected tests locally and records final-head ci-ok suite evidence', () => {
  const text = brief([TASK.id, 'codex', '/repo'], JSON.stringify({ data: [{
    ...TASK, mark_with: `backlog ac ${TASK.id}`, close_with: `backlog done ${TASK.id}`,
  }] }));
  assert.ok(text.includes('orbit test affected'));
  assert.ok(text.includes('as you work and once after the last change'));
  assert.ok(text.includes('node --test <files>'));
  assert.ok(text.includes('empty list means no test run'));
  assert.ok(text.includes("pull request's `ci-ok` run"));
  assert.ok(text.includes('run id in the pull request body'));
  assert.ok(text.includes('final PR head'));
  assert.ok(text.includes('proposed closure, conditional on CI'));
  assert.ok(text.includes('leave the local suite-green mark unset'));
  assert.match(text, /targeted test files.*outside the slot/i);
});

import { openViewFixture } from './helpers/open-view-fixture.mjs';
import { NO_SIBLING_PTY, shellQuote, siblingPicker } from './helpers/sibling-producer-fixture.mjs';

for (const member of [false, true]) {
  test(`remaining producer: PROGRAMS ${member ? 'live member rows' : 'program rows'} stays raw after Node exits and Escape returns`, { skip: NO_SIBLING_PTY }, t => {
    const fx = openViewFixture(t);
    Object.assign(fx.env, { CHAIN_RUNS_DIR: join(fx.base, 'runs'), CHAIN_PROGRAMS_DIR: join(fx.base, 'programs'), TMPDIR: fx.cache });
    // Select h from the first picker to exercise the second producer separately.
    const setup = member ? `functions[_sibling_fzf]=$functions[fzf]
      fzf() {
        if [[ "$*" == *'program status'* ]]; then
          cat >/dev/null
          [[ -e ${shellQuote(join(fx.base, 'chosen'))} ]] && return 130
          touch ${shellQuote(join(fx.base, 'chosen'))}
          print -r -- $'h\\n__empty__\\tEmpty'
        else _sibling_fzf "$@"; fi
      }` : '';
    siblingPicker(fx, { producer: 'program_watch.mjs', producerArg: member ? '--live-runs' : '--rows',
      command: '_wt_program_status', setup,
      keys: [{ after: member ? 'No live member run' : 'No program has been', send: '\x1b' }] });
    assert.deepEqual(fx.paths(), []);
  });
}

// BF-MVRMU9S32943: OPS_GIT_COLOR, the --color value _wt_preview and _ops_preview's __pull__ rows hand git, follows
// the same decision as the style roles (tests/ops-ui.test.mjs, 'shared output style: ops/style.sh piped stdout is
// plain unless colour is forced'), not NO_COLOR alone: an unforced pipe gets no git colour, while ops_fzf's
// FORCE_COLOR keeps it in a picker's preview.
const gitColourEnv = (preferences) => {
  const env = childEnv({ STYLE_MODULE: join(OPS, 'style.sh'), OPS_PTY_TIMEOUT: '20' });
  delete env.NO_COLOR; delete env.FORCE_COLOR;   // ansi-env forces colour for this file: production defaults start clear
  return Object.assign(env, preferences);
};
const GIT_COLOUR_SHELLS = ['sh', 'bash', ...(NO_ZSH ? [] : ['zsh'])];

test('shared output style: OPS_GIT_COLOR follows the piped-output rule', () => {
  assert.match(SRC, /git -C "\$1" log --oneline --color="\$OPS_GIT_COLOR"/, '_wt_preview hands git OPS_GIT_COLOR');
  assert.equal((MENU.match(/--color="\$OPS_GIT_COLOR"/g) ?? []).length, 2, "_ops_preview's __pull__ rows hand git OPS_GIT_COLOR");
  const command = `. "$STYLE_MODULE"; printf '<%s>' "$OPS_GIT_COLOR"`;
  for (const shell of GIT_COLOUR_SHELLS) {
    for (const { name, expected, preferences } of [
      { name: 'piped default', expected: 'never', preferences: {} },
      { name: 'forced pipe', expected: 'always', preferences: { FORCE_COLOR: '1' } },
      { name: 'empty FORCE_COLOR forces, as in style.mjs', expected: 'always', preferences: { FORCE_COLOR: '' } },
      { name: 'forced off', expected: 'never', preferences: { FORCE_COLOR: '0' } },
      { name: 'NO_COLOR overrides forcing', expected: 'never', preferences: { NO_COLOR: '1', FORCE_COLOR: '1' } },
    ]) {
      const r = spawnExited(shell, ['-c', command], { encoding: 'utf8', env: gitColourEnv(preferences) });
      assert.equal(r.status, 0, `${shell}, ${name}: ${r.stderr}`);
      assert.equal(r.stdout, `<${expected}>`, `${shell}, ${name}`);
    }
  }
});

// The failure mode: a terminal does not keep git colour once the operator turns colour off.
test('shared output style: OPS_GIT_COLOR on a terminal is never under FORCE_COLOR=0', { skip: onPath('python3') ? false : 'python3 is not installed here (it drives the pseudo-terminal)' }, t => {
  const pty = ptyRunFixture(mkdtempSync(join(tmpdir(), 'git-colour-pty-')));
  t.after(pty.cleanup);
  for (const shell of GIT_COLOUR_SHELLS) {
    for (const { name, expected, preferences } of [
      { name: 'TTY default', expected: 'always', preferences: {} },
      { name: 'forced off on TTY', expected: 'never', preferences: { FORCE_COLOR: '0' } },
    ]) {
      const r = exited(pty.run(['OPS_STYLE_NO_REPLY', '', shell, '-c',
        `. "$STYLE_MODULE"; printf '<%s>' "$OPS_GIT_COLOR"`], { encoding: 'utf8', env: gitColourEnv(preferences), timeout: 30_000 }));
      assert.equal(r.status, 0, `${shell}, ${name}: ${r.stderr}`);
      assert.ok(r.stdout.includes(`<${expected}>`), `${shell}, ${name}: ${JSON.stringify(r.stdout)}`);
    }
  }
});

// A picker's preview is a child of fzf that sources the palette again under ops_fzf's FORCE_COLOR: git keeps its
// colour there, as _wt_preview expects, unless the caller turned colour off.
test('shared output style: ops_fzf children keep OPS_GIT_COLOR at always through their pipes', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ops-fzf-git-colour-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const probe = join(dir, 'child.sh');
  writeFileSync(probe, `. ${JSON.stringify(join(OPS, 'style.sh'))}\nprintf '<%s>' "$OPS_GIT_COLOR"\n`);
  const command = `. "$STYLE_FILE"; fzf() { sh "$CHILD"; }; out=$(ops_fzf --title probe </dev/null); printf '%s' "$out"`;
  for (const shell of ['bash', ...(NO_ZSH ? [] : ['zsh'])]) {
    for (const [preferences, expected] of [[{}, '<always>'], [{ FORCE_COLOR: '0' }, '<never>'], [{ NO_COLOR: '1' }, '<never>']]) {
      const r = spawnExited(shell, ['-c', command], { encoding: 'utf8', env: { ...gitColourEnv(preferences), STYLE_FILE: join(OPS, 'fzf_style.sh'), CHILD: probe } });
      assert.equal(r.status, 0, `${shell}, ${JSON.stringify(preferences)}: ${r.stderr}`);
      assert.equal(r.stdout, expected, `${shell}, ${JSON.stringify(preferences)}`);
    }
  }
});
