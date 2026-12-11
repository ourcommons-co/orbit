import { landingPaths } from '../ops/seedling_land.mjs';
// Ops → BRAINSTORM, a read-only idea session in one permanent detached space (docs/OPS-MENU.md, "BRAINSTORM").
// Pinned here:
//   brainstorm row             the row opens a read-only idea session in the space, through _agent_tab
//   brainstorm isolation       the space stays out of the picker, dispatch and clean-up and takes several
//                              sessions while the one-agent guard holds elsewhere
//   brainstorm sandbox launch  both agents start sandboxed so only the ideas folder is writable, with only the
//                              project's read-only MCP servers (brainstorm.mcpServers in its Orbit config)
//   second opinion             one critique turn from the other model, written beside the note
//   brainstorm refresh         every open resets the space to origin/<base>
// The project here has two servers: a document index and a read-only Supabase server on its staging
// environment. The brief's words: brainstorm-brief.test.mjs. CI's Linux runner has no zsh, so each zsh
// contract is pinned twice: source-level assertions that always run, and runs of the real functions against
// a throwaway fixture repo wherever zsh exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODEX_CONTRACT } from '../lib/router/launch.mjs';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, render } from '../ops/clean_view.mjs';
import { BACKLOG_LOCK_PREFIX, CLAUDE_ALLOW, CLAUDE_DENY, CODEX_DISABLE, CREDENTIAL_FILES, brainstormServers, claudeArgs, claudeDeny, claudeSettings, codexArgs, codexFilesystem, codexServerNames, launch, markdownOnlyDenies, reviewerServers, seedlingServers, supabaseServer, unexpectedServers } from '../ops/brainstorm.mjs';
import { readSeedling } from '../ops/seedling.mjs';
import { switchFile } from '../plugin/lib/autonomy.mjs';
import { context, judge } from '../plugin/lib/rule-guard.mjs';
import { listTrees, owner, reserve, treeAt } from '../plugin/lib/worktree-owner.mjs';
import { adoptFixture, withoutOrbitEnv } from './helpers/ops-fixture.mjs';
import { hermeticGit } from './helpers/hermetic-git.mjs';
import { ended, exited, spawnExited } from './helpers/child-status.mjs';
import { shq } from '../plugin/lib/config.mjs';
import * as brainstorm from '../ops/brainstorm.mjs';
import { projectDir } from '../plugin/lib/claude-paths.mjs';
import { withLock } from '../plugin/lib/state.mjs';
import { collect, format } from '../ops/agent_holds.mjs';
import { hermeticEnv } from './helpers/hermetic-env.mjs';
import { POLICY_STUB, permissionsBlock, promptInput } from './helpers/codex-policy-stub.mjs';
import { makeProject } from './helpers/project.mjs';
import { fixtureActivation } from './helpers/practical-router.mjs';
import { POLICY_VERSION } from '../lib/router/profiles.mjs';
import { NO_CLAUDE_SANDBOX, NO_CODEX_SANDBOX, claudeToolCall } from './helpers/seedling-sandbox.mjs';

// The fixture project's base branch, for the views rendered in this process (the shell exports it for its own).
process.env.ORBIT_BASE = 'staging';

// The project's brainstorm servers, as its Orbit config names them ({main} and {ops} are filled in).
const SUPABASE_DENY = ['apply_migration', 'deploy_edge_function', 'create_branch', 'delete_branch', 'merge_branch', 'rebase_branch', 'reset_branch'].map((t) => `mcp__supabase__${t}`);
const SERVERS = {
  'law-index': { command: 'node', args: ['{main}/scripts/index/mcp-server.mjs'] },
  supabase: { command: 'node', args: ['{ops}/brainstorm.mjs', 'supabase-mcp', '--main', '{main}', '--environment', 'staging'], deny: SUPABASE_DENY },
};
const PROJECT = { name: 'fixture', description: "a throwaway project for Orbit's Ops tests", base: 'staging', servers: SERVERS, model: 'opus' };
const BRAINSTORM = { model: 'opus', mcpServers: SERVERS, reviewerServers: ['law-index'] };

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

// fn(name): the body of a multi-line top-level zsh function, "name() {" up to the next line that is just "}".
function fn(name) {
  const m = SRC.match(new RegExp(`^${name}\\(\\) \\{[^\\n]*\\n([\\s\\S]*?)^\\}$`, 'm'));
  assert.ok(m, `agents.zsh defines ${name}()`);
  return m[1];
}

// A main checkout on staging with an origin, stub scripts/new-worktree.sh and scripts/backlog.sh,
// and fake claude and fzf binaries that log their invocations as JSON lines.
function fixture() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-brainstorm-')));
  const home = join(base, 'home'), main = join(base, 'main'), origin = join(base, 'origin.git'), bin = join(base, 'bin');
  for (const d of [home, bin, join(base, 'tmp'), join(main, 'scripts')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = Ops Test\n\temail = ops@example.invalid\n[init]\n\tdefaultBranch = staging\n');
  const env = {
    PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, TMPDIR: join(base, 'tmp'), // path-allow: git, zsh and node exercise brainstorming against scratch stores and provider stubs
    ORBIT_MAIN: main, ORBIT_WT: join(base, 'wt'), ORBIT_IDEAS: join(base, 'ideas'), CODEX_HOME: join(base, 'codex'), TERM_PROGRAM: '',
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', OPS_LOG: join(base, 'calls.jsonl'),
  };
  const git = (...a) => {
    const r = spawnExited('git', a, { env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const script = (path, body) => { writeFileSync(path, body); chmodSync(path, 0o755); };
  script(join(main, 'scripts', 'new-worktree.sh'), '#!/bin/sh\nexec git worktree add -q "$@"\n');
  script(join(main, 'scripts', 'backlog.sh'), `#!/bin/sh\ncat <<'JSON'\n${LIST_JSON}\nJSON\n`);
  writeFileSync(join(main, '.gitignore'), '.claude/\n');
  adoptFixture(main, { extra: { paths: { worktrees: join(base, 'wt'), ideas: join(base, 'ideas') }, brainstorm: BRAINSTORM } });
  // claude and fzf: log {tool, cwd, argv, stdin} and exit like the real tool would (fzf: esc)
  const logger = (tool, code) => `#!${process.execPath}\nconst fs = require('fs');\n` +
    `const stdin = ${tool === 'fzf' ? "fs.readFileSync(0, 'utf8')" : "''"};\n` +
    `fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: '${tool}', cwd: process.cwd(), argv: process.argv.slice(2), stdin, role: process.env.ORBIT_SESSION_ROLE ?? null }) + '\\n');\n` +
    `process.exit(${code});\n`;
  script(join(bin, 'claude'), logger('claude', 0));
  script(join(bin, 'fzf'), logger('fzf', 130));
  script(join(bin, 'codex'), `#!${process.execPath}\nconst fs = require('fs');\n` +   // `codex mcp list --json`: no servers
    `fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: 'codex', cwd: process.cwd(), argv: process.argv.slice(2), role: process.env.ORBIT_SESSION_ROLE ?? null }) + '\\n');\n` +
    `if (process.argv.includes('mcp')) process.stdout.write('[]');\n` + POLICY_STUB);
  script(join(bin, 'gh'), '#!/bin/sh\necho "[]"\n');   // no open PRs, and never the network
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
  return { base, main, env, git, calls, cleanup };
}

// zsh(fx, body, stubs): source agents.zsh in a clean zsh (no rc files), replace the probes of live
// processes with fixture data, then run body. A zsh with no exit status (a signal ended it, or it never started)
// fails here (tests/helpers/child-status.mjs), naming the signal, so no caller's status assertion reports a bare null.
function zsh(fx, body, { roots = '', sessions = '', holds = '', env = {} } = {}) {
  const prelude = [
    `source ${JSON.stringify(AGENTS)}`,
    '_agent_roots() { [[ -n $STUB_ROOTS ]] && print -r -- "$STUB_ROOTS"; return 0; }',
    '_bg_sessions() { [[ -n $STUB_SESSIONS ]] && print -r -- "$STUB_SESSIONS"; return 0; }',
    '_agent_holds() { [[ -n $STUB_HOLDS ]] && print -r -- "$STUB_HOLDS"; return 0; }',
    '_agent_jobs() { return 0; }',
  ].join('\n');
  const r = spawnSync('zsh', ['-f', '-c', `${prelude}\n${body}`], {
    cwd: fx.main, encoding: 'utf8', timeout: 60_000, env: { ...fx.env, STUB_ROOTS: roots, STUB_SESSIONS: sessions, STUB_HOLDS: holds, ...env },
  });
  return exited(r, `zsh ${JSON.stringify(body.trim().split('\n').at(-1).slice(0, 80))}`);
}

const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const NOW = 2_000_000_000;

// words(cmd): the words a shell makes of a command line (the tab evals it), env prefixes included.
function words(cmd, shell = 'sh') {
  // Inspect the agent argv without executing the host follow-up in this argument-only helper.
  cmd = cmd.split('; _seedling_agent_status=$?;')[0];
  const r = spawnExited(shell, ['-c', 'eval "set -- $1"; printf "%s\\0" "$@"', shell, cmd], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.split('\0').slice(0, -1);
}
const BS = { topic: 'Levy reminders by SMS', dir: '/h/wt/brainstorm', main: '/h/project', wt: '/h/wt', sha: '1a2b3c4', ideas: '/h/ideas', ops: '/h/orbit/ops', date: '2026-10-01', project: PROJECT, servers: SERVERS, yolo: false, session: '11111111-1111-4111-8111-111111111111' };
// A program that logs {tool, cwd, argv, stdin, env} to OPS_LOG and prints the given text.
const fakeBin = (tool, { code = 0, stdout = '', readStdin = true, mcpList = '[]' } = {}) => `#!${process.execPath}\nconst fs = require('fs');\n` +
  `if (process.argv.includes('mcp')) { fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: ${JSON.stringify(tool)}, argv: process.argv.slice(2), role: process.env.ORBIT_SESSION_ROLE ?? null }) + '\\n'); process.stdout.write(${JSON.stringify(mcpList)}); process.exit(0); }\n` +
  POLICY_STUB +
  `const stdin = ${readStdin ? "(() => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } })()" : "''"};\n` +
  `fs.appendFileSync(process.env.OPS_LOG, JSON.stringify({ tool: ${JSON.stringify(tool)}, cwd: process.cwd(), argv: process.argv.slice(2), stdin, role: process.env.ORBIT_SESSION_ROLE ?? null, token: process.env.SUPABASE_ACCESS_TOKEN ?? null }) + '\\n');\n` +
  `process.stdout.write(${JSON.stringify(stdout)});\nprocess.exit(${code});\n`;
const readLog = (file, tool) => (existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).filter((c) => c.tool === tool); // safety-allow: the stand-ins ran under spawnSync, so they have exited before the read

test('brainstorm Node children: guard and seedling writers use the shared hermetic environment (source)', () => {
  const source = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  assert.match(source, /^import \{ hermeticEnv \} from '\.\/helpers\/hermetic-env\.mjs';$/m);
  // Pin the actual callers, rather than a second copy of the environment allow-list.
  assert.match(source, /spawnExited\(process\.execPath, \[script, 'agent-guard'\], \{ env: hermeticEnv\(\), input:/);
  assert.match(source, /`, worktree\], \{ env: hermeticEnv\(\), encoding: 'utf8' \}\)/);
  assert.match(source, /spawnExited\(process\.execPath, \['--input-type=module', '-e', script\], \{ env: hermeticEnv\(\), encoding: 'utf8' \}\)/);
});

test('brainstorm row: Ops lists SEEDLING (brainstorm) with a preview and opens it through _agent_tab and ops_fzf (source)', () => {
  assert.match(readFileSync(join(OPS, 'ops_view.sh'), 'utf8'), /^__brainstorm__\t\$\{OPS_BRIGHT_WARN\}💡  SEEDLING · start an idea or task\$\{OPS_RESET\}$/m, 'the Ops menu row, coloured through ops/style.sh (EN-MV3IAFFWEXJ0)');
  assert.match(MENU, /^ {4}__brainstorm__\) _ops_run 'SEEDLING \(brainstorm\)' _wt_brainstorm ;;$/m, 'choosing it runs _wt_brainstorm');
  assert.match(MENU, /^ {4}__brainstorm__\)$/m, 'it has a preview');
  assert.ok(fn('wt').includes('if [[ $branch == (brainstorm|seedling) ]]; then _wt_brainstorm; return; fi'), 'both aliases');
  const bs = fn('_wt_brainstorm');
  for (const line of [
    "topic=$(ops_fzf --title 'brainstorm an idea' --prompt topic --mode input",
    "ops_fzf --title 'who thinks it through' --prompt agent",
    'dir=$(_bs_refresh)',
    'out=$(node "$OPS_DIR/brainstorm.mjs" command "$agent" --topic "$topic" --dir "$dir" --main "$ORBIT_MAIN"',
    '_agent_tab "$agent" "$dir" "$title" "$cmd"',
  ]) assert.ok(bs.includes(line), `_wt_brainstorm keeps: ${line}`);
  assert.match(readFileSync(join(OPS, '..', 'plugin', 'lib', 'config.mjs'), 'utf8'), /brainstorm: join\(worktrees, "brainstorm"\),/, 'the space is <worktrees>/brainstorm');
  for (const agent of ['claude', 'codex']) {
    const { title, note } = launch({ ...BS, agent });
    assert.equal(title, '💡 Levy reminders by SMS', 'the tab is titled with a lightbulb and the topic');
    assert.equal(note, '/h/ideas/2026-10-01-levy-reminders-by-sms.md');
  }
  assert.equal(launch({ ...BS, agent: 'claude', topic: 'x'.repeat(60) }).title, `💡 ${'x'.repeat(39)}…`, 'a long topic is cut in the title');
  assert.ok(fn('_agent_retitle').includes('local role=${1:-$AGENT_ROLE} label=$AGENT_LABEL'), 'live titles keep the brainstorm label');
  assert.ok(fn('_tab_watch').includes('local label=$AGENT_LABEL;'));
});

// Typing straight into the recent-seedlings picker names the new seedling: with no row matching the typed
// text, Enter prints the query (fzf's accept-or-print-query), the topic box is skipped and the tab carries it.
test('brainstorm row: a typed topic no recent seedling matches starts a new seedling without the topic box', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const tab = join(fx.base, 'tab');
  const calls = join(fx.base, 'picker-calls');
  const stubs = [
    `ops_fzf() { print -r -- "$*" >> ${JSON.stringify(calls)}; case "$*" in *'recent seedlings'*) cat >/dev/null; print -r -- 'Levy reminders by SMS' ;; *'brainstorm an idea'*) print -u2 'the topic box must not open'; return 1 ;; *'who thinks it through'*) cat >/dev/null; print -r -- $'claude\\tx' ;; esac; }`,
    `_agent_tab() { print -rl -- "$1" "$2" "$3" > ${JSON.stringify(tab)}; print -r -- "$4" > ${JSON.stringify(`${tab}.cmd`)}; }`,
    '_wt_brainstorm',
  ].join('\n');
  mkdirSync(fx.env.ORBIT_IDEAS, { recursive: true });
  writeFileSync(join(fx.env.ORBIT_IDEAS, '2026-10-01-older-idea.md'), '# Older idea\n'); // a saved note, so the picker opens
  const r = zsh(fx, stubs);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.deepEqual(readFileSync(tab, 'utf8').split('\n').slice(0, 3), ['claude', join(fx.env.ORBIT_WT, 'brainstorm'), '💡 Levy reminders by SMS'], 'the typed query is the topic');
  assert.doesNotMatch(readFileSync(calls, 'utf8'), /brainstorm an idea/, 'the topic box is skipped');
  const picker = readFileSync(calls, 'utf8').split('\n').find((l) => l.includes('recent seedlings'));
  assert.match(picker, /--exact/, 'substring matching, so a new topic rarely lands on an old seedling');
  assert.match(picker, /--bind=enter:accept-or-print-query/);
  assert.match(picker, /--keys=enter continue,ctrl-o open file,esc cancel/);
});

test('brainstorm row: the topic box and model choice open a Ghostty tab in the space on the launch command', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const tab = join(fx.base, 'tab');
  const stubs = (agent) => [
    `ops_fzf() { case "$*" in *'recent seedlings'*) cat >/dev/null; print -r -- $'__new__\\tx' ;; *'brainstorm an idea'*) print -r -- 'Levy reminders by SMS' ;; *'who thinks it through'*) cat >/dev/null; print -r -- $'${agent}\\tx' ;; esac; }`,
    `_agent_tab() { print -rl -- "$1" "$2" "$3" > ${JSON.stringify(tab)}; print -r -- "$4" > ${JSON.stringify(`${tab}.cmd`)}; }`,
    '_wt_brainstorm',
  ].join('\n');
  const dir = join(fx.env.ORBIT_WT, 'brainstorm');
  const sha = fx.git('-C', fx.main, 'rev-parse', '--short', 'origin/staging').trim();
  for (const agent of ['claude', 'codex']) {
    const r = zsh(fx, stubs(agent));
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.deepEqual(readFileSync(tab, 'utf8').split('\n').slice(0, 3), [agent, dir, '💡 Levy reminders by SMS'], `${agent}: role, folder, tab title`);
    const w = words(readFileSync(`${tab}.cmd`, 'utf8').trimEnd(), 'zsh');
    assert.deepEqual(w.slice(0, 2), ['AGENT_SHARE=1', 'AGENT_LABEL=💡 Levy reminders by SMS']);
    assert.ok(w.includes('ORBIT_SESSION_ROLE=scoping'));
    assert.equal(w.find((x) => x === agent), agent, `${agent} is the program`);
    assert.match(w.at(-1), new RegExp(`^You are in the fixture brainstorm sandbox \\(fixture: a throwaway project for Orbit's Ops tests\\)\\. Topic: Levy reminders by SMS\\.\\n[\\s\\S]*origin/staging at ${sha}\\b`), `${agent} starts on the brief`);
    assert.match(r.stdout, /a seedling opened in a new tab/);
  }
  assert.ok(existsSync(fx.env.ORBIT_IDEAS), 'the ideas folder exists before the sandbox names it');
  // the Ops menu offers the row, and its preview explains it
  const before = fx.calls('fzf').length;
  assert.equal(zsh(fx, 'COLUMNS=120; ops').status, 0);
  const [menu] = fx.calls('fzf').slice(before);
  assert.match(menu.stdin, /^__brainstorm__\t.*💡  SEEDLING · start an idea or task/m);
  writeFileSync(join(fx.env.ORBIT_IDEAS, 'old.second-opinion-codex.md'), '# Old critique\n');
  writeFileSync(join(fx.env.ORBIT_IDEAS, 'new.socrates-claude.md'), '# New critique\n');
  const pv = zsh(fx, '_ops_preview __brainstorm__');
  assert.match(pv.stdout, /Ask for Socrates/);
  assert.doesNotMatch(pv.stdout, /old.second-opinion|new.socrates/);
  const engine = zsh(fx, '_bs_engine_preview codex');
  assert.match(engine.stdout, /Socrates on request/);
  assert.match(pv.stdout, /SEEDLING \(brainstorm\)/);
  assert.match(pv.stdout, /has the open web \(search, fetch, shell\), reads everything but credential\nfiles \(repo, backlog, memory, Ops files, the project's read-only MCP servers, context7\)\nand keeps only Markdown/);
  assert.ok(pv.stdout.includes(`${fx.env.ORBIT_IDEAS}/`), 'it names the ideas folder');
});

test('brainstorm isolation: the CLEAN UP view lists a permanent space apart, never as kept or eligible', () => {
  const text = [
    'SPACE\t/w/brainstorm\tbrainstorm\t1a2b3c4',
    `AGENT\tclaude:7\tclaude\t7\t\tinteractive\tworking\t${NOW - 60}\t/w/brainstorm\t\t`,
    `AGENT\tcodex:8\tcodex\t8\t\tinteractive\twaiting\t${NOW - 60}\t/w/brainstorm\t\t`,
    `HOLD\t/w/brainstorm\tclaude:7\tfolder\t${NOW}\t`,
  ].join('\n');
  const lines = render({ text, width: 100, git: () => '', now: NOW }).split('\n').map(plain);
  assert.ok(lines.some((l) => /^KEPT \(0\)/.test(l)) && lines.some((l) => /^ELIGIBLE NOW \(0\)/.test(l)), 'neither kept nor eligible');
  const at = lines.findIndex((l) => l === 'PERMANENT (1)');
  assert.ok(at > 0, lines.join('\n'));
  assert.match(lines[at + 1], /^ {2}💡 brainstorm space {2}\/w\/brainstorm$/);
  assert.match(lines[at + 2], /status {4}permanent, never cleaned up; reset to origin\/staging on every open \(now 1a2b3c4\)$/);
  assert.match(lines[at + 3], /sessions  2 open, read-only$/);
  assert.ok(!lines.some((l) => /claude 7 ·|^\s+✗/.test(l)), 'its sessions block nothing and head no group');
  assert.equal(lines.at(-1), '0 eligible · 0 kept · 1 permanent');
  assert.deepEqual(parse(text).spaces, [{ path: '/w/brainstorm', name: 'brainstorm', sha: '1a2b3c4' }]);
});

test('brainstorm isolation: the space stays out of the picker, dispatch and clean-up (source)', () => {
  assert.ok(fn('_wt_rows').includes('[[ -d $wpath && $wpath != "$ORBIT_BRAINSTORM" ]] || continue'), 'never a wt picker row');
  assert.match(fn('_wt_find'), /\/\^branch \//, 'dispatch finds worktrees by branch, and the space has none');
  const clean = fn('_wt_clean');
  const i = clean.indexOf('if [[ $wpath == "$ORBIT_BRAINSTORM" ]]; then');
  assert.ok(i > 0 && clean.indexOf('continue', i) < clean.indexOf('why=()', i), 'wt clean skips it before judging any blocker');
  assert.ok(clean.includes('records+=("SPACE"'), 'the preview lists it as a permanent space');
  assert.ok(fn('_agent_guard').includes('[[ -n $AGENT_SHARE ]] && return 0'), 'the guard is only skipped for launches that ask');
  for (const agent of ['claude', 'codex']) assert.ok(launch({ ...BS, agent }).command.startsWith('AGENT_SHARE=1 '), `${agent}: brainstorm launches share the space`);
});

test('brainstorm isolation: never picked or removed, several sessions share it, the guard holds elsewhere', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const other = join(fx.main, '.claude', 'worktrees', 'chore-x');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/x', other, 'origin/staging');
  const made = zsh(fx, '_bs_refresh');
  assert.equal(made.status, 0, made.stderr);
  const space = made.stdout.trim();
  assert.equal(space, join(fx.env.ORBIT_WT, 'brainstorm'));
  // the picker and dispatch
  const list = zsh(fx, '_wt_list');
  assert.match(list.stdout, new RegExp(`^${other}\\t`, 'm'));
  assert.ok(!list.stdout.includes(space), 'the wt picker never lists the space');
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), new RegExp(`worktree ${space}\\nHEAD [0-9a-f]+\\ndetached\\n`), 'no branch, so dispatch can never find it');
  assert.equal(zsh(fx, '_wt_find brainstorm').stdout, '');
  // clean-up, with two brainstorm sessions open in it
  const roots = [`${space}\tclaude (pid 301)`, `${space}\tcodex (pid 302)`].join('\n');
  const pv = zsh(fx, '_wt_clean --preview', { roots, env: { FZF_PREVIEW_COLUMNS: '100' } });
  assert.equal(pv.status, 0, pv.stderr);
  const lines = plain(pv.stdout).trimEnd().split('\n');
  assert.ok(lines.includes('PERMANENT (1)'), pv.stdout);
  assert.ok(!lines.some((l) => /brainstorm \(detached\)|✗ branch/.test(l)), 'not shown as a blocked worktree');
  assert.match(lines.at(-1), /· 1 permanent$/);
  const r = zsh(fx, '_wt_clean', { roots });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(existsSync(space) && !r.stdout.includes('brainstorm'), 'wt clean leaves it alone, unmentioned');
  assert.ok(!existsSync(other), 'and still removes a finished worktree');
  // the guard: a second agent in an ordinary worktree is refused, brainstorm launches share the space
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/y', other, 'origin/staging');
  const busy = `${other}\tclaude (pid 401)\n${roots}`;
  const plainLaunch = zsh(fx, `cd ${JSON.stringify(other)} && claude`, { roots: busy });
  assert.equal(plainLaunch.status, 1, 'one agent per worktree still holds');
  assert.match(plainLaunch.stdout, /claude not started: this worktree already has claude \(pid 401\)/);
  const { command } = launch({ agent: 'claude', topic: 'Shared space', dir: space, main: fx.main, wt: fx.env.ORBIT_WT, sha: 'abc', ideas: fx.env.ORBIT_IDEAS, project: PROJECT, yolo: false });
  const before = fx.calls('claude').length;
  const shared = zsh(fx, `cd ${shq(space)} && eval ${shq(command)}`, { roots: busy });
  assert.equal(shared.status, 0, shared.stderr + shared.stdout);
  const [call, ...more] = fx.calls('claude').slice(before);
  assert.equal(more.length, 0);
  assert.equal(call.cwd, space, 'a third session starts in the shared space');
  assert.deepEqual(call.argv.slice(0, 2), ['-n', 'brainstorm: Shared space']);
  assert.ok(call.argv.at(-1).includes('`Operator decision (YYYY-MM-DD): ...`'), 'decision Markdown reaches the agent literally');
  assert.match(call.argv.at(-1), /`origin: \{ by: operator, via: seedling, note:/, 'provenance Markdown is not evaluated by the test shell');
});

test('brainstorm clean-up: the backlog worktree\'s lock is orbit:*, which wt clean releases rather than keeps (source)', () => {
  assert.ok(BACKLOG_LOCK_PREFIX.startsWith('orbit:') && !/^orbit:(session|launch)=/.test(BACKLOG_LOCK_PREFIX), BACKLOG_LOCK_PREFIX);
  const clean = fn('_wt_clean');
  assert.ok(clean.includes('if (( wlocked )) && [[ $wlockwhy != orbit:* ]]; then why+=("locked"'), 'only a non-Orbit lock is a blocker');
  assert.ok(clean.includes('elif [[ $wlockwhy == orbit:launch=* && $(_wt_owner "$wpath") == (launch|) ]]; then why+=("locked"'), 'and a launch still starting');
  assert.ok(fn('_wt_unlock_orbit').includes('[[ $reason == orbit:* ]] || return 0'), 'clean-up releases any orbit:* lock before the folder goes');
});

test('brainstorm clean-up: wt clean removes a locked, untouched backlog worktree and keeps one with uncommitted task files as dirty, not locked', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t);
  const cut = (topic) => { const r = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', topic]); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const idle = cut('Idle'), busy = cut('Busy');
  writeFileSync(join(busy, 'docs', 'backlog', 't-brain0000001.md'), '---\nid: T-BRAIN0000001\ntitle: "Minted in a brainstorm"\nstatus: TODO\n---\n');
  for (const w of [idle, busy]) assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), new RegExp(`^worktree ${w}\\n(?:[^\\n]*\\n)*?locked orbit:brainstorm=`, 'm'), `${w} is locked`);
  // the CLEAN UP view: the kept one's blocker is its files, never the lock
  const pv = zsh(fx, '_wt_clean --preview', { env: { FZF_PREVIEW_COLUMNS: '100' } });
  assert.equal(pv.status, 0, pv.stderr);
  const lines = plain(pv.stdout).trimEnd().split('\n');
  assert.ok(lines.some((l) => /^ {2}✓ chore\/mint-brainstorm-idle\s/.test(l)), `eligible:\n${lines.join('\n')}`);
  const at = lines.findIndex((l) => /[├└]─ chore\/mint-brainstorm-busy/.test(l));
  assert.ok(at > 0, `kept:\n${lines.join('\n')}`);
  const block = lines.slice(at + 1, lines.findIndex((l, i) => i > at && /[├└]─ |^\S/.test(l)));
  assert.ok(block.some((l) => /✗ files {5}1 untracked; 0\/1 already on the base \(content or mode differs\)$/.test(l)), block.join('\n'));
  assert.ok(!block.some((l) => /locked/.test(l)), `no locked blocker:\n${block.join('\n')}`);
  // the clean itself
  const r = zsh(fx, '_wt_clean');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(!existsSync(idle), 'the untouched one is removed, its lock released');
  assert.ok(existsSync(busy) && existsSync(join(busy, 'docs', 'backlog', 't-brain0000001.md')), 'the one with a task file stays, file intact');
  assert.match(plain(r.stdout), /chore\/mint-brainstorm-busy\s+· keep: untracked files \(1\); 0\/1 already on the base \(content or mode differs\)$/m);
  assert.ok(!/keep: locked/.test(plain(r.stdout)), r.stdout);
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), new RegExp(`^worktree ${busy}\\n(?:[^\\n]*\\n)*?locked orbit:brainstorm=busy$`, 'm'), 'the kept one keeps its lock');
  assert.ok(!fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').includes(idle));
});

test('brainstorm clean-up: a live seedling in the shared space keeps its untouched backlog worktree until it exits', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t);
  const made = zsh(fx, '_bs_refresh');
  assert.equal(made.status, 0, made.stderr);
  const space = made.stdout.trim();
  const cut = (topic) => {
    const r = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', topic]);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const live = cut('Levy reminders by SMS!'), collision = cut('Levy reminders by SMS!'), other = cut('Another topic');
  const roots = `${space}\tclaude (pid 301)`;
  const record = (status, cwd = space, name = 'brainstorm: Levy reminders by SMS!') =>
    ['AGENT', 'claude:301', 'claude', '301', '', 'interactive', status, NOW - 60, cwd, name, ''].join('\t');
  const locked = () => {
    const trees = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
    for (const tree of [live, collision]) assert.match(trees,
      new RegExp(`^worktree ${tree}\\n(?:[^\\n]*\\n)*?locked orbit:brainstorm=levy-reminders-by-sms$`, 'm'), 'the live seedling keeps its topic locks, including numbered branches');
  };

  for (const status of ['working', 'waiting', 'idle', '']) {
    const holds = record(status);
    const dry = zsh(fx, '_wt_clean -n', { roots, holds });
    assert.equal(dry.status, 0, dry.stderr + dry.stdout);
    assert.match(plain(dry.stdout), /chore\/mint-brainstorm-levy-reminders-by-sms\s+· keep: held by claude:301/, `live status ${status || 'unknown'}: ${dry.stdout}`);
    assert.match(plain(dry.stdout), /chore\/mint-brainstorm-levy-reminders-by-sms-2\s+· keep: held by claude:301/);
    if (existsSync(other)) assert.match(plain(dry.stdout), /chore\/mint-brainstorm-another-topic\s+✓ would remove/, 'another topic remains eligible');
    const view = zsh(fx, '_wt_clean --preview', { roots, holds, env: { FZF_PREVIEW_COLUMNS: '120' } });
    assert.equal(view.status, 0, ended(view));
    assert.match(plain(view.stdout), /brainstorm: Levy reminders by SMS!/);
    assert.match(plain(view.stdout), /[├└]─ chore\/mint-brainstorm-levy-reminders-by-sms/);
    assert.match(plain(view.stdout), /owns this seedling backlog worktree/);
    const clean = zsh(fx, '_wt_clean', { roots, holds });
    assert.equal(clean.status, 0, clean.stderr + clean.stdout);
    assert.ok(existsSync(live) && existsSync(collision), `the untouched worktrees stay for a live ${status || 'unknown'} seedling`);
    locked();
  }
  assert.ok(!existsSync(other), 'the unrelated untouched tree was removed');
  // Neither another topic in the space nor the same name outside it owns this tree.
  const holds = [record('working', space, 'brainstorm: Another topic'), record('working', fx.main)].join('\n');
  const clean = zsh(fx, '_wt_clean', { roots, holds });
  assert.equal(clean.status, 0, clean.stderr + clean.stdout);
  assert.ok(!existsSync(live) && !existsSync(collision), 'the abandoned trees are unlocked and removed after their seedling exits');
  assert.ok(!fx.git('-C', fx.main, 'worktree', 'list', '--porcelain').includes(live));
});

// BF-MVRNPP1RHPUT: on macOS CI the test above saw the preview's zsh end with status null and no stderr, which its
// status assertion read as a bare `null !== 0`. Reproduced: a preview ended from outside, by SIGKILL as it probes
// for live agents, after printing to stderr. The helper names both; on the parent commit it returned the null status.
test('brainstorm clean-up: a preview ended by a signal is reported with the signal and its stderr, never as a bare null status', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t);
  const body = ['_ops_prs_refresh() { :; }', '_wt_facts() { :; }', "_wt_probe() { print -u2 probing; kill -KILL $$; }", '_wt_clean --preview'].join('\n');
  assert.throws(() => zsh(fx, body), (e) => {
    assert.ok(e.message.includes('zsh "_wt_clean --preview" ended without an exit status: status null, signal SIGKILL\nstderr: probing\n'), e.message);
    return true;
  });
});

// The SIGPIPE hypothesis, refuted: zsh forks each pipeline element but the last, so of the preview's
// `{ facts; holds; records } | node clean_view.mjs` only the forked writer can take a SIGPIPE, never the shell
// itself. Here the view exits unread while the writer still has more than a pipe's buffer (64 KiB) to write: 100 KB
// of facts, from a file (an environment string over 128 KiB is E2BIG on Linux).
test('brainstorm clean-up: the preview survives its view closing the pipe before reading', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t);
  writeFileSync(join(fx.base, 'bin', 'node'), `#!/bin/sh\ncase "$1" in */clean_view.mjs) echo 'view closed'; exit 0 ;; esac\nexec ${shq(process.execPath)} "$@"\n`);
  chmodSync(join(fx.base, 'bin', 'node'), 0o755);
  const r = zsh(fx, `_wt_facts() { repeat 1000 print -r -- ${'x'.repeat(99)}; }\n_wt_clean --preview`);
  assert.equal(r.status, 0, ended(r));
  assert.equal(r.stdout, 'view closed\n');
});

test('brainstorm clean-up: the preview defers background job notifications and restores the caller option', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t);
  const r = zsh(fx, `
    setopt notify
    functions -c _wt_candidates fixture_candidates
    _wt_candidates() {
      print -ru2 -- "checking worktrees: notify=$options[notify]"
      fixture_candidates "$@"
    }
    _wt_clean --preview || exit $?
    print -ru2 -- "caller: notify=$options[notify]"
  `);
  assert.equal(r.status, 0, ended(r));
  assert.match(r.stderr, /^checking worktrees: notify=off$/m);
  assert.match(r.stderr, /^caller: notify=on$/m);
});

test('brainstorm clean-up: live topic matching uses the launch slug for Unicode, long and punctuation-only topics', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t), space = join(fx.env.ORBIT_WT, 'brainstorm');
  const topics = ['İstanbul plans', 'A'.repeat(45), '!!!'];
  const trees = topics.map(topic => {
    const r = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', topic]);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  });
  const holds = topics.map((topic, i) => ['AGENT', `claude:${301 + i}`, 'claude', 301 + i, '', 'interactive', 'working', NOW - 60, space, `brainstorm: ${topic}`, ''].join('\t')).join('\n');
  const dry = zsh(fx, '_wt_clean -n', { holds });
  assert.equal(dry.status, 0, dry.stderr + dry.stdout);
  assert.match(plain(dry.stdout), /would remove 0 · kept 3/);
  const clean = zsh(fx, '_wt_clean', { holds });
  assert.equal(clean.status, 0, clean.stderr + clean.stdout);
  assert.ok(trees.every(tree => existsSync(tree)), 'all topic shapes keep their actual launch trees');
});

test('brainstorm clean-up: a failed seedling ownership check refuses cleanup and keeps the locked tree', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t);
  const r = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Owner check']);
  assert.equal(r.status, 0, r.stderr);
  const tree = r.stdout.trim(), node = join(fx.base, 'bin', 'node');
  writeFileSync(node, `#!/bin/sh\n[ "$2" != live-topics ] || exit 1\nexec ${shq(process.execPath)} "$@"\n`);
  chmodSync(node, 0o755);
  const clean = zsh(fx, '_wt_clean');
  assert.equal(clean.status, 1, clean.stderr + clean.stdout);
  assert.match(clean.stderr, /cleanup refused: seedling ownership checks failed/);
  assert.ok(existsSync(tree), 'unknown ownership never makes a tree eligible');
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /locked orbit:brainstorm=owner-check/);
});

test('brainstorm sandbox launch: Claude starts with NotebookEdit and every tool a server denies off, and a write-only-ideas sandbox', () => {
  const brief = 'BRIEF';
  const a = claudeArgs({ ...BS, brief });
  const val = (flag) => a[a.indexOf(flag) + 1];
  assert.deepEqual(a.slice(0, 5), ['-n', 'brainstorm: Levy reminders by SMS', '--model', 'opus', '--no-chrome'], 'Claude on the project\'s brainstorm model (default opus)');
  assert.equal(claudeArgs({ ...BS, brief, model: 'sonnet' })[3], 'sonnet', 'brainstorm.model picks it');
  assert.deepEqual(a.slice(-2), ['--', brief], 'the brief comes after --, so no list option swallows it');
  const deny = val('--disallowedTools').split(',');
  for (const tool of ['NotebookEdit', 'EnterWorktree', 'Workflow', 'CronCreate', 'RemoteTrigger']) assert.ok(deny.includes(tool), `${tool} is disallowed`);
  for (const tool of ['Edit', 'Write']) assert.ok(!deny.includes(tool), `${tool} is offered, behind the edit guard`);
  for (const tool of ['apply_migration', 'deploy_edge_function', 'create_branch', 'delete_branch', 'merge_branch', 'rebase_branch', 'reset_branch']) {
    assert.ok(deny.includes(`mcp__supabase__${tool}`), `the mutating Supabase tool ${tool} is disallowed (the server's deny list)`);
  }
  assert.deepEqual(deny, claudeDeny(SERVERS, { edits: true }));
  assert.deepEqual(claudeDeny({}), CLAUDE_DENY, 'a caller that does not install the edit guard (the Socrates reviewer) keeps every edit tool denied');
  const settings = JSON.parse(val('--settings'));
  assert.deepEqual(settings.sandbox, {
    enabled: true, failIfUnavailable: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false, excludedCommands: [],
    filesystem: {
      allowWrite: ['/h/ideas'],
      denyWrite: ['/h/wt/brainstorm', '/h/wt', '/h/project', ...markdownOnlyDenies('/h/ideas')],
      denyRead: brainstorm.credentialFiles(),
    },
    credentials: { envVars: brainstorm.CREDENTIAL_VARS.map((name) => ({ name, mode: 'deny' })) },
  }, 'shell writes only Markdown in the ideas folder: the space, every worktree and the main checkout (its .git too) denied, credentials unreadable; no network block, so nothing prompts');
  assert.deepEqual(settings.permissions, {
    allow: ['WebSearch', 'WebFetch(domain:*)', 'Skill', 'Agent', 'mcp__law-index', 'mcp__supabase', 'mcp__github_read', 'Edit(//h/ideas/**)'],
    deny: [...brainstorm.credentialFiles().map((p) => `Read(${p.startsWith('/') ? `/${p}` : p})`),
      ...['/h/wt/brainstorm', '/h/wt', '/h/project'].flatMap((p) => [`Edit(/${p})`, `Edit(/${p}/**)`]), ...markdownOnlyDenies('/h/ideas').map((p) => `Edit(/${p})`), 'Edit(//h/ideas/*/*)'],
  }, 'the web (every host, for sandboxed commands too), skills, subagents, the project\'s read-only MCP servers and edits directly in the ideas folder are pre-approved; the Read tool never reads a credential file, nor the edit tools write a denied path or a folder beneath the ideas folder');
  assert.equal(settings.disableAllHooks, false);
  assert.deepEqual(settings.hooks.PreToolUse[0].matcher, 'Agent|Task');
  assert.deepEqual(settings.hooks.PreToolUse[0].hooks[0], { type: 'command', command: 'node /h/orbit/ops/brainstorm.mjs agent-guard || exit 2', timeout: 10, onFailure: 'block' }, 'a guard that crashes or times out refuses');
  assert.ok(a.includes('--strict-mcp-config'), 'only the MCP servers named here');
  assert.deepEqual(JSON.parse(val('--mcp-config')).mcpServers, {
    'law-index': { type: 'stdio', command: 'node', args: ['/h/project/scripts/index/mcp-server.mjs'] },
    supabase: { type: 'stdio', command: 'node', args: ['/h/orbit/ops/brainstorm.mjs', 'supabase-mcp', '--main', '/h/project', '--environment', 'staging'] },
    github_read: { type: 'stdio', command: 'node', args: ['/h/orbit/ops/github_read_mcp.mjs', '--main', '/h/project'] },
    context7: { type: 'http', url: 'https://mcp.context7.com/mcp' },
  }, 'the project\'s servers plus context7 (docs)');
  for (const bad of [/dangerously/, /bypassPermissions/, /--permission-mode/, /--add-dir/, /--allowedTools/]) assert.ok(!a.some((x) => bad.test(x)), `no ${bad}`);
  const launched = launch({ ...BS, agent: 'claude' });
  const w = words(launched.command);
  assert.deepEqual(w.slice(0, 5), ['AGENT_SHARE=1', 'AGENT_LABEL=💡 Levy reminders by SMS', 'ORBIT_SESSION_ROLE=scoping', 'ORBIT_WORKTREE_GUARD_SKIP=1', 'claude']);
  assert.deepEqual(w.slice(5, -1), claudeArgs({ ...BS, brief: 'x', review: { note: launched.note, reviewer: 'antigravity', fallback: 'codex' } }).slice(0, -1), 'the command line quotes every flag intact');
});

test('brainstorm sandbox launch: Codex starts in its read-only profile with only the ideas folder writable', () => {
  const a = codexArgs({ ...BS, brief: 'BRIEF', names: ['node_repl', 'computer-use', 'law-index', 'supabase'], home: '/h/u' });
  const cfg = a.filter((_, i) => a[i - 1] === '-c');
  const fs = codexFilesystem({ ideas: '/h/ideas', home: '/h/u' });
  assert.deepEqual(cfg.slice(0, 6), [
    'default_permissions="brainstorm"',
    'permissions.brainstorm.extends=":read-only"',
    `permissions.brainstorm.filesystem=${fs}`,
    'permissions.brainstorm.network.enabled=true',
    'approval_policy="never"',
    'model_reasoning_effort="high"',
  ], "Codex's read-only profile plus the ideas folder and the network; nothing can escalate; high reasoning");
  assert.ok(fs.startsWith('{"/h/ideas"="write",'), 'the ideas folder is the one write path');
  for (const d of markdownOnlyDenies('/h/ideas')) assert.ok(fs.includes(`${JSON.stringify(d)}="deny"`), `${d} denied`);
  for (const f of ['/h/u/.claude.json', '/h/u/.ssh', '/h/u/**/.env*']) assert.ok(fs.includes(`${JSON.stringify(f)}="deny"`), `${f} denied (~/ is the home folder)`);
  assert.ok(!fs.includes('~'), 'Codex gets absolute paths');
  assert.ok(cfg.includes('mcp_servers.node_repl.enabled=false') && cfg.includes('mcp_servers.computer-use.enabled=false'), 'every other MCP server is off');
  assert.ok(cfg.includes('mcp_servers.law-index={command="node",args=["/h/project/scripts/index/mcp-server.mjs"],default_tools_approval_mode="approve"}'));
  assert.ok(cfg.includes('mcp_servers.supabase={command="node",args=["/h/orbit/ops/brainstorm.mjs","supabase-mcp","--main","/h/project","--environment","staging"],default_tools_approval_mode="approve"}'));
  assert.deepEqual(a.filter((_, i) => a[i - 1] === '--disable'), CODEX_DISABLE);
  for (const f of ['apps', 'multi_agent', 'computer_use', 'browser_use']) assert.ok(CODEX_DISABLE.includes(f), `${f} is off`);
  assert.equal(a.at(-1), 'BRIEF');
  for (const bad of [/^-s$/, /^--sandbox/, /dangerously/, /^--add-dir/, /^--full-auto/, /^--yolo/, /approve-for-me/, /sandbox_mode/]) {
    assert.ok(!a.some((x) => bad.test(x)), `no ${bad}: the -s flag would replace the profile, the rest would widen it`);
  }
  assert.throws(() => codexArgs({ ...BS, brief: 'x', names: ['we ird'] }), /refusing to launch/, 'a server it cannot switch off stops the launch');
  assert.deepEqual(codexServerNames('[mcp_servers.node_repl]\ncommand = "x"\n[mcp_servers.node_repl.env]\nA = "1"\n[mcp_servers."computer-use"]\n[features]\n'), ['node_repl', 'computer-use']);
});

test('R: a Codex seedling has one temporary folder of its own: the profile writes it, the shell points TMPDIR and TMPPREFIX at it', () => {
  const tmp = '/h/temp/orbit-seedling-a';
  const backlog = { branch: 'chore/mint-brainstorm-x', worktree: '/h/wt/x', dir: '/h/wt/x/backlog' };
  const a = codexArgs({ ...BS, brief: 'B', backlog, home: '/h/u', tmp });
  const cfg = a.filter((_, i) => a[i - 1] === '-c');
  const fs = codexFilesystem({ ideas: '/h/ideas', backlog, home: '/h/u', tmp });
  assert.ok(cfg.includes(`permissions.brainstorm.filesystem=${fs}`));
  const rules = Object.entries(JSON.parse(fs.replace(/"=/g, '":')));
  assert.deepEqual(rules.filter(([, mode]) => mode === 'write').map(([path]) => path), ['/h/ideas', backlog.dir, tmp], 'one temporary folder, and /tmp at large stays read-only');
  for (const d of [...markdownOnlyDenies('/h/ideas'), ...markdownOnlyDenies(backlog.dir)]) assert.ok(rules.some(([path, mode]) => path === d && mode === 'deny'), `${d} stays denied`);
  assert.ok(!rules.some(([path, mode]) => mode === 'deny' && path.startsWith(tmp)), 'a temporary file need not be Markdown');
  // TMPPREFIX: zsh names its here-document files from it, not from TMPDIR, and its default is under /tmp
  assert.ok(cfg.includes(`shell_environment_policy.set.TMPDIR="${tmp}"`));
  assert.ok(cfg.includes(`shell_environment_policy.set.TMPPREFIX="${tmp}/zsh"`));
  const launched = launch({ ...BS, agent: 'codex', tmp });
  assert.ok(words(launched.command).includes(`shell_environment_policy.set.TMPDIR="${tmp}"`), 'the launch passes it through');
  assert.ok(launched.config.includes(`shell_environment_policy.set.TMPDIR="${tmp}"`), 'and the inventory check runs under the same words');
  const none = codexArgs({ ...BS, brief: 'B', home: '/h/u' });
  assert.ok(!none.some((x) => x.startsWith('shell_environment_policy.set')), 'no folder, no variables naming one');
});

test('R: the Codex launch makes the temporary folder before the tab opens, a new one each time, and refuses without one', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-bs-tmp-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const bin = join(base, 'bin'), main = join(base, 'main'), dir = join(base, 'wt', 'brainstorm'), temp = join(base, 'temp');
  for (const d of [bin, main, dir, temp, join(base, 'codex-home')]) mkdirSync(d, { recursive: true });
  spawnExited('git', ['init', '-q', '-b', 'staging', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, extra: { brainstorm: { model: 'opus' } } });
  writeFileSync(join(bin, 'codex'), fakeBin('codex', { mcpList: '[]' }));
  chmodSync(join(bin, 'codex'), 0o755);
  const run = (TMPDIR) => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'codex', '--topic', 'x', '--dir', dir, '--main', main, '--wt', join(base, 'wt'), '--sha', 'abc', '--ideas', join(base, 'ideas')],
    { env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, OPS_LOG: join(base, 'calls.jsonl'), CODEX_HOME: join(base, 'codex-home'), TMPDIR }, encoding: 'utf8' }); // path-allow: git and node exercise brainstorming against a scratch store and a provider stub
  const folderOf = (r) => {
    assert.equal(r.status, 0, r.stderr);
    return words(r.stdout.trimEnd().split('\n').slice(2).join('\n')).find((w) => w.startsWith('shell_environment_policy.set.TMPDIR=')).match(/="(.*)"$/)[1];
  };
  const first = folderOf(run(temp)), second = folderOf(run(temp));
  assert.notEqual(first, second, 'each launch has its own');
  for (const f of [first, second]) {
    assert.equal(dirname(f), temp, 'under the temporary root the launch inherited');
    assert.equal(lstatSync(f).mode & 0o777, 0o700, 'other users cannot read it');
  }
  // the tab removes it when Codex exits, and the tab keeps Codex's exit status
  const tail = run(temp).stdout.trimEnd().split('; _seedling_agent_status=$?')[1];
  const folder = tail.match(/rm -rf -- '?([^';]+)/)[1];
  const tab = spawnExited('sh', ['-c', `(exit 7); _seedling_agent_status=$?${tail}`], { encoding: 'utf8' });
  assert.equal(tab.status, 7, tab.stderr);
  assert.ok(existsSync(first) && !existsSync(folder), 'its own folder goes, and no other');
  const refused = run(join(base, 'no-such-folder'));
  assert.equal(refused.status, 1, 'a seedling with no temporary folder does not open');
  assert.match(refused.stderr, /^brainstorm: /);
  assert.equal(refused.stdout, '', 'no command for the tab to run');
});

// BF-MW3DJISP8OAW: the folder was made before the checks that can still refuse, and a refusal left it behind, one
// per retry. Each launch here has a temporary root of its own (not the fixture's base), so a leftover shows.
test('R: a refused launch leaves no temporary folder: an unknown MCP server, a replaced policy, an unreadable policy', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-bs-tmp-refused-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const bin = join(base, 'bin'), main = join(base, 'main'), dir = join(base, 'wt', 'brainstorm');
  for (const d of [bin, main, dir, join(base, 'codex-home')]) mkdirSync(d, { recursive: true });
  spawnExited('git', ['init', '-q', '-b', 'staging', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, extra: { brainstorm: { model: 'opus' } } });
  const fakes = {
    'an unknown MCP server': fakeBin('codex', { mcpList: JSON.stringify([{ name: 'notes', enabled: true, transport: { type: 'stdio', command: 'notes-mcp' } }]) }),
    'a replaced policy': fakeBin('codex').replace(POLICY_STUB, `if (process.argv.includes('prompt-input')) { process.stdout.write(${JSON.stringify(promptInput(permissionsBlock({ sandbox: 'read-only' })))}); process.exit(0); }\n`),
    'an unreadable policy': fakeBin('codex').replace(POLICY_STUB, "if (process.argv.includes('prompt-input')) { console.error('no such subcommand'); process.exit(2); }\n"),
  };
  for (const [why, fake] of Object.entries(fakes)) {
    writeFileSync(join(bin, 'codex'), fake);
    chmodSync(join(bin, 'codex'), 0o755);
    const temp = mkdtempSync(join(base, 'temp-'));
    const r = spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'codex', '--topic', 'x', '--dir', dir, '--main', main, '--wt', join(base, 'wt'), '--sha', 'abc', '--ideas', join(base, 'ideas')],
      { env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, OPS_LOG: join(base, 'calls.jsonl'), CODEX_HOME: join(base, 'codex-home'), TMPDIR: temp }, encoding: 'utf8' }); // path-allow: git and node exercise brainstorming against a scratch store and a provider stub
    assert.equal(r.status, 1, `${why}: refused\n${r.stderr}`);
    assert.equal(r.stdout, '', `${why}: no command for a tab`);
    assert.deepEqual(readdirSync(temp), [], `${why}: its temporary folder is gone too`);
  }
});

test('R: a launcher-made temporary folder (--tmp) is used when it is a private orbit-seedling-* folder, refused and left alone otherwise', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-bs-tmp-given-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const bin = join(base, 'bin'), main = join(base, 'main'), dir = join(base, 'wt', 'brainstorm');
  for (const d of [bin, main, dir, join(base, 'codex-home')]) mkdirSync(d, { recursive: true });
  spawnExited('git', ['init', '-q', '-b', 'staging', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, extra: { brainstorm: { model: 'opus' } } });
  writeFileSync(join(bin, 'codex'), fakeBin('codex'));
  chmodSync(join(bin, 'codex'), 0o755);
  const run = (tmp) => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'codex', '--topic', 'x', '--dir', dir, '--main', main, '--wt', join(base, 'wt'), '--sha', 'abc', '--tmp', tmp, '--ideas', join(base, 'ideas')],
    { env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, OPS_LOG: join(base, 'calls.jsonl'), CODEX_HOME: join(base, 'codex-home'), TMPDIR: join(base, 'unused') }, encoding: 'utf8' }); // path-allow: git and node exercise brainstorming against a scratch store and a provider stub
  const made = (name, mode) => { const f = join(base, name); mkdirSync(f, { mode }); chmodSync(f, mode); return f; };
  const own = made('orbit-seedling-own', 0o700);
  const r = run(own);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(words(r.stdout.trimEnd().split('\n').slice(2).join('\n')).includes(`shell_environment_policy.set.TMPDIR="${own}"`), 'the profile names the given folder');
  for (const [why, folder] of [['another name', made('scratch', 0o700)], ['readable by others', made('orbit-seedling-open', 0o755)]]) {
    const refused = run(folder);
    assert.equal(refused.status, 1, `${why}: refused`);
    assert.match(refused.stderr, /is not a private orbit-seedling-\* folder/);
    assert.ok(existsSync(folder), `${why}: a folder it did not accept is not its to remove`);
  }
});

test('R: the tab removes its temporary folder as soon as the agent exits, before the host steps, with command rm', { skip: NO_ZSH }, (t) => {
  const fx = bwFixture(t);
  writeFileSync(join(fx.base, 'bin', 'codex'), fakeBin('codex'));
  chmodSync(join(fx.base, 'bin', 'codex'), 0o755);
  const cut = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Ordered cleanup']);
  assert.equal(cut.status, 0, cut.stderr);
  const r = bwCli(fx, ['command', 'codex', '--topic', 'Ordered cleanup', '--main', fx.main, '--dir', fx.main, '--wt', fx.env.ORBIT_WT,
    '--sha', 'abc', '--ideas', fx.env.ORBIT_IDEAS, '--backlog-wt', cut.stdout.trim()]);
  assert.equal(r.status, 0, r.stderr);
  const cmd = r.stdout.trimEnd().split('\n').slice(2).join('\n');
  const tmp = words(cmd).find((w) => w.startsWith('shell_environment_policy.set.TMPDIR=')).match(/="(.*)"$/)[1];
  const tail = cmd.split('; _seedling_agent_status=$?')[1];
  assert.ok(tail.startsWith(`; command rm -rf -- ${brainstorm.sq(tmp)};`), `the first step after the agent, before any host step: ${tail.slice(0, 200)}`);
  assert.ok(tail.indexOf('seedling_land.mjs') > tail.indexOf('command rm'), 'landing comes after');
  // An alias or a function named rm in the operator's interactive shell does not stand in for it.
  const removal = tail.split(';')[1];
  const tab = spawnExited('zsh', ['-f', '-c', `alias rm='print -r -- aliased'\nrm() { print -r -- function; }\n(exit 4); _seedling_agent_status=$?;${removal}; (exit "$_seedling_agent_status")`], { encoding: 'utf8' });
  assert.equal(tab.status, 4, tab.stderr);
  assert.equal(tab.stdout, '', 'neither the alias nor the function ran');
  assert.ok(!existsSync(tmp), 'the folder is gone');
});

// The refusals as the seedling met them: Codex's own sandbox, the profile's words, no model turn. macOS with Codex
// only (CI has no Codex); the task file records a run.
test('R: under the real Codex profile a here-document and git work, and every wall still refuses', { skip: process.platform === 'darwin' && onPath('codex') ? false : 'needs Codex on macOS' }, (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-bs-sandbox-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), main = join(base, 'main'), ideas = join(base, 'ideas'), tmp = join(base, 'tmp'), backlog = { branch: 'x', worktree: join(base, 'bwt'), dir: join(base, 'bwt', 'backlog') };
  for (const d of [join(home, '.ssh'), join(home, '.codex'), main, ideas, tmp, backlog.dir]) mkdirSync(d, { recursive: true });
  spawnExited('git', ['init', '-q', main]); hermeticGit(main);
  writeFileSync(join(home, '.ssh', 'id_probe'), 'a key\n');
  const args = codexArgs({ main, ideas, brief: 'B', servers: {}, backlog, home, tmp });
  const profile = args.flatMap((x, i) => args[i - 1] === '-c' && /^(default_permissions|permissions\.|shell_environment_policy\.)/.test(x) ? ['-c', x] : []);
  const inSandbox = (...cmd) => spawnExited('codex', ['sandbox', ...profile, '--', ...cmd], { cwd: main, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, CODEX_HOME: join(home, '.codex') } }); // path-allow: Codex's sandbox runs against scratch folders
  if (inSandbox('true').status !== 0) { t.skip('Codex cannot start its sandbox here (already inside one)'); return; }
  const shell = (line) => inSandbox('zsh', '-lc', line);

  const here = shell("cat <<'E'\nthrough a here-document\nE");
  assert.equal(here.status, 0, here.stderr);
  assert.match(here.stdout, /through a here-document/);
  const python = shell("python3 - <<'PY'\nimport tempfile; print(tempfile.gettempdir())\nPY");
  if (onPath('python3')) assert.equal(python.stdout.trim(), tmp, python.stderr);
  if (spawnExited('xcrun', ['--find', 'git']).status === 0) {
    spawnExited('/usr/bin/git', ['--version']);   // the host's git before the tab opens, as the space's refresh is
    const git = inSandbox('/usr/bin/git', 'status', '--short');
    assert.equal(git.status, 0, git.stderr);
    assert.doesNotMatch(git.stderr, /couldn't create cache file/);
    // a key the launcher's cache has never held: it may say it could not save the entry, and git still runs
    assert.equal(inSandbox('env', `TOOLCHAINS=orbit-probe-${process.pid}`, '/usr/bin/git', 'status', '--short').status, 0);
  }
  assert.equal(shell(`echo note > ${shq(join(ideas, 'note.md'))}`).status, 0, 'the output folders still take Markdown');

  const slashTmp = `/tmp/orbit-probe-${process.pid}`;
  for (const [what, file] of [['the main checkout', join(main, 'x.md')], ['a .mjs file in the backlog dir', join(backlog.dir, 'evil.mjs')], ['/tmp at large', slashTmp]]) {
    assert.notEqual(shell(`echo x > ${shq(file)}`).status, 0, `${what} refuses a write`);
    assert.ok(!existsSync(file), `${what} has no new file`);
  }
  const key = shell(`cat ${shq(join(home, '.ssh', 'id_probe'))}`);
  assert.notEqual(key.status, 0, 'a credential file refuses a read');
  assert.doesNotMatch(key.stdout, /a key/);
});

test('brainstorm sandbox launch: Codex is asked which MCP servers it would start, and any unknown one stops the launch', (t) => {
  const allowed = brainstormServers({ main: '/h/project', ops: '/h/orbit/ops', servers: SERVERS });
  const ours = [
    { name: 'law-index', enabled: true, transport: { type: 'stdio', command: 'node', args: ['/h/project/scripts/index/mcp-server.mjs'] } },
    { name: 'supabase', enabled: true, transport: { type: 'stdio', command: 'node', args: ['/h/orbit/ops/brainstorm.mjs', 'supabase-mcp', '--main', '/h/project', '--environment', 'staging'] } },
    { name: 'context7', enabled: true, transport: { type: 'streamable_http', url: 'https://mcp.context7.com/mcp?client=x' } },
    { name: 'node_repl', enabled: false, transport: { type: 'stdio', command: 'node_repl' } },
  ];
  assert.deepEqual(unexpectedServers(ours, allowed), [], 'our two servers, context7 and switched-off ones pass');
  assert.deepEqual(unexpectedServers([...ours, { name: 'supabase-hosted', enabled: true, transport: { type: 'streamable_http', url: 'https://mcp.supabase.com/mcp' } }], allowed), ['supabase-hosted'], 'a plugin server nobody listed');
  assert.deepEqual(unexpectedServers([{ ...ours[1], transport: { type: 'streamable_http', url: 'https://mcp.supabase.com/mcp' } }], allowed), ['supabase'], 'a known name with another transport');
  const reviewer = reviewerServers({ main: '/h/project', servers: SERVERS, allow: ['law-index'] });
  assert.deepEqual(unexpectedServers([ours[0], ours[2]], reviewer), ['context7'], 'the reviewer keeps only brainstorm.reviewerServers');
  assert.deepEqual(unexpectedServers([ours[1]], reviewer), ['supabase'], 'and no other');
  // the CLI asks the codex on PATH, with the launch's own -c/--disable words, before printing anything
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-bs-mcp-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const bin = join(base, 'bin'), log = join(base, 'calls.jsonl'), main = join(base, 'main'), dir = join(base, 'wt', 'brainstorm');
  for (const d of [bin, main, dir, join(base, 'codex-home')]) mkdirSync(d, { recursive: true });
  spawnSync('git', ['init', '-q', '-b', 'staging', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, extra: { brainstorm: BRAINSTORM } });
  const run = (list) => {
    writeFileSync(join(bin, 'codex'), fakeBin('codex', { mcpList: JSON.stringify(list) }));
    chmodSync(join(bin, 'codex'), 0o755);
    return spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'codex', '--topic', 'x', '--dir', dir, '--main', main, '--wt', join(base, 'wt'), '--sha', 'abc', '--ideas', join(base, 'ideas')],
      { env: { PATH: `${bin}:${process.env.PATH}`, HOME: base, OPS_LOG: log, CODEX_HOME: join(base, 'codex-home'), TMPDIR: base }, encoding: 'utf8' }); // path-allow: git, zsh and node exercise brainstorming against scratch stores and provider stubs
  };
  const good = ours.map((s) => s.name === 'law-index' ? { ...s, transport: { ...s.transport, args: [join(main, 'scripts', 'index', 'mcp-server.mjs')] } }
    : s.name === 'supabase' ? { ...s, transport: { ...s.transport, args: [join(OPS, 'brainstorm.mjs'), 'supabase-mcp', '--main', main, '--environment', 'staging'] } } : s);
  let r = run(good);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\nAGENT_SHARE=1 .* codex -c /);
  const [call] = readLog(log, 'codex');
  assert.deepEqual(call.argv.slice(-3), ['mcp', 'list', '--json']);
  assert.ok(call.argv.includes('default_permissions="brainstorm"') && call.argv.includes('multi_agent'), 'asked under the launch\'s own flags');
  r = run([...good, { name: 'notes', enabled: true, transport: { type: 'stdio', command: 'notes-mcp' } }]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Codex would start MCP servers this sandbox does not know \(notes\); refusing/);
  assert.equal(r.stdout, '', 'no command, so no tab');
});

const noStderr = (t) => t.mock.method(console, 'error', () => {});

// Missing runtime discovery or launching with argv different from the verified inventory breaks these cases.
function pluginMcpFixture(t, { honour = true, failList = 0, malformed = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-plugin-mcp-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main'), dir = join(base, 'space'), ideas = join(base, 'ideas'), bin = join(base, 'bin');
  const home = join(base, 'codex-home'), log = join(base, 'calls.jsonl');
  const definition = join(home, 'plugins', 'cache', 'fixture-market', 'fixture-plugin', '1', '.mcp.json');
  for (const d of [main, dir, ideas, bin, dirname(definition)]) mkdirSync(d, { recursive: true });
  spawnSync('git', ['init', '-q', '-b', 'staging', main]); hermeticGit(main);
  adoptFixture(main, { backlog: false, extra: { brainstorm: BRAINSTORM } });
  const note = join(ideas, 'plugin.md'); writeFileSync(note, '# Plugin regression\n');
  const plugin = { name: 'cua_repl', enabled: true, transport: { type: 'stdio', command: 'plugin-mcp', args: [] } };
  writeFileSync(definition, JSON.stringify({ mcpServers: { cua_repl: { command: 'plugin-mcp' } } }));
  writeFileSync(join(home, 'config.toml'), '[mcp_servers.node_repl]\ncommand="configured-mcp"\n');
  const inventory = [plugin,
    { name: 'node_repl', enabled: true, transport: { type: 'stdio', command: 'configured-mcp' } },
    { name: 'law-index', enabled: true, transport: { type: 'stdio', command: 'node', args: [join(main, 'scripts/index/mcp-server.mjs')] } },
    { name: 'context7', enabled: true, transport: { type: 'streamable_http', url: 'https://mcp.context7.com/mcp' } },
    { name: 'already-off', enabled: false, transport: { type: 'stdio', command: 'off-mcp' } },
  ];
  // Only the external CLI is doubled. It models the installed CLI's transport requirement for a plugin override.
  writeFileSync(join(bin, 'codex'), `#!${process.execPath}\nconst fs = require('fs');
const argv = process.argv.slice(2), file = process.env.OPS_LOG;
const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\\n').filter(Boolean).map(JSON.parse) : []; // safety-allow: the stub reads the lines its earlier runs appended, each exited
fs.appendFileSync(file, JSON.stringify({tool:'codex', argv}) + '\\n');
if (argv.includes('mcp')) {
  const n = previous.filter(c => c.argv.includes('mcp')).length + 1;
  if (n === ${failList}) { console.error('inventory failed'); process.exit(2); }
  if (${malformed}) { process.stdout.write('{bad'); process.exit(0); }
  const list = ${JSON.stringify(inventory)};
  for (const s of list) if (${honour} && argv.includes('mcp_servers.' + s.name + '.enabled=false')) {
    if (s.name === 'cua_repl' && !argv.includes('mcp_servers.cua_repl={command="false",enabled=false}')) {
      console.error('invalid transport'); process.exit(1);
    }
    s.enabled = false;
  }
  process.stdout.write(JSON.stringify(list));
} else {
  ${POLICY_STUB}
  fs.readFileSync(0, 'utf8');
  process.stdout.write(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'A critique.'}}) + '\\n');
}
`);
  chmodSync(join(bin, 'codex'), 0o755);
  const env = { PATH: `${bin}:${process.env.PATH}`, HOME: base, CODEX_HOME: home, OPS_LOG: log, ORBIT_IDEAS: ideas, TMPDIR: base }; // path-allow: git, zsh and node exercise brainstorming against scratch stores and provider stubs
  const run = (mode) => spawnExited(process.execPath, mode === 'review'
    ? [join(OPS, 'socrates.mjs'), '--reviewer', 'codex', '--file', note, '--context', main]
    : [join(OPS, 'brainstorm.mjs'), 'command', 'codex', '--topic', 'x', '--dir', dir, '--main', main, '--wt', join(base, 'wt'), '--sha', 'abc', '--ideas', ideas],
  { env, encoding: 'utf8' });
  return { run, log, definition, ideas };
}

for (const mode of ['review', 'brainstorm']) {
  test(`Codex ${mode}: discovers and disables plugin-only MCP servers before validating the final launch`, t => {
    const fx = pluginMcpFixture(t), r = fx.run(mode);
    assert.equal(r.status, 0, r.stderr);
    const calls = readLog(fx.log, 'codex'), lists = calls.filter(c => c.argv.includes('mcp'));
    assert.equal(lists.length, 2, 'discover, then verify');
    assert.ok(!lists[0].argv.includes('mcp_servers.cua_repl.enabled=false'), 'not in any config file');
    assert.ok(lists[1].argv.includes('mcp_servers.cua_repl.enabled=false'), 'plugin is switched off');
    assert.ok(lists[1].argv.includes('mcp_servers.node_repl.enabled=false'), 'configured servers are still switched off');
    assert.ok(!lists[1].argv.includes('mcp_servers.node_repl={command="false",enabled=false}'), 'configured transport does not need a seed');
    assert.ok(!lists[1].argv.includes('mcp_servers.law-index.enabled=false'), 'kept project server');
    assert.ok(!lists[1].argv.includes('mcp_servers.already-off.enabled=false'), 'disabled servers need no override');
    const launched = mode === 'review' ? calls.find(c => c.argv[0] === 'exec').argv : words(r.stdout.trimEnd().split('\n').slice(2).join('\n')).slice(3);
    const config = a => a.flatMap((v, i) => ['-c', '--disable'].includes(a[i - 1]) ? [a[i - 1], v] : []);
    // A review's preflight is asked under the unattended child caps too (BF-MW3FI0Z4GTSO), so its words are the session's.
    assert.deepEqual(config(launched), config(lists[1].argv), 'the validated words and unattended child caps reach the actual session');
    if (mode === 'review') {
      assert.ok(lists[1].argv.includes('mcp_servers.context7.enabled=false'), 'review keeps only reviewerServers');
      assert.match(readFileSync(join(fx.ideas, 'plugin.socrates-codex.md'), 'utf8'), /A critique\./);
    } else assert.ok(!lists[1].argv.includes('mcp_servers.context7.enabled=false'), 'brainstorm retains its documented docs server');
  });

  test(`Codex ${mode}: a plugin server that survives switch-off still refuses and names its definition`, t => {
    const fx = pluginMcpFixture(t, { honour: false }), r = fx.run(mode);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /cua_repl/);
    assert.ok(r.stderr.includes(fx.definition), r.stderr);
    assert.equal(r.stdout, '', 'no session command or critique');
    assert.equal(readLog(fx.log, 'codex').filter(c => c.argv[0] === 'exec').length, 0);
  });

  for (const opts of [{ failList: 1 }, { failList: 2 }, { malformed: true }]) {
    test(`Codex ${mode}: refuses unavailable inventory ${JSON.stringify(opts)}`, t => {
      const fx = pluginMcpFixture(t, opts), r = fx.run(mode);
      assert.equal(r.status, 1);
      assert.equal(r.stdout, '');
      assert.match(r.stderr, opts.malformed ? /JSON/ : /inventory failed/);
      assert.equal(readLog(fx.log, 'codex').filter(c => c.argv.includes('mcp')).length, opts.failList || 1);
      assert.equal(readLog(fx.log, 'codex').filter(c => c.argv[0] === 'exec').length, 0);
    });
  }
}

test('brainstorm sandbox launch: a Supabase server is read-only on the environment the config names, and a subagent cannot ask for a worktree', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-bs-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const log = join(base, 'calls.jsonl'), bin = join(base, 'mcp-server-supabase'), main = join(base, 'project'), other = join(base, 'elsewhere');
  for (const d of [main, other]) { mkdirSync(d); spawnSync('git', ['init', '-q', '-b', 'staging', d]); hermeticGit(d); }
  adoptFixture(main, { backlog: false, extra: { environments: { staging: { supabaseRef: 'fixture-staging-ref' }, production: { supabaseRef: 'fixture-production-ref', readOnly: true } } } });
  adoptFixture(other, { backlog: false, extra: { environments: { staging: { supabaseRef: 'other-ref' } } } });
  writeFileSync(bin, fakeBin('supabase', { readStdin: false }));
  chmodSync(bin, 0o755);
  writeFileSync(join(base, '.claude.json'), JSON.stringify({ projects: { [main]: { mcpServers: { supabase: {
    command: bin, args: ['--project-ref', 'not-staging'], env: { SUPABASE_ACCESS_TOKEN: 'sbp_fixture' } } } } } }));
  const s = supabaseServer({ main, ref: 'fixture-staging-ref', home: base, env: {} });
  assert.deepEqual(s.args, ['--project-ref', 'fixture-staging-ref', '--read-only', '--features', 'database,docs,debugging,development'], 'pinned to the named environment and read-only, whatever the server config says');
  const script = join(OPS, 'brainstorm.mjs');
  const env = { PATH: process.env.PATH, HOME: base, OPS_LOG: log }; // path-allow: git, zsh and node exercise brainstorming against scratch stores and provider stubs
  let r = spawnExited(process.execPath, [script, 'supabase-mcp', '--main', main, '--environment', 'staging'], { env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const [call] = readLog(log, 'supabase');
  assert.deepEqual(call.argv, s.args);
  assert.equal(call.token, 'sbp_fixture');
  r = spawnExited(process.execPath, [script, 'supabase-mcp', '--main', main, '--environment', 'qa'], { env, encoding: 'utf8' });
  assert.equal(r.status, 1, 'an environment the config does not name: no server');
  assert.match(r.stderr, /--environment must name an environment with a supabaseRef/);
  r = spawnExited(process.execPath, [script, 'supabase-mcp', '--main', other, '--environment', 'staging'], { env, encoding: 'utf8' });
  assert.equal(r.status, 1, 'no token, no server');
  const guard = (input) => spawnExited(process.execPath, [script, 'agent-guard'], { env: hermeticEnv(), input: JSON.stringify(input), encoding: 'utf8' });
  assert.equal(guard({ tool_name: 'Agent', tool_input: { prompt: 'read', isolation: 'worktree' } }).status, 2);
  assert.equal(guard({ tool_name: 'Agent', tool_input: { prompt: 'read' } }).status, 0);
});

test('second opinion: one critique turn from the other model, written beside the note and nowhere else', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-second-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ideas = join(base, 'ideas'), bin = join(base, 'bin'), checkout = join(base, 'checkout'), log = join(base, 'calls.jsonl');
  for (const d of [ideas, bin, checkout, join(base, 'codex-home')]) mkdirSync(d, { recursive: true });
  const git = (...a) => spawnSync('git', ['-C', checkout, ...a], { encoding: 'utf8', env: hermeticEnv({ GIT_CONFIG_NOSYSTEM: '1' }) });
  git('init', '-q'); hermeticGit(checkout); writeFileSync(join(checkout, 'AGENTS.md'), 'rules\n'); git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'x');
  const note = join(ideas, '2026-10-01-levy-reminders-by-sms.md');
  writeFileSync(note, '# Levy reminders by SMS\n\n## Verdict\nready\n');
  const events = [{ type: 'thread.started', thread_id: 't1' }, { type: 'item.completed', item: { type: 'agent_message', text: 'thinking…' } },
    { type: 'item.completed', item: { type: 'agent_message', text: 'Codex says: the SMS gateway already exists.' } }, { type: 'turn.completed' }];
  writeFileSync(join(bin, 'codex'), fakeBin('codex', { stdout: events.map((e) => JSON.stringify(e)).join('\n') + '\n' }));
  writeFileSync(join(bin, 'claude'), fakeBin('claude', { stdout: JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'Claude says: parked is wiser.', session_id: 's' }) }));
  for (const b of ['codex', 'claude']) chmodSync(join(bin, b), 0o755);
  const env = { PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: base, ORBIT_SESSION_ROLE: 'scoping', OPS_LOG: log, ORBIT_IDEAS: ideas, CODEX_HOME: join(base, 'codex-home') }; // path-allow: git, zsh and node exercise brainstorming against scratch stores and provider stubs
  const review = (...a) => spawnExited(process.execPath, [join(OPS, 'socrates.mjs'), ...a, '--context', checkout], { env, encoding: 'utf8' });

  let r = review('--reviewer', 'codex', '--file', note);
  assert.equal(r.status, 0, r.stderr);
  const codexOut = join(ideas, '2026-10-01-levy-reminders-by-sms.socrates-codex.md');
  assert.equal(r.stdout.trim(), codexOut, 'it prints where the critique went');
  assert.match(readFileSync(codexOut, 'utf8'), /^# Socrates \(codex\) on 2026-10-01-levy-reminders-by-sms\.md\n[\s\S]*Codex says: the SMS gateway already exists\.\n$/);
  const execs = () => readLog(log, 'codex').filter((c) => c.argv[0] === 'exec');
  const [listed] = readLog(log, 'codex');
  assert.deepEqual(listed.argv.slice(-3), ['mcp', 'list', '--json'], 'Codex is asked for its MCP servers first');
  const [cx] = execs();
  assert.equal(cx.cwd, checkout);
  assert.equal(cx.role, null, 'the second opinion remains execution');
  for (const f of ['exec', '--ephemeral', 'default_permissions="orbit_review"', 'permissions.orbit_review.extends=":read-only"', 'approval_policy="never"', '-C', checkout]) assert.ok(cx.argv.includes(f), `codex runs read-only: ${f}`);
  assert.ok(!cx.argv.includes('-s'), 'no -s, which would replace the review profile (BF-MW3FI0Z4GTSO)');
  assert.deepEqual(cx.argv.filter((_, i) => cx.argv[i - 1] === '--disable'), CODEX_DISABLE);
  assert.match(cx.stdin, new RegExp(`<idea-note path="${note}">\\n# Levy reminders by SMS\\n`), 'the note goes to the reviewer as data');

  r = review('--reviewer', 'claude', '--file', note);
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(join(ideas, '2026-10-01-levy-reminders-by-sms.socrates-claude.md'), 'utf8'), /Claude says: parked is wiser\./);
  const [cl] = readLog(log, 'claude');
  assert.equal(cl.role, null, 'the second opinion remains execution');
  for (const [flag, value] of [['--tools', 'Read,Grep,Glob'], ['--setting-sources', ''], ['--model', 'claude-fable-5-1[1m]']]) assert.equal(cl.argv[cl.argv.indexOf(flag) + 1], value);
  assert.ok(cl.argv.includes('--no-session-persistence') && cl.argv.includes('--strict-mcp-config'));

  assert.deepEqual(readdirSync(ideas).sort(), ['2026-10-01-levy-reminders-by-sms.md', '2026-10-01-levy-reminders-by-sms.socrates-claude.md', '2026-10-01-levy-reminders-by-sms.socrates-codex.md']);
  assert.equal(git('status', '--porcelain', '--ignored').stdout, '', 'nothing written in the checkout the reviewer read');
  // a file outside both allowed roots is refused before any model runs; a failed turn writes nothing
  const stray = join(base, 'stray.md');
  writeFileSync(stray, '# Outside both roots\n');
  r = review('--reviewer', 'codex', '--file', stray);
  assert.equal(r.status, 64);
  assert.equal(execs().length, 1, 'no model ran');
  // Any Markdown in the main checkout may be reviewed; same basename in different folders stays distinct.
  for (const dir of ['batches/demo', 'docs']) {
    mkdirSync(join(checkout, dir), { recursive: true });
    const program = join(checkout, dir, 'PROGRAM.md');
    writeFileSync(program, '# Program\n\nA proposed program.\n');
    r = review('--reviewer', 'codex', '--file', program);
    assert.equal(r.status, 0, r.stderr);
    const out = join(checkout, '.orbit/reviews', ({ 'batches/demo': 'batches-demo-program-6f4519ee81', docs: 'docs-program-eb4ac6ff99' })[dir] + '.socrates-codex.md');
    assert.equal(r.stdout.trim(), out);
    assert.match(readFileSync(out, 'utf8'), /Codex says: the SMS gateway already exists/);
    const last = execs().at(-1);
    // each turn has a temporary folder of its own (BF-MW3FI0Z4GTSO): the same words, but for its name
    const anyTmp = (argv) => argv.map((w) => w.replace(/orbit-socrates-[A-Za-z0-9]+/g, 'orbit-socrates-*'));
    assert.deepEqual(anyTmp(last.argv), anyTmp(cx.argv), 'repository reviews retain the same read-only reviewer arguments');
    assert.match(last.stdin, /A proposed program/);
    assert.doesNotMatch(last.stdin, /Another model wrote the idea note/, 'a program is not presented as a seedling note');
  }
  // A planner's unlanded file lives in a worktree; review an ideas snapshot with that worktree as context.
  const wt = join(base, 'planning');
  assert.equal(git('worktree', 'add', '-q', '-b', 'planning', wt).status, 0);
  mkdirSync(join(ideas, 'program-candidate'));
  const candidate = join(ideas, 'program-candidate/PROGRAM.md');
  writeFileSync(candidate, '# Unlanded program\n');
  r = review('--reviewer', 'codex', '--file', candidate, '--context', wt);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), join(ideas, 'program-candidate/PROGRAM.socrates-codex.md'));
  assert.equal(execs().at(-1).cwd, wt);
  assert.match(execs().at(-1).stdin, /referenced stage plans and tasks/);
  for (const [path, slug] of [['docs/a-b.md', 'docs-a-b-17eed39c8d'], ['docs/a/b.md', 'docs-a-b-41d73c7134']]) {
    const file = join(checkout, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '# Distinct document: ' + path);
    r = review('--reviewer', 'claude', '--file', file);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), join(checkout, '.orbit/reviews', slug + '.socrates-claude.md'));
  }
  assert.ok(existsSync(join(checkout, '.orbit/reviews/docs-a-b-17eed39c8d.socrates-claude.md')));
  assert.ok(existsSync(join(checkout, '.orbit/reviews/docs-a-b-41d73c7134.socrates-claude.md')), 'colliding readable slugs keep both reviews');
  const beforeRefusal = execs().length;
  const escaped = join(checkout, 'escape.md');
  symlinkSync(stray, escaped);
  for (const file of [escaped, join(checkout, '..', 'stray.md'), join(checkout, 'not-markdown.txt')]) {
    if (file.endsWith('.txt')) writeFileSync(file, 'text');
    r = review('--reviewer', 'codex', '--file', file);
    assert.equal(r.status, 64, r.stderr);
  }
  assert.equal(execs().length, beforeRefusal, 'resolved paths and extensions are checked before calling the model');
  const reviews = join(checkout, '.orbit/reviews');
  rmSync(reviews, { recursive: true });
  symlinkSync(ideas, reviews);
  r = review('--reviewer', 'codex', '--file', join(checkout, 'AGENTS.md'));
  assert.equal(r.status, 64, 'a linked reviews directory cannot redirect output outside the checkout');
  assert.equal(execs().length, beforeRefusal);
  rmSync(reviews);

  // a link the session planted at the critique's name is replaced, never followed
  const victim = join(base, 'victim.txt');
  writeFileSync(victim, 'keep\n');
  rmSync(codexOut);
  symlinkSync(victim, codexOut);
  r = review('--reviewer', 'codex', '--file', note);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(victim, 'utf8'), 'keep\n', 'the link target is untouched');
  assert.ok(lstatSync(codexOut).isFile() && !lstatSync(codexOut).isSymbolicLink());
  // Codex reporting a server nobody expects stops the review before any turn
  writeFileSync(join(bin, 'codex'), fakeBin('codex', { mcpList: JSON.stringify([{ name: 'notes', enabled: true, transport: { command: 'notes-mcp' } }]) }));
  const before = execs().length;
  r = review('--reviewer', 'codex', '--file', note);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Codex would start MCP servers this sandbox does not know \(notes\)/);
  assert.equal(execs().length, before);
  writeFileSync(join(bin, 'codex'), fakeBin('codex', { code: 3 }));
  rmSync(codexOut);
  r = review('--reviewer', 'codex', '--file', note);
  assert.equal(r.status, 1);
  assert.ok(!existsSync(codexOut), 'a failed turn leaves no critique');
});

test('brainstorm refresh: one detached space made plainly, reset to origin/<base> and cleaned on every open (source)', () => {
  const refresh = fn('_bs_refresh');
  assert.ok(refresh.includes('$g -C "$main" worktree add -q --detach --lock --reason "$_BS_MARK" "$dir" origin/$ORBIT_BASE'), 'a plain detached worktree, marked');
  assert.ok(refresh.includes('g=(git -c core.hooksPath=/dev/null)'), 'git runs with hooks off');
  assert.ok(refresh.includes('if [[ $mark != "$_BS_MARK" ||'), 'only a worktree carrying the mark is reset');
  assert.ok(refresh.includes('if [[ ${dir:A} == ${main:A} || ${main:A} == ${dir:A}/* ]]; then'), 'never the main checkout');
  assert.ok(!/new-worktree\.sh|pnpm|npm |ln -s/.test(refresh), 'no dependency install, no env links');
  assert.ok(refresh.includes('git -C "$main" fetch -q origin "$ORBIT_BASE"'));
  assert.ok(refresh.includes('$g -C "$dir" checkout -q -f --detach origin/$ORBIT_BASE && $g -C "$dir" reset -q --hard &&'));
  assert.ok(refresh.includes('$g -C "$dir" clean -q -ffdx'), 'stray files go, ignored ones too');
});

test('brainstorm refresh: a first open, a stale space and a dirty one all end on origin/staging with a clean tree', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  writeFileSync(join(fx.main, 'scripts', 'new-worktree.sh'), `#!/bin/sh\necho '{"tool":"new-worktree"}' >> "$OPS_LOG"\nexec git worktree add -q "$@"\n`);
  const space = join(fx.env.ORBIT_WT, 'brainstorm');
  const open = () => { const r = zsh(fx, '_bs_refresh'); assert.equal(r.status, 0, r.stderr + r.stdout); assert.equal(r.stdout.trim(), space); };
  const assertFresh = (why) => {
    const head = fx.git('-C', space, 'rev-parse', 'HEAD').trim();
    assert.equal(head, fx.git('-C', fx.main, 'rev-parse', 'origin/staging').trim(), `${why}: HEAD is origin/staging`);
    assert.equal(fx.git('-C', space, 'branch', '--show-current').trim(), '', `${why}: no branch`);
    assert.equal(fx.git('-C', space, 'status', '--porcelain', '--ignored').trim(), '', `${why}: a clean tree`);
  };
  // first open
  open();
  assertFresh('first open');
  assert.equal(fx.calls('new-worktree').length, 0, 'not made with new-worktree.sh');
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), new RegExp(`worktree ${space}\\nHEAD [0-9a-f]+\\ndetached\\nlocked ops brainstorm space\\n`), 'marked as the space');
  for (const f of ['node_modules', '.env.local', join('.husky', '_')]) assert.ok(!existsSync(join(space, f)), `no ${f}`);
  // stale: staging moves on after the space was made
  writeFileSync(join(fx.main, 'NEW.md'), 'new\n');
  fx.git('-C', fx.main, 'add', 'NEW.md');
  fx.git('-C', fx.main, 'commit', '-q', '-m', 'move staging on');
  fx.git('-C', fx.main, 'push', '-q', 'origin', 'staging');
  open();
  assertFresh('stale space');
  assert.ok(existsSync(join(space, 'NEW.md')));
  // dirty: an edit, a staged file, an untracked file, an ignored one and a branch checked out by hand
  fx.git('-C', space, 'switch', '-q', '-c', 'chore/oops');
  writeFileSync(join(space, 'NEW.md'), 'edited\n');
  writeFileSync(join(space, 'staged.md'), 'x\n');
  fx.git('-C', space, 'add', 'staged.md');
  writeFileSync(join(space, 'stray.txt'), 'x\n');
  mkdirSync(join(space, '.claude'), { recursive: true });
  writeFileSync(join(space, '.claude', 'settings.local.json'), '{}\n');
  open();
  assertFresh('dirty space');
  assert.equal(readFileSync(join(space, 'NEW.md'), 'utf8'), 'new\n');
  // never the main checkout, and never a worktree of the repo that lacks the mark
  const mainRefused = zsh(fx, `ORBIT_BRAINSTORM=${JSON.stringify(fx.main)}; _bs_refresh`);   // after the config set it
  assert.equal(mainRefused.status, 1);
  assert.match(mainRefused.stderr, /cannot be the main checkout/);
  fx.git('-C', fx.main, 'worktree', 'unlock', space);
  fx.git('-C', fx.main, 'worktree', 'remove', '--force', space);
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'chore/handmade', space, 'origin/staging');
  writeFileSync(join(space, 'wip.txt'), 'mine\n');
  const unmarked = zsh(fx, '_bs_refresh');
  assert.equal(unmarked.status, 1);
  assert.match(unmarked.stderr, /is not the brainstorm space/);
  assert.ok(existsSync(join(space, 'wip.txt')) && fx.git('-C', space, 'branch', '--show-current').trim() === 'chore/handmade', 'left exactly as it was');
  // a folder at that path that is not this repo's worktree is refused, not reset
  fx.git('-C', fx.main, 'worktree', 'remove', '--force', space);
  rmSync(space, { recursive: true, force: true });
  fx.git('-C', fx.main, 'worktree', 'prune');
  mkdirSync(space, { recursive: true });
  writeFileSync(join(space, 'mine.txt'), 'keep\n');
  const r = zsh(fx, '_bs_refresh');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /is not the brainstorm space/);
  assert.ok(existsSync(join(space, 'mine.txt')), 'its files are untouched');
});

// BF-MX4L09HFCRK0: the main checkout was cloned again while its worktrees folder was kept, so the space's folder
// still names <main>/.git/worktrees/brainstorm, which the new clone lacks. Before the fix _bs_refresh refused it
// with "is not the brainstorm space", which failed EINSTEIN Qualify and BRAINSTORM alike.
test('BF-MX4L09HFCRK0: an orphaned space (its registration gone, as after a re-clone) is moved aside, kept whole, and the space rebuilt', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const space = join(fx.env.ORBIT_WT, 'brainstorm');
  const admin = join(fx.main, '.git', 'worktrees', 'brainstorm');
  let r = zsh(fx, '_bs_refresh');
  assert.equal(r.status, 0, r.stderr);
  writeFileSync(join(space, '.gitignore'), 'edited by a session\n');   // a tracked edit
  writeFileSync(join(space, 'untracked.md'), 'a stray idea\n');        // an untracked file
  rmSync(admin, { recursive: true, force: true });                     // the re-clone: the admin folder is gone
  assert.doesNotMatch(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), /locked ops brainstorm space/, 'no mark to read');

  r = zsh(fx, '_bs_refresh');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), space, 'prints the space');
  // AC1: the space is rebuilt, registered, locked with the mark, detached on origin/staging with a clean tree
  assert.match(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), new RegExp(`worktree ${space}\\nHEAD [0-9a-f]+\\ndetached\\nlocked ops brainstorm space\\n`));
  assert.equal(fx.git('-C', space, 'rev-parse', 'HEAD').trim(), fx.git('-C', fx.main, 'rev-parse', 'origin/staging').trim());
  assert.equal(fx.git('-C', space, 'status', '--porcelain', '--ignored').trim(), '');
  assert.equal(readFileSync(join(space, '.gitignore'), 'utf8'), '.claude/\n');
  // the old folder sits beside it under a timestamped name with every file it had, and one stderr line says where
  const aside = readdirSync(fx.env.ORBIT_WT).filter((n) => /^brainstorm\.orphaned-\d{8}-\d{6}$/.test(n));
  assert.equal(aside.length, 1, `one moved-aside folder: ${readdirSync(fx.env.ORBIT_WT)}`);
  const old = join(fx.env.ORBIT_WT, aside[0]);
  assert.equal(readFileSync(join(old, '.gitignore'), 'utf8'), 'edited by a session\n');
  assert.equal(readFileSync(join(old, 'untracked.md'), 'utf8'), 'a stray idea\n');
  assert.ok(existsSync(join(old, 'scripts', 'backlog.sh')), 'its tracked files too');
  const lines = r.stderr.trim().split('\n').filter((l) => l.startsWith('brainstorm:'));
  assert.equal(lines.length, 1, r.stderr);
  assert.ok(lines[0].includes(`moved aside to ${old}`), lines[0]);
  // AC2: git run in the folder moved aside never resolves to the rebuilt space's admin folder
  const there = spawnExited('git', ['-C', old, 'rev-parse', '--absolute-git-dir'], { env: fx.env, encoding: 'utf8' });
  assert.ok(there.status !== 0 || realpathSync(there.stdout.trim()) !== realpathSync(admin), `the moved folder resolves to ${there.stdout}`);
  const index = spawnExited('git', ['-C', old, 'status', '--porcelain'], { env: fx.env, encoding: 'utf8' });
  assert.notEqual(index.status, 0, 'it cannot read the new space\'s index');
  assert.equal(fx.git('-C', space, 'status', '--porcelain').trim(), '', 'and the new space is untouched by it');
  // it is still recognised as an orphan, so clean-up lists it under ORPHANED and wt drop can remove it; the space is not
  const listed = zsh(fx, '_wt_orphans');
  assert.equal(listed.status, 0, listed.stderr);
  assert.deepEqual(listed.stdout.trim().split('\n'), [old]);
  // a second open leaves both alone: nothing more is moved aside
  r = zsh(fx, '_bs_refresh');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readdirSync(fx.env.ORBIT_WT).filter((n) => n.startsWith('brainstorm.orphaned-')).length, 1);
});

test('BF-MX4L09HFCRK0: only the orphan is moved aside; a folder whose .git names another repository is refused and left as it was', { skip: NO_ZSH }, (t) => {
  const fx = fixture();
  t.after(fx.cleanup);
  const space = join(fx.env.ORBIT_WT, 'brainstorm');
  const otherRepo = join(fx.base, 'elsewhere');
  fx.git('init', '-q', otherRepo); hermeticGit(otherRepo);
  mkdirSync(space, { recursive: true });
  const gitfile = `gitdir: ${join(otherRepo, '.git', 'worktrees', 'brainstorm')}\n`;
  writeFileSync(join(space, '.git'), gitfile);
  writeFileSync(join(space, 'mine.txt'), 'keep\n');
  const r = zsh(fx, '_bs_refresh');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /is not the brainstorm space/);
  assert.match(r.stderr, /move it aside and retry/, 'names no menu entry');
  assert.doesNotMatch(r.stderr, /open BRAINSTORM/);
  assert.equal(readFileSync(join(space, '.git'), 'utf8'), gitfile, 'its .git untouched');
  assert.deepEqual(readdirSync(space).sort(), ['.git', 'mine.txt']);
  assert.deepEqual(readdirSync(fx.env.ORBIT_WT), ['brainstorm'], 'nothing moved aside');
  // a malformed .git file is no orphan either
  writeFileSync(join(space, '.git'), 'not a gitdir line\n');
  const malformed = zsh(fx, '_bs_refresh');
  assert.equal(malformed.status, 1);
  assert.deepEqual(readdirSync(fx.env.ORBIT_WT), ['brainstorm']);
});

// ── brainstorm backlog worktree: on Orbit's built-in backlog the session may mint and edit tasks in one worktree ──
// bwFixture: a main checkout whose backlog is the built-in one through a shim, with an origin; worktrees under wt.
// yolo: the repository allows yolo and the machine's switch is on for it (the rule-bypass guard then judges edits).
function bwFixture(t, { builtin = true, yolo = false, linked = false } = {}) {
  const fx = fixture();
  t.after(fx.cleanup);
  const shim = join(fx.main, 'scripts', 'backlog-cli.sh');
  writeFileSync(shim, `#!/bin/sh\nexec node ${join(OPS, 'backlog_cli.mjs')} "$@"\n`);
  chmodSync(shim, 0o755);
  if (builtin || yolo) {
    const cfg = JSON.parse(readFileSync(join(fx.main, '.orbit', 'config.json'), 'utf8'));
    if (builtin) cfg.backlog = { dir: 'docs/backlog', cli: 'scripts/backlog-cli.sh', operator: 'operator' };
    if (yolo) cfg.yolo = { migrations: 'additive' };
    writeFileSync(join(fx.main, '.orbit', 'config.json'), `${JSON.stringify(cfg, null, 2)}\n`);
  }
  if (yolo) {
    fx.env.XDG_CONFIG_HOME = join(fx.env.HOME, 'config');
    mkdirSync(join(fx.env.XDG_CONFIG_HOME, 'orbit'), { recursive: true });
    writeFileSync(switchFile(fx.env, fx.env.HOME), JSON.stringify({ [fx.main]: { since: '2026-10-10T00:00:00.000Z' } }));
  }
  const tasks = join(fx.main, 'docs', 'backlog');
  mkdirSync(tasks, { recursive: true });
  writeFileSync(join(tasks, '.keep'), '');
  if (linked) {
    renameSync(tasks, join(fx.main, 'docs', 'tasks'));
    symlinkSync('tasks', tasks);
  }
  fx.git('-C', fx.main, 'add', '-A');
  fx.git('-C', fx.main, 'commit', '-q', '-m', 'backlog');
  fx.git('-C', fx.main, 'push', '-q', 'origin', 'staging');
  return fx;
}
const bwCli = (fx, args) => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), ...args], { cwd: fx.main, env: fx.env, encoding: 'utf8' });

function linkedBacklog(t) {
  const fx = bwFixture(t, { linked: true });
  const cut = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Linked backlog']);
  assert.equal(cut.status, 0, cut.stderr);
  const worktree = cut.stdout.trim();
  const command = () => bwCli(fx, ['command', 'codex', '--topic', 'Linked backlog', '--main', fx.main, '--dir', fx.main,
    '--wt', fx.env.ORBIT_WT, '--sha', 'abc', '--ideas', fx.env.ORBIT_IDEAS, '--backlog-wt', worktree]);
  return { fx, worktree, command };
}

test('symlinked seedling backlog uses the canonical writable root and Markdown denies', t => {
  const { fx, worktree, command } = linkedBacklog(t);
  const r = command();
  assert.equal(r.status, 0, r.stderr);
  const probe = fx.calls('codex').find(c => c.argv.includes('prompt-input'));
  const policy = probe.argv.find(w => w.startsWith('permissions.brainstorm.filesystem='));
  const root = join(worktree, 'docs', 'tasks');
  assert.ok(policy.includes(`${JSON.stringify(root)}="write"`), 'the grant names docs/tasks');
  assert.ok(!policy.includes(join(worktree, 'docs', 'backlog')), 'the policy contains no alias');
  for (const d of markdownOnlyDenies(root)) assert.ok(policy.includes(`${JSON.stringify(d)}="deny"`), d);
});

test('symlinked seedling backlog passes real Codex command preflight', { skip: !onPath('codex') }, t => {
  const { fx, command } = linkedBacklog(t);
  rmSync(join(fx.base, 'bin', 'codex')); // use the installed CLI with the fixture HOME and CODEX_HOME
  mkdirSync(fx.env.CODEX_HOME, { recursive: true });
  const r = command();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /seedling_land\.mjs/); // command generated, without executing a model turn
});

test('symlinked seedling backlog escaping its registered worktree refuses before Codex starts', t => {
  const { fx, worktree, command } = linkedBacklog(t);
  const alias = join(worktree, 'docs', 'backlog');
  rmSync(alias);
  symlinkSync(fx.base, alias);
  const r = command();
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /path escapes its owning directory through a symlink/);
  assert.equal(r.stdout, '');
  assert.deepEqual(fx.calls('codex'), []);
  assert.deepEqual(readdirSync(fx.env.ORBIT_IDEAS), []);
  assert.ok(!existsSync(join(fx.base, '.status.lock')));
});

test('seedling host reserves the legacy backlog lock on creation and before reopening a tree', t => {
  const fx = bwFixture(t);
  const made = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Lock cutover']);
  assert.equal(made.status, 0, made.stderr);
  const bwt = made.stdout.trim(), legacy = join(bwt, 'docs', 'backlog', '.status.lock');
  const oldWriter = () => withLock(legacy, () => assert.fail('older writer entered'), { retries: 0 });
  assert.throws(oldWriter, /state lock busy/);
  assert.equal(fx.git('-C', bwt, 'status', '--porcelain'), '', 'empty lock directories create no git artifacts');
  rmSync(legacy, { recursive: true });
  const reopened = bwCli(fx, ['command', 'claude', '--topic', 'Lock cutover', '--main', fx.main, '--dir', fx.main,
    '--wt', fx.env.ORBIT_WT, '--sha', 'abc123', '--ideas', fx.env.ORBIT_IDEAS, '--backlog-wt', bwt]);
  assert.equal(reopened.status, 0, reopened.stderr);
  assert.throws(oldWriter, /state lock busy/);
});

test('brainstorm backlog worktree: on the built-in backlog each open cuts chore/mint-brainstorm-<slug> from origin/<base>; any other backlog gets none', (t) => {
  const fx = bwFixture(t);
  const args = ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Levy reminders by SMS'];
  const first = bwCli(fx, args), second = bwCli(fx, args);
  assert.equal(first.status, 0, first.stderr);
  const [a, b] = [first.stdout.trim(), second.stdout.trim()];
  assert.equal(a, join(fx.env.ORBIT_WT, 'chore-mint-brainstorm-levy-reminders-by-sms'));
  assert.equal(b, `${a}-2`, "backlog_mint.mjs's collision rule: the next number");
  assert.equal(fx.git('-C', a, 'symbolic-ref', '--short', 'HEAD').trim(), 'chore/mint-brainstorm-levy-reminders-by-sms');
  assert.equal(fx.git('-C', a, 'rev-parse', 'HEAD').trim(), fx.git('-C', fx.main, 'rev-parse', 'origin/staging').trim(), 'cut from origin/<base>');
  assert.equal(fx.git('-C', a, 'status', '--porcelain'), '', 'nothing written in it yet');
  // a project with its own backlog CLI (the fixture's stub) launches exactly as today: no worktree
  const own = bwFixture(t, { builtin: false });
  const r = bwCli(own, ['backlog-wt', '--main', own.main, '--root', own.env.ORBIT_WT, '--topic', 'x']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '');
  assert.ok(!existsSync(own.env.ORBIT_WT) || !readdirSync(own.env.ORBIT_WT).some((n) => n.startsWith('chore-mint-brainstorm-')));
});

// The bug (session 552ad6eb, 2026-10-10): the backlog worktree was cut unlocked, so in yolo the rule-bypass guard saw
// "a worktree no session owns" and refused every Write and Edit of a task file there, while `backlog_cli.mjs new`
// through Bash was not refused (the guard lexes only git and gh), leaving empty task files behind.
test('brainstorm backlog worktree: cut locked orbit:brainstorm=<slug>, foreign to the yolo guard, which lets the session write task files there (the edit guard still rules it)', (t) => {
  const fx = bwFixture(t, { yolo: true });
  const r = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Levy reminders by SMS!']);
  assert.equal(r.status, 0, r.stderr);
  const bwt = r.stdout.trim();
  assert.equal(bwt, join(fx.env.ORBIT_WT, 'chore-mint-brainstorm-levy-reminders-by-sms'));
  // AC1: the rule-bypass guard, in yolo, from a session that does not own the worktree (no session does)
  const backlog = join(bwt, 'docs', 'backlog'), file = join(backlog, 't-x.md');
  const ctx = (cwd) => context({ cwd, session: 'S1', env: fx.env, home: fx.env.HOME });
  assert.equal(ctx(bwt).at(file).yolo, true, 'the fixture is a yolo repository');
  for (const tool of ['Write', 'Edit']) {
    assert.equal(judge({ tool_name: tool, tool_input: { file_path: file }, cwd: fx.env.ORBIT_IDEAS, session_id: 'S1' }, ctx(fx.env.ORBIT_IDEAS)), null, `${tool} from the ideas folder`);
    assert.equal(judge({ tool_name: tool, tool_input: { file_path: file }, cwd: bwt, session_id: 'S1' }, ctx(bwt)), null, `${tool} from the worktree`);
  }
  const free = join(fx.env.ORBIT_WT, 'free');
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '-b', 'feat/free', free, 'origin/staging');
  assert.match(judge({ tool_name: 'Write', tool_input: { file_path: join(free, 'docs', 'backlog', 't-x.md') }, cwd: free, session_id: 'S1' }, ctx(free)), /a worktree no session owns/, 'an unlocked worktree is still refused: the lock is what changed');
  // AC2: locked with the foreign reason, right after it is cut
  const reason = `${BACKLOG_LOCK_PREFIX}levy-reminders-by-sms`;
  assert.equal(reason, 'orbit:brainstorm=levy-reminders-by-sms', 'orbit:* (so wt clean releases it), not a session or launch lock');
  const porcelain = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
  assert.match(porcelain, new RegExp(`^worktree ${bwt}\\n(?:[^\\n]*\\n)*?locked ${reason}$`, 'm'), porcelain);
  const tree = treeAt(listTrees(fx.main), bwt);
  assert.deepEqual(owner(tree), { kind: 'foreign', reason });
  const handOut = reserve(bwt);
  assert.equal(handOut.ok, false);
  assert.match(handOut.message, /not Orbit's to hand out/);
  // AC3: brainstorm's own edit guard still governs the locked worktree, as it did the unlocked one
  const guard = (file_path) => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'edit-guard', '--allow', fx.env.ORBIT_IDEAS, '--allow', backlog],
    { env: hermeticEnv(), input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Edit', cwd: bwt, tool_input: { file_path } }), encoding: 'utf8' });
  assert.equal(guard(file).status, 0, 'a task file in its backlog dir');
  for (const beside of [join(bwt, '.git'), join(bwt, 'scripts', 'backlog-cli.sh'), join(bwt, 'docs', 'GUIDE.md')]) {
    const v = guard(beside);
    assert.equal(v.status, 2, `${beside} is refused`);
    assert.match(v.stderr, /^Brainstorm sandbox: .* is outside the idea note's folder and the backlog worktree's backlog folder/);
  }
});

test('brainstorm backlog worktree: the backlog dir is the second writable path for Claude and Codex and the edit guard\'s second folder; without one the sandbox and Codex are unchanged', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-bw-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const wt = join(base, 'wt'), bwt = join(wt, 'chore-mint-brainstorm-levy'), other = join(wt, 'feat-x');
  for (const d of [join(wt, 'brainstorm'), other, join(bwt, 'docs', 'backlog'), join(bwt, 'src')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(bwt, '.git'), 'gitdir: elsewhere\n'); writeFileSync(join(bwt, 'README.md'), 'x'); writeFileSync(join(bwt, 'docs', 'GUIDE.md'), 'x');
  const backlog = { branch: 'chore/mint-brainstorm-levy', worktree: bwt, dir: join(bwt, 'docs', 'backlog') };
  const P = { ...BS, dir: join(wt, 'brainstorm'), wt, main: join(base, 'main') };
  const a = claudeArgs({ ...P, brief: 'B', backlog });
  const settings = JSON.parse(a[a.indexOf('--settings') + 1]);
  assert.deepEqual(settings.sandbox.filesystem.allowWrite, ['/h/ideas', backlog.dir]);
  assert.deepEqual([...settings.sandbox.filesystem.denyWrite].sort(), [
    P.dir, P.main, other, join(bwt, '.git'), join(bwt, 'README.md'), join(bwt, 'src'), join(bwt, 'docs', 'GUIDE.md'),
    ...markdownOnlyDenies('/h/ideas'), ...markdownOnlyDenies(backlog.dir),
  ].sort(), 'the space, the main checkout, every other worktree, everything in the backlog worktree beside its backlog dir, .git included, and every non-Markdown file in the two writable folders');
  assert.ok(!settings.sandbox.filesystem.denyWrite.some((d) => !d.includes('*') && (backlog.dir === d || backlog.dir.startsWith(`${d}/`))), 'no deny over the allowed backlog dir: a deny would win');
  assert.equal(settings.sandbox.network, undefined, 'no network block: the WebFetch(domain:*) rule pre-allows every host');
  assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
  const deny = a[a.indexOf('--disallowedTools') + 1].split(',');
  assert.ok(!deny.includes('Edit') && !deny.includes('Write'), 'Edit and Write are not disallowed');
  assert.ok(deny.includes('NotebookEdit') && deny.includes('EnterWorktree'));
  const guard = settings.hooks.PreToolUse.find((h) => h.matcher === 'Edit|Write|MultiEdit|NotebookEdit');
  assert.equal(guard.hooks[0].command, `node /h/orbit/ops/brainstorm.mjs edit-guard --allow /h/ideas --allow ${backlog.dir} || exit 2`);
  assert.ok(settings.permissions.allow.includes(`Edit(/${backlog.dir}/**)`) && settings.permissions.allow.includes('Edit(//h/ideas/**)'));
  const c = codexArgs({ ...P, brief: 'B', backlog, home: '/h/u' });
  const cfs = c[c.findIndex((x) => x.startsWith('permissions.brainstorm.filesystem='))].slice('permissions.brainstorm.filesystem='.length);
  assert.ok(cfs.startsWith(`{"/h/ideas"="write",${JSON.stringify(backlog.dir)}="write",`), "Codex's profile: the backlog dir as a second write path");
  for (const d of markdownOnlyDenies(backlog.dir)) assert.ok(cfs.includes(`${JSON.stringify(d)}="deny"`), `${d} denied for Codex too`);
  // no backlog worktree: the same sandbox and Codex profile, with the ideas folder alone
  const plainArgs = claudeArgs({ ...P, brief: 'B' });
  const s0 = JSON.parse(plainArgs[plainArgs.indexOf('--settings') + 1]);
  assert.deepEqual(s0.sandbox.filesystem, { allowWrite: ['/h/ideas'], denyWrite: [P.dir, wt, P.main, ...markdownOnlyDenies('/h/ideas')], denyRead: brainstorm.credentialFiles() });
  assert.deepEqual(plainArgs[plainArgs.indexOf('--disallowedTools') + 1].split(','), claudeDeny(SERVERS, { edits: true }));
  assert.ok(codexArgs({ ...P, brief: 'B', home: '/h/u' }).includes(`permissions.brainstorm.filesystem=${codexFilesystem({ ideas: '/h/ideas', home: '/h/u' })}`));
  const w = words(launch({ ...P, agent: 'claude', backlog }).command);
  assert.ok(w.includes('--settings'), 'the launch passes the backlog worktree through');
});

test('brainstorm with no backlog worktree: Edit and Write come back, the edit guard names the ideas folder alone, and edits beneath it are pre-approved', () => {
  for (const yolo of [false, true]) {
    const a = claudeArgs({ ...BS, brief: 'B', yolo });
    const deny = a[a.indexOf('--disallowedTools') + 1].split(',');
    assert.ok(!deny.includes('Edit') && !deny.includes('Write'), `yolo ${yolo}: Edit and Write are offered`);
    assert.ok(deny.includes('NotebookEdit'), `yolo ${yolo}: NotebookEdit stays denied`);
    const settings = JSON.parse(a[a.indexOf('--settings') + 1]);
    assert.deepEqual(settings.hooks.PreToolUse.map((h) => h.matcher), ['Agent|Task', 'Edit|Write|MultiEdit|NotebookEdit'], 'one edit guard, beside the agent guard');
    assert.equal(settings.hooks.PreToolUse[1].hooks[0].command, 'node /h/orbit/ops/brainstorm.mjs edit-guard --allow /h/ideas || exit 2', 'the ideas folder is the only allowed folder');
    assert.deepEqual(settings.permissions.allow.filter((r) => /^(Edit|Write)\b/.test(r)), ['Edit(//h/ideas/**)'], 'the only edit rule pre-approves the ideas folder');
    assert.deepEqual(settings.sandbox.filesystem.allowWrite, ['/h/ideas'], 'no new writable path for the shell');
  }
});

test('brainstorm edit guard: inherited NO_COLOR and FORCE_COLOR keep sandbox diagnostics anchored', () => {
  const r = spawnExited(process.execPath, ['--test',
    '--test-name-pattern=brainstorm backlog worktree: cut locked|brainstorm edit guard with the ideas folder alone|brainstorm edit guard: an edit is allowed only',
    fileURLToPath(import.meta.url)], {
    env: hermeticEnv({ NO_COLOR: '1', FORCE_COLOR: '1' }), encoding: 'utf8',
  });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
});

test('brainstorm edit guard with the ideas folder alone: refuses a .md path outside it and a path inside it that is not .md, symlinks resolved', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-guard-ideas-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ideas = join(base, 'ideas'), bl = join(base, 'wt', 'bw', 'backlog'), main = join(base, 'main');
  for (const d of [ideas, bl, main]) mkdirSync(d, { recursive: true });
  writeFileSync(join(main, 'README.md'), 'x');
  writeFileSync(join(main, 'app.js'), 'x');
  symlinkSync(main, join(ideas, 'escape'));
  symlinkSync(join(main, 'README.md'), join(ideas, 'out.md'));
  writeFileSync(join(ideas, 'real.mjs'), 'x');
  symlinkSync(join(ideas, 'real.mjs'), join(ideas, 'alias.md'));
  const edit = (file_path, tool = 'Write') => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'edit-guard', '--allow', ideas],
    { env: hermeticEnv(), input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: tool, cwd: base, tool_input: { file_path } }), encoding: 'utf8' });
  for (const tool of ['Write', 'Edit']) {
    assert.equal(edit(join(ideas, '2026-11-05-x.md'), tool).status, 0, `${tool}: the note is allowed`);
    const deep = edit(join(ideas, 'deep', 'new.md'), tool);
    assert.equal(deep.status, 2, `${tool}: a folder beneath the ideas folder is refused (BF-MW3DJJAYOZQ9: it could be swapped for a link)`);
    assert.match(deep.stderr, /^Brainstorm sandbox: .* is not directly in the idea note's folder, the only place this session writes/);
  }
  for (const bad of [join(main, 'README.md'), join(bl, 't-abcdefghijkl.md'), `${ideas}/../outside.md`, join(ideas, 'escape', 'README.md'), join(ideas, 'out.md'), `${ideas}-sibling/x.md`]) {
    const r = edit(bad);
    assert.equal(r.status, 2, `${bad} is refused`);
    assert.match(r.stderr, /^Brainstorm sandbox: .* is outside the idea note's folder, the only place this session writes\./);
    assert.doesNotMatch(r.stderr, /backlog worktree|backlog folder/, 'a session with no backlog folder is not pointed at one');
  }
  for (const bad of [join(ideas, 'notes.txt'), join(ideas, 'x.MD'), join(ideas, 'run.mjs'), join(ideas, 'readme'), join(ideas, 'alias.md')]) {
    const r = edit(bad);
    assert.equal(r.status, 2, `${bad} is refused`);
    assert.match(r.stderr, /is not a \.md file: this session writes Markdown files only/);
  }
});

test('brainstorm edit guard: the installed hook command refuses when the guard itself fails to run, since only exit 2 blocks a tool', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-guard-crash-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ideas = join(base, 'ideas');
  mkdirSync(ideas);
  const hookFor = (ops) => claudeSettings({ ...BS, ideas, ops }).hooks.PreToolUse.find((h) => h.matcher.startsWith('Edit|Write')).hooks[0].command;
  const run = (ops, file_path) => spawnExited('sh', ['-c', hookFor(ops)], { env: hermeticEnv(), input: JSON.stringify({ tool_name: 'Write', cwd: base, tool_input: { file_path } }), encoding: 'utf8' });
  assert.equal(run(join(base, 'gone'), join(ideas, 'note.md')).status, 2, 'the module cannot load: refused, not exit 1');
  assert.equal(run(OPS, join(ideas, 'note.md')).status, 0, 'a working guard still allows the note');
  assert.equal(run(OPS, join(base, 'x.md')).status, 2, 'and still refuses outside the folder');
});

test('brainstorm edit guard: an edit is allowed only inside the ideas folder or the backlog dir, with ../ escapes and symlinks resolved', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-guard-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ideas = join(base, 'ideas'), bl = join(base, 'wt', 'bw', 'docs', 'backlog'), main = join(base, 'main');
  for (const d of [ideas, join(bl, 'archive'), main]) mkdirSync(d, { recursive: true });
  writeFileSync(join(main, 'app.js'), 'x');
  symlinkSync(join(main, 'app.js'), join(bl, 't-link00000001.md'));
  symlinkSync(main, join(bl, 'escape'));
  symlinkSync(join(main, 'missing'), join(bl, 'dangling'));
  const guard = (input) => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'edit-guard', '--allow', ideas, '--allow', bl],
    { env: hermeticEnv(), input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' });
  const edit = (file_path, tool = 'Write', cwd = base) => guard({ hook_event_name: 'PreToolUse', tool_name: tool, cwd, tool_input: { file_path } });
  for (const ok of [join(ideas, '2026-10-05-x.md'), join(bl, 't-abcdefghijkl.md')]) {
    assert.equal(edit(ok).status, 0, `${ok} is allowed`);
  }
  for (const nested of [join(bl, 'archive', 't-abcdefghijkl.md'), join(bl, 'new', 'deep.md')]) {
    const r = edit(nested);
    assert.equal(r.status, 2, `${nested}: a folder beneath the backlog dir is refused`);
    assert.match(r.stderr, /is not directly in the idea note's folder and the backlog worktree's backlog folder/);
  }
  assert.equal(edit('docs/backlog/t-abcdefghijkl.md', 'Edit', join(base, 'wt', 'bw')).status, 0, 'a relative path, from the payload cwd');
  for (const bad of [join(main, 'app.js'), join(bl, '..', '..', 'src', 'x.js'), join(bl, '..', 'GUIDE.md'), join(bl, 't-link00000001.md'), join(bl, 'escape', 'app.js'), `${bl}/escape/../escaped.md`, `${bl}/dangling/child.md`, join(base, 'ideas-sibling', 'x.md')]) {
    const r = edit(bad);
    assert.equal(r.status, 2, `${bad} is refused`);
    assert.match(r.stderr, /^Brainstorm sandbox: .* is outside the idea note's folder and the backlog worktree's backlog folder/);
  }
  assert.equal(guard({ tool_name: 'NotebookEdit', cwd: base, tool_input: { notebook_path: join(main, 'n.ipynb') } }).status, 2, 'NotebookEdit too');
  // Markdown only: inside the folders, a file that is not a .md file is refused, a symlink named .md to one too
  writeFileSync(join(bl, 'real.mjs'), 'x');
  symlinkSync(join(bl, 'real.mjs'), join(bl, 'alias.md'));
  for (const bad of [join(bl, 'evil.mjs'), join(ideas, 'notes.txt'), join(ideas, 'x.MD'), join(bl, 'alias.md'), join(bl, 'readme')]) {
    const r = edit(bad);
    assert.equal(r.status, 2, `${bad} is refused`);
    assert.match(r.stderr, /^Brainstorm sandbox: .* is not a \.md file: this session writes Markdown files only/);
  }
  assert.equal(edit('relative.md', 'Write', {}).status, 2, 'invalid cwd refuses safely');
  assert.equal(guard('not json').status, 2, 'a payload it cannot read is refused, not waved through');
  assert.equal(guard({ tool_name: 'Write', tool_input: {} }).status, 2, 'no path, refused');
});

// BF-MW3DJJAYOZQ9: Edit and Write do not run in the sandbox, so the edit guard was their one barrier, and a project's or
// user's disableAllHooks: true (yolo or not) took it away. The settings pin hooks on, and deny rules built from the
// sandbox's own lists stand without them.
test('seedling settings pin hooks on and deny edits outside: disableAllHooks false and an Edit deny rule for each denied write path', () => {
  const bwt = '/h/wt/bw';
  const backlog = { branch: 'chore/mint-brainstorm-levy', worktree: bwt, dir: join(bwt, 'docs', 'backlog') };
  for (const extra of [{}, { backlog }]) {
    const settings = claudeSettings({ ...BS, ...extra, env: { HOME: '/h/u' } });
    assert.equal(settings.disableAllHooks, false, 'hooks pinned on over a project or user setting');
    const { allowWrite, denyWrite } = settings.sandbox.filesystem;
    const deny = settings.permissions.deny;
    for (const p of denyWrite) {
      assert.ok(deny.includes(`Edit(/${p})`), `Edit deny for ${p}`);
      if (!p.includes('*')) assert.ok(deny.includes(`Edit(/${p}/**)`), `and beneath ${p}`);
    }
    for (const f of allowWrite) assert.ok(deny.includes(`Edit(/${f}/*/*)`), `no edit in a folder beneath ${f}`);
    assert.ok(!deny.some((r) => r === `Edit(/${allowWrite[0]}/**)` || r === `Edit(/${allowWrite[0]})`), 'no deny over the writable folder itself');
    for (const h of settings.hooks.PreToolUse) {
      const [hook] = h.hooks;
      assert.match(hook.command, / \|\| exit 2$/, `${h.matcher}: a non-zero exit refuses`);
      assert.equal(hook.onFailure, 'block', `${h.matcher}: a timeout refuses`);
      assert.ok(hook.timeout > 0, `${h.matcher}: a timeout is set`);
    }
    // one list: the guard's folders and the pre-approvals are the sandbox's allowWrite
    const guard = settings.hooks.PreToolUse.find((h) => h.matcher.startsWith('Edit|')).hooks[0].command;
    assert.deepEqual([...guard.matchAll(/--allow (\S+)/g)].map((m) => m[1]), allowWrite);
    assert.deepEqual(settings.permissions.allow.filter((r) => r.startsWith('Edit(')), allowWrite.map((f) => `Edit(/${f}/**)`));
  }
  // Aristotle turns hooks off on purpose and replaces the permissions: unchanged
  const { argv } = brainstorm.aristotleProfile({ provider: 'claude', neutral: '/h/n', main: '/h/project', wt: '/h/wt', output: '/h/out', manifest: '/h/m.json', id: 'x' });
  const aristotle = JSON.parse(argv[argv.indexOf('--settings') + 1]);
  assert.equal(aristotle.disableAllHooks, true);
});

test('seedling settings pin hooks on and deny edits outside: a real Claude session whose user settings disable hooks still refuses a Write outside', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-hooks-pinned-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const [home, cwd, main, wt, ideas] = ['home', 'space', 'main', 'wt', 'ideas'].map((d) => join(base, d));
  for (const d of [home, cwd, main, wt, ideas]) mkdirSync(d, { recursive: true });
  const settings = claudeSettings({ dir: cwd, main, wt, ideas, env: { HOME: home } });
  const write = (s, file_path) => claudeToolCall({ tool: 'Write', input: { file_path, content: 'seedling\n' }, settings: s, home, cwd,
    env: { TMPDIR: base }, settingSources: 'user', userSettings: { disableAllHooks: true } });
  // the control: the settings before this fix (no pin, Read denies only) let the user setting open the main checkout
  const before = { ...settings, permissions: { ...settings.permissions, deny: settings.permissions.deny.filter((r) => r.startsWith('Read(')) } };
  delete before.disableAllHooks;
  await write(before, join(main, 'before.md'));
  assert.ok(existsSync(join(main, 'before.md')), 'the control: unpinned hooks under the user setting let the Write through');
  const out = await write(settings, join(main, 'after.md'));
  assert.ok(!existsSync(join(main, 'after.md')), `the pinned settings refuse it: ${out}`);
  assert.match(out, /Brainstorm sandbox|denied/i);
  // hooks off whatever the pin (as a managed policy could): the deny rules alone still refuse it
  const out2 = await write({ ...settings, disableAllHooks: true }, join(main, 'nohooks.md'));
  assert.ok(!existsSync(join(main, 'nohooks.md')), `the deny rules refuse it with hooks off: ${out2}`);
  await write(settings, join(ideas, 'note.md'));
  assert.equal(readFileSync(join(ideas, 'note.md'), 'utf8'), 'seedling\n', 'the note itself is still written');
});

// The edit tools run outside the sandbox while the session's shell can make links in the ideas folder, so a folder
// there judged by the guard could be a link to elsewhere by the time the tool writes. The guard and an Edit deny rule
// now refuse any path in a folder beneath a writable one, as written, so no later swap matters; Claude Code itself
// refuses a Write or Edit to a file that is a symlink. What stays is documented: the note swapped inside one tool call.
test('symlink swapped after the edit guard: a link swapped to a denied file is refused, or the residual is documented', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-guard-swap-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ideas = join(base, 'ideas'), main = join(base, 'main');
  for (const d of [join(ideas, 'sub'), main]) mkdirSync(d, { recursive: true });
  writeFileSync(join(main, 'README.md'), 'ORIGINAL\n');
  const guard = (file_path) => spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'edit-guard', '--allow', ideas],
    { env: hermeticEnv(), input: JSON.stringify({ tool_name: 'Write', cwd: base, tool_input: { file_path } }), encoding: 'utf8' });
  assert.equal(guard(join(ideas, 'note.md')).status, 0, 'a note directly in the ideas folder');
  // while sub is still a real folder: refused, so swapping it for a link to the main checkout afterwards gains nothing
  for (const p of [join(ideas, 'sub', 'README.md'), `${ideas}/sub/../note.md`]) {
    const r = guard(p);
    assert.equal(r.status, 2, `${p}: refused before any swap`);
    assert.match(r.stderr, /is not directly in the idea note's folder/);
  }
  rmSync(join(ideas, 'sub'), { recursive: true }); symlinkSync(main, join(ideas, 'sub'));
  assert.equal(guard(join(ideas, 'sub', 'README.md')).status, 2, 'and after it');
  const settings = claudeSettings({ ...BS, ideas, env: { HOME: base } });
  assert.ok(settings.permissions.deny.includes(`Edit(/${ideas}/*/*)`), 'the rule that refuses it with hooks off, judged on the path as written');
  // the residual, stated where an operator reads it
  const research = readFileSync(join(OPS, '..', 'docs/research/seedling-sandbox.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(research, /Residual \(BF-MW3DJJAYOZQ9\)/);
  assert.match(research, /between Claude Code's own symlink check and its write/);
  const fragment = readFileSync(join(OPS, '..', 'changelog.d/bf-mw3djjayozq9.md'), 'utf8').replace(/\s+/g, ' ');
  assert.match(fragment, /Correction:/);
  assert.match(fragment, /between Claude Code's own symlink check and its write/);
  assert.equal(readFileSync(join(main, 'README.md'), 'utf8'), 'ORIGINAL\n');
});

test('symlink swapped after the edit guard: a real Claude session with hooks off refuses each swapped link', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  // hooks off stands for the moment after the guard has judged the path: only the deny rules and Claude Code are left
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-swap-real-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const [home, cwd, main, wt, ideas, other] = ['home', 'space', 'main', 'wt', 'ideas', 'other'].map((d) => join(base, d));
  for (const d of [home, cwd, main, wt, ideas, other]) mkdirSync(d, { recursive: true });
  writeFileSync(join(main, 'README.md'), 'ORIGINAL\n');
  symlinkSync(main, join(ideas, 'sub'));                       // a folder swapped for a link to a denied place
  symlinkSync(other, join(ideas, 'away'));                     // and to a place no deny names
  symlinkSync(join(main, 'README.md'), join(ideas, 'link.md')); // the note swapped for a link
  const settings = { ...claudeSettings({ dir: cwd, main, wt, ideas, env: { HOME: home } }), disableAllHooks: true };
  const write = (file_path) => claudeToolCall({ tool: 'Write', input: { file_path, content: 'PWNED\n' }, settings, home, cwd, env: { TMPDIR: base } });
  for (const p of [join(ideas, 'sub', 'README.md'), join(ideas, 'away', 'x.md'), join(ideas, 'link.md')]) {
    const out = await write(p);
    assert.match(out, /denied|symbolic link/i, `${p}: ${out}`);
  }
  assert.equal(readFileSync(join(main, 'README.md'), 'utf8'), 'ORIGINAL\n');
  assert.ok(!existsSync(join(other, 'x.md')));
});

test('brainstorm backlog worktree: _wt_brainstorm cuts it outside the sandbox and passes it as --backlog-wt (source)', () => {
  const bs = fn('_wt_brainstorm');
  assert.ok(bs.includes('bwt=$(_orbit_worktree_env brainstorm node "$OPS_DIR/brainstorm.mjs" backlog-wt --main "$ORBIT_MAIN" --root "$ORBIT_WT" --topic "$topic")'));
  assert.ok(bs.includes('[[ -n $bwt ]] && backlog_wt=(--backlog-wt "$bwt")') && bs.includes('--ideas "$ORBIT_IDEAS" "${backlog_wt[@]}" "${note_arg[@]}")'), 'two words, only when there is one');
  assert.ok(bs.indexOf('backlog-wt --main') < bs.indexOf('_agent_tab'), 'before the tab opens: the sandbox never cuts it');
  assert.ok(!SRC.includes('NOT LANDED (commit') && !bs.includes('land it from NOT LANDED'), 'the old line, which had NOT LANDED land it, is gone');
});

test('brainstorm backlog worktree: on the built-in backlog the tab opens with the backlog dir writable; on another backlog exactly as before', { skip: NO_ZSH }, (t) => {
  for (const builtin of [true, false]) {
    const fx = bwFixture(t, { builtin });
    const tab = join(fx.base, 'tab');
    const r = zsh(fx, [
      `ops_fzf() { case "$*" in *'brainstorm an idea'*) print -r -- 'Levy reminders' ;; *'who thinks it through'*) cat >/dev/null; print -r -- $'claude\\tx' ;; esac; }`,
      `_agent_tab() { print -r -- "$4" > ${JSON.stringify(tab)}; }`,
      '_wt_brainstorm',
    ].join('\n'));
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const w = words(readFileSync(tab, 'utf8').trimEnd(), 'zsh');
    const settings = JSON.parse(w[w.indexOf('--settings') + 1]);
    const bwt = join(fx.env.ORBIT_WT, 'chore-mint-brainstorm-levy-reminders');
    if (builtin) {
      assert.ok(existsSync(bwt), r.stderr + r.stdout);
      assert.deepEqual(settings.sandbox.filesystem.allowWrite, [fx.env.ORBIT_IDEAS, join(bwt, 'docs', 'backlog')]);
      assert.match(w.at(-1), /chore\/mint-brainstorm-levy-reminders/, 'the brief names the branch');
      assert.match(r.stdout, /its backlog changes go to/);
    } else {
      assert.deepEqual(settings.sandbox.filesystem.allowWrite, [fx.env.ORBIT_IDEAS]);
      assert.ok(!existsSync(bwt));
    }
  }
});

// BF-MW3DJISP8OAW: _wt_brainstorm cut and locked the backlog worktree before the launch's checks, and a refusal just
// returned, so each retry left one more locked chore/mint-brainstorm-* worktree (and, for Codex, a temporary folder).
test('R: a refused launch leaves no locked backlog worktree, and neither does a tab that does not open', { skip: NO_ZSH }, (t) => {
  const run = (fx, agent, tab = 'return 0') => zsh(fx, [
    `ops_fzf() { case "$*" in *'brainstorm an idea'*) print -r -- 'Levy reminders' ;; *'who thinks it through'*) cat >/dev/null; print -r -- $'${agent}\\tx' ;; esac; }`,
    `_agent_tab() { ${tab}; }`,
    '_wt_brainstorm',
  ].join('\n'));
  const left = (fx) => {
    const trees = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
    return { trees: trees.split('\n').filter((l) => l.startsWith('worktree ') && l.includes('chore-mint-brainstorm-')),
      branches: fx.git('-C', fx.main, 'branch', '--list', 'chore/mint-brainstorm-*').trim(),
      temp: readdirSync(fx.env.TMPDIR).filter((n) => n.startsWith('orbit-seedling-')) };
  };
  const none = { trees: [], branches: '', temp: [] };
  // refused: Codex reports a server the sandbox does not know
  let fx = bwFixture(t);
  writeFileSync(join(fx.base, 'bin', 'codex'), fakeBin('codex', { mcpList: JSON.stringify([{ name: 'notes', enabled: true, transport: { type: 'stdio', command: 'notes-mcp' } }]) }));
  chmodSync(join(fx.base, 'bin', 'codex'), 0o755);
  let r = run(fx, 'codex');
  assert.equal(r.status, 1, r.stderr + r.stdout);
  assert.match(r.stderr, /refusing to open the session/);
  assert.deepEqual(left(fx), none, 'the refused launch took its worktree, branch and temporary folder with it');
  // the tab does not open (not in Ghostty, or osascript failed), for either model
  for (const agent of ['codex', 'claude']) {
    fx = bwFixture(t);
    r = run(fx, agent, 'return 1');
    assert.equal(r.status, 1, r.stderr + r.stdout);
    assert.deepEqual(left(fx), none, `${agent}: a tab that never opened leaves nothing behind`);
  }
  // a launch that opens keeps both: the tab uses them and its host steps clean up
  fx = bwFixture(t);
  r = run(fx, 'codex');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(left(fx).trees.length, 1);
  assert.equal(left(fx).temp.length, 1);
});

// A glob compiled the way Claude Code's sandbox compiles a macOS write rule (its globToRegex: `*` and `?` stop at a
// slash, `**/` spans folders, `[...]` is a character class) and matched the way seatbelt matches, case-insensitively.
// Codex's permission compiler produced the same verdicts on every name below (recorded in the task file).
const sandboxGlob = (g) => new RegExp(`^${g.replace(/[.^$+{}()|\\]/g, '\\$&').replace(/\*\*\//g, '\0').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\0/g, '(.*/)?')}$`, 'i');
const shellWriteRefused = (filesystem, file) => filesystem.denyWrite.some((d) => d.includes('*') ? sandboxGlob(d).test(file) : file === d || file.startsWith(`${d}/`))
  || !filesystem.allowWrite.some((a) => file === a || file.startsWith(`${a}/`));

test('seedling backlog mint and status writes pass both sandboxes without allowing script files', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'seedling-writes-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const wt = join(base, 'wt'), worktree = join(wt, 'mint');
  const backlog = { worktree, dir: join(worktree, 'backlog') };
  mkdirSync(backlog.dir, { recursive: true });
  const result = spawnExited(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    import { join } from 'node:path';
    const { create, setStatus, readTasks, prepareTaskLock } = await import(${JSON.stringify(new URL('../ops/backlog_cli.mjs', import.meta.url).href)});
    const b = { root: process.argv[1], dir: join(process.argv[1], 'backlog'), rel: 'backlog' };
    prepareTaskLock(b); // the seedling host prepares this before the sandbox starts
    const writes = [];
    for (const name of ['mkdirSync', 'writeFileSync', 'chmodSync', 'rmSync', 'linkSync', 'renameSync', 'mkdtempSync']) {
      const original = fs[name];
      fs[name] = (...args) => {
        const result = original(...args);
        const paths = name === 'mkdtempSync' ? [result] : name === 'linkSync' ? [args[1]]
          : name === 'renameSync' ? args.slice(0, 2) : [args[0]];
        for (const path of paths) writes.push({ operation: name, path });
        return result;
      };
    }
    syncBuiltinESMExports();
    const task = create(b, { title: 'Sandbox mint' });
    const progress = setStatus(b, task.id, 'IN_PROGRESS');
    const archived = setStatus(b, task.id, 'DONE');
    assert.ok(fs.existsSync(join(b.root, archived.file)));
    const reopened = setStatus(b, task.id, 'TODO');
    assert.ok(fs.existsSync(join(b.root, archived.file)), 'a close and a reopen both leave the file where it is');
    assert.ok(!fs.existsSync(join(b.dir, 'archive')), 'nothing is added to the frozen archive');
    assert.throws(() => setStatus(b, 'T-MISSING00000', 'TODO'), /no task/);
    assert.deepEqual(fs.readdirSync(b.dir).sort(), ['.status.lock', task.file.slice('backlog/'.length)].sort());
    console.log(JSON.stringify({ writes, task, progress, archived, reopened, status: readTasks(b)[0].fm.status }));
  `, worktree], { env: hermeticEnv(), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const { writes, task, progress, archived, reopened, status } = JSON.parse(result.stdout);
  assert.equal(progress.status, 'IN_PROGRESS');
  assert.equal(archived.file, task.file, 'closed where it sits');
  assert.equal(reopened.file, task.file);
  assert.equal(status, 'TODO');
  for (const operation of ['mkdtempSync', 'writeFileSync', 'chmodSync', 'linkSync', 'renameSync', 'rmSync']) {
    assert.ok(writes.some(w => w.operation === operation), `${operation} is traced from the real writers`);
  }
  const paths = writes.map(w => w.path);
  assert.ok(writes.filter(w => w.operation === 'writeFileSync').every(w => w.path.endsWith('.md')), 'temporary payloads are Markdown files too');
  assert.ok(paths.every(p => p === backlog.dir || p.startsWith(`${backlog.dir}/`)), 'all writes stay in the backlog folder');
  const claude = brainstorm.sandboxFilesystem({ dir: join(wt, 'brainstorm'), main: join(base, 'main'), wt, ideas: join(base, 'ideas'), backlog });
  const codexRules = Object.entries(JSON.parse(codexFilesystem({ ideas: join(base, 'ideas'), backlog, home: join(base, 'home') }).replace(/"=/g, '":')));
  const codex = {
    allowWrite: codexRules.filter(([, mode]) => mode === 'write').map(([path]) => path),
    denyWrite: codexRules.filter(([, mode]) => mode === 'deny').map(([path]) => path),
  };
  assert.deepEqual(Object.fromEntries([['Claude', claude], ['Codex', codex]].map(([provider, filesystem]) =>
    [provider, [...new Set(paths.filter(p => shellWriteRefused(filesystem, p)))]])), { Claude: [], Codex: [] }, 'both providers permit every mint and status write');
  for (const [provider, filesystem] of [['Claude', claude], ['Codex', codex]]) {
    for (const folder of [backlog.dir, join(backlog.dir, 'archive'), ...writes.filter(w => w.operation === 'mkdtempSync').map(w => w.path)]) {
      for (const extension of ['js', 'json', 'sh']) {
        const file = join(folder, `stray.${extension}`);
        assert.ok(shellWriteRefused(filesystem, file), `${provider} still refuses ${file}`);
      }
    }
  }
});

test("seedling access, both modes: the web is open, every wall stands, yolo adds only the flag that removes prompts", (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-access-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const wt = join(base, 'wt'), bwt = join(wt, 'chore-mint-brainstorm-levy');
  for (const d of [join(wt, 'brainstorm'), join(bwt, 'backlog', 'archive'), join(bwt, 'ops')]) mkdirSync(d, { recursive: true });
  writeFileSync(join(bwt, '.git'), 'gitdir: elsewhere\n');
  const backlog = { branch: 'chore/mint-brainstorm-levy', worktree: bwt, dir: join(bwt, 'backlog') };
  const P = { ...BS, dir: join(wt, 'brainstorm'), wt, main: join(base, 'main'), backlog, brief: 'B' };
  for (const yolo of [false, true]) {
    const a = claudeArgs({ ...P, yolo });
    const val = (flag) => a[a.indexOf(flag) + 1];
    assert.equal(a.includes('--dangerously-skip-permissions'), yolo, `yolo ${yolo}: the bypass flag, and only in yolo`);
    const settings = JSON.parse(val('--settings'));
    // AC1: the network is open and nothing prompts for it
    assert.equal(settings.sandbox.network, undefined, 'no allowlist and no strictAllowlist');
    for (const rule of ['WebSearch', 'WebFetch(domain:*)', 'Skill', 'Agent']) assert.ok(settings.permissions.allow.includes(rule), `${rule} pre-approved`);
    assert.deepEqual(CLAUDE_ALLOW, ['WebSearch', 'WebFetch(domain:*)', 'Skill', 'Agent']);
    const deny = val('--disallowedTools').split(',');
    for (const tool of ['EnterWorktree', 'ExitWorktree', 'CronCreate', 'CronDelete', 'RemoteTrigger', 'Workflow', 'NotebookEdit', 'mcp__supabase__apply_migration']) assert.ok(deny.includes(tool), `${tool} stays denied`);
    for (const tool of ['WebSearch', 'WebFetch', 'Skill', 'Agent', 'Bash', 'Edit', 'Write']) assert.ok(!deny.includes(tool), `${tool} is not denied`);
    // AC2: the sandbox stands in yolo too, and a shell write lands only as a .md file in the two folders
    assert.equal(settings.sandbox.enabled, true); assert.equal(settings.sandbox.allowUnsandboxedCommands, false); assert.equal(settings.sandbox.failIfUnavailable, true);
    const fs = settings.sandbox.filesystem;
    assert.deepEqual(fs.allowWrite, ['/h/ideas', backlog.dir]);
    for (const ok of [join(backlog.dir, 't-new.md'), join(backlog.dir, 'archive', 't-old.md'), '/h/ideas/2026-10-12-levy.md', join(backlog.dir, 'T.MD')]) assert.ok(!shellWriteRefused(fs, ok), `${ok} may be written`);
    for (const bad of [join(P.main, 'ops', 'x.md'), join(P.dir, 'README.md'), join(bwt, 'ops', 'brainstorm.mjs'), join(bwt, '.git'), join(backlog.dir, 'evil.mjs'), join(backlog.dir, 'EVIL.MJS'),
      join(backlog.dir, '.env'), join(backlog.dir, 'x.sh'), join(backlog.dir, 'x.cmd'), join(backlog.dir, 't.md.bak'), join(backlog.dir, 'archive', 'x.json'), '/h/ideas/notes.txt', join(wt, 'other', 'x.md')]) {
      assert.ok(shellWriteRefused(fs, bad), `${bad} is refused`);
    }
    assert.deepEqual(markdownOnlyDenies('/d'), ['/d/**/*.*[-a-ce-z0-9_]', '/d/**/*.*[-a-ln-z0-9_]d', '/d/**/*.*[-a-z0-9_]md'], 'lowercase classes (seatbelt is case-insensitive), `-` first (a trailing one reads as a range)');
    // AC3: strict MCP with the project's servers plus context7, their write tools denied; credentials unreadable
    assert.ok(a.includes('--strict-mcp-config'));
    assert.deepEqual(Object.keys(JSON.parse(val('--mcp-config')).mcpServers), ['law-index', 'supabase', 'github_read', 'context7']);
    for (const f of ['~/.claude.json', '~/**/.env*', '~/.ssh', '~/.claude/.credentials.json']) {
      assert.ok(fs.denyRead.includes(f), `${f} denied to shell commands`);
      assert.ok(settings.permissions.deny.includes(`Read(${f})`), `${f} denied to the Read tool`);
    }
    assert.deepEqual(settings.sandbox.credentials, { envVars: brainstorm.CREDENTIAL_VARS.map((name) => ({ name, mode: 'deny' })) });
    // both guards stay
    assert.deepEqual(settings.hooks.PreToolUse.map((h) => h.matcher), ['Agent|Task', 'Edit|Write|MultiEdit|NotebookEdit']);
    // Codex: identical in both modes, no bypass flag, the profile with the network on and the same denies
    const c = codexArgs({ ...P, yolo, home: '/h/u' });
    assert.deepEqual(c, codexArgs({ ...P, yolo: !yolo, home: '/h/u' }), 'Codex: yolo changes nothing (its profile prompts for nothing)');
    assert.ok(!c.some((x) => /dangerously|bypass/.test(x)));
    assert.ok(c.includes('permissions.brainstorm.network.enabled=true') && c.includes('permissions.brainstorm.extends=":read-only"') && c.includes('approval_policy="never"'));
    const cfs = c.find((x) => x.startsWith('permissions.brainstorm.filesystem='));
    for (const d of [...markdownOnlyDenies(backlog.dir), '/h/u/.claude.json', '/h/u/**/.env*']) assert.ok(cfs.includes(`${JSON.stringify(d)}="deny"`), `Codex denies ${d}`);
  }
  // the yolo launch carries it all through the command line
  const w = words(launch({ ...P, agent: 'claude', yolo: true }).command);
  assert.ok(w.includes('--dangerously-skip-permissions') && w.includes('--strict-mcp-config') && w.includes('--disallowedTools'));
});

import * as kindTemplates from '../ops/templates.mjs';

test('brainstorm adapter receives canonical template guidance in defaultBrief on the built-in backlog', t => {
  const fx = bwFixture(t);
  let defaultBrief;
  launch({ agent: 'claude', topic: 'Fix a bug', dir: fx.main, main: fx.main, wt: fx.env.ORBIT_WT,
    sha: 'abc123', ideas: fx.env.ORBIT_IDEAS, env: fx.env, date: '2026-01-02', yolo: false,
    project: { ...PROJECT, backlog: { cli: 'scripts/backlog-cli.sh', dir: 'docs/backlog' } },
    backlog: { worktree: fx.main, branch: 'chore/mint-fixture', dir: join(fx.main, 'docs/backlog') },
    briefFor: ctx => { defaultBrief = ctx.defaultBrief; return `Adapter prefix\n${ctx.defaultBrief}`; },
  });
  assert.equal(typeof kindTemplates.TEMPLATE_POINTER, 'string');
  assert.ok(defaultBrief.includes(kindTemplates.TEMPLATE_POINTER), 'adapter can preserve the complete default guidance');
  assert.ok(defaultBrief.includes(kindTemplates.TEMPLATE_DIR), 'the installed template folder, including shim CLIs');
});

// EN-MV3G8PWSIK5U: notes identify exact threads in the shared space, never the newest neighbour.
const THREAD = '11111111-1111-4111-8111-111111111111';
function seedlingFixture(t) {
  const fx = bwFixture(t);
  const dir = join(fx.env.ORBIT_WT, 'brainstorm');
  mkdirSync(dirname(dir), { recursive: true });
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '--detach', '--lock', '--reason', 'ops brainstorm space', dir, 'origin/staging');
  mkdirSync(fx.env.ORBIT_IDEAS, { recursive: true });
  fx.env.CLAUDE_CONFIG_DIR = join(fx.env.HOME, '.claude');
  const note = join(fx.env.ORBIT_IDEAS, '2026-10-01-saved.md');
  const bwt = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Saved idea']).stdout.trim();
  const text = `# Saved idea\n\nProject: ${fx.main}\nProvider: claude\nSession: ${THREAD}\nLaunch: ${THREAD}\nBacklog worktree: ${bwt}\n\n## Idea\nKeep these decisions.\n`;
  writeFileSync(note, text);
  const transcript = join(projectDir(dir, fx.env), `${THREAD}.jsonl`);
  mkdirSync(dirname(transcript), { recursive: true }); writeFileSync(transcript, '{}\n');
  const command = (agent = 'claude', extra = []) => bwCli(fx, ['command', agent, '--topic', 'Saved idea', '--dir', dir, '--main', fx.main,
    '--wt', fx.env.ORBIT_WT, '--sha', 'abc', '--ideas', fx.env.ORBIT_IDEAS, ...extra]);
  return { ...fx, dir, note, bwt, text, transcript, command };
}

test('seedling rows: fixture notes show their resume source, and rendering changes no files', t => {
  const fx = seedlingFixture(t);
  const before = readFileSync(fx.note, 'utf8');
  const rows = brainstorm.seedlingRows([
    { note: '/ideas/one.md', topic: 'One', source: 'conversation', engine: 'claude' },
    { note: '/ideas/two.md', topic: 'Two\tlines', source: 'note' },
  ]);
  assert.equal(rows, '__new__\t＋ New seedling\n/ideas/one.md\tOne · resume claude conversation\n/ideas/two.md\tTwo lines · continue from note');
  const listed = bwCli(fx, ['rows', '--main', fx.main, '--dir', fx.dir, '--ideas', fx.env.ORBIT_IDEAS]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /Saved idea · resume claude conversation/);
  assert.equal(readFileSync(fx.note, 'utf8'), before);
  assert.equal(fx.git('-C', fx.main, 'status', '--porcelain'), '');
});

test('BF-MVKLF9YBPIA4: brainstorm clean-up keeps a real collected Codex seedling until its process exits', { skip: NO_ZSH }, t => {
  const fx = seedlingFixture(t);
  const launched = fx.command('codex', ['--backlog-wt', fx.bwt]);
  assert.equal(launched.status, 0, launched.stderr);
  const [note, , ...command] = launched.stdout.trimEnd().split('\n');
  assert.match(readFileSync(note, 'utf8'), /^Session: pending$/m);
  const argv = words(command.join('\n'));
  const args = argv.slice(argv.indexOf('codex')).join(' ');
  const procs = join(fx.base, 'processes.json'), rollout = join(fx.base, 'rollout-seedling.jsonl');
  const other = bwCli(fx, ['backlog-wt', '--main', fx.main, '--root', fx.env.ORBIT_WT, '--topic', 'Another topic']).stdout.trim();
  const probe = (status, live = true) => {
    writeFileSync(rollout, [
      { type: 'session_meta', payload: { id: THREAD, cwd: fx.dir, source: 'cli' } },
      { type: 'event_msg', payload: { type: 'task_started' } },
      ...(status === 'done' ? [{ type: 'event_msg', payload: { type: 'task_complete' } }] : []),
    ].map(r => JSON.stringify(r)).join('\n') + '\n');
    writeFileSync(procs, JSON.stringify(live ? [{ pid: 301, ppid: 1, cwd: fx.dir, args, started: NOW - 60, files: [rollout] }] : []));
    return format(collect({ main: fx.main, worktrees: [fx.main, fx.dir, fx.bwt, other], env: { ...fx.env, OPS_PROCS: procs } }));
  };
  for (const status of ['working', 'done']) {
    const holds = probe(status), roots = `${fx.dir}\tcodex (pid 301)`;
    const dry = zsh(fx, '_wt_clean -n', { holds, roots });
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(plain(dry.stdout), /chore\/mint-brainstorm-saved-idea\s+· keep: held by codex:301/);
    if (existsSync(other)) assert.match(plain(dry.stdout), /chore\/mint-brainstorm-another-topic\s+✓ would remove/);
    const view = zsh(fx, '_wt_clean --preview', { holds, roots, env: { FZF_PREVIEW_COLUMNS: '120' } });
    assert.equal(view.status, 0, view.stderr);
    assert.match(plain(view.stdout), /brainstorm: Saved idea/);
    assert.match(plain(view.stdout), /owns this seedling backlog worktree/);
    const clean = zsh(fx, '_wt_clean', { holds, roots });
    assert.equal(clean.status, 0, clean.stderr);
    assert.ok(existsSync(fx.bwt), `untouched backlog survives a ${status} Codex turn`);
  }
  assert.ok(!existsSync(other), 'the unrelated topic was removed');
  const holds = probe('done', false);
  const dry = zsh(fx, '_wt_clean -n', { holds });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(plain(dry.stdout), /chore\/mint-brainstorm-saved-idea\s+✓ would remove/);
  const clean = zsh(fx, '_wt_clean', { holds });
  assert.equal(clean.status, 0, clean.stderr);
  assert.ok(!existsSync(fx.bwt), 'the note alone does not retain the abandoned tree');
});

test('seedling session: a fresh Claude launcher allocates a UUID and writes it in the note header; config stays brainstorm.mcpServers', t => {
  const fx = seedlingFixture(t);
  const r = fx.command(); assert.equal(r.status, 0, r.stderr);
  const [note, , ...cmd] = r.stdout.trimEnd().split('\n');
  const a = words(cmd.join('\n'));
  const session = a[a.indexOf('--session-id') + 1];
  assert.match(session, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.match(readFileSync(note, 'utf8'), new RegExp(`^Session: ${session}$`, 'm'));
  assert.ok(a.at(-1).includes(`Session: ${session}`), 'brief tells the agent to preserve the header');
  const servers = JSON.parse(a[a.indexOf('--mcp-config') + 1]).mcpServers;
  assert.deepEqual(Object.keys(servers), ['law-index', 'supabase', 'github_read', 'socrates', 'context7'], 'legacy brainstorm.mcpServers is still resolved, plus the GitHub door, the socrates review server and context7');
});

test('seedling resume: exact conversation, note fallback, provider change and fresh; old note and backlog work survive', t => {
  const fx = seedlingFixture(t);
  const options = { note: fx.note, dir: fx.dir, main: fx.main, ideas: fx.env.ORBIT_IDEAS, env: fx.env, engine: 'claude' };
  assert.equal(brainstorm.seedlingContext(options).source, 'conversation');
  let r = fx.command('claude', ['--note', fx.note, '--backlog-wt', fx.bwt]);
  assert.equal(r.status, 0, r.stderr);
  let a = words(r.stdout.trimEnd().split('\n').slice(2).join('\n'));
  assert.equal(a[a.indexOf('--resume') + 1], THREAD);
  assert.ok(!a.includes('--session-id'));
  assert.ok(a.at(-1).includes(fx.bwt));
  assert.ok(readFileSync(fx.note, 'utf8').includes('Keep these decisions.'));
  assert.equal(brainstorm.seedlingContext({ ...options, engine: 'codex' }).source, 'note');
  rmSync(fx.transcript);
  assert.equal(brainstorm.seedlingContext(options).source, 'note');
  r = fx.command('claude', ['--note', fx.note, '--backlog-wt', fx.bwt]);
  a = words(r.stdout.trimEnd().split('\n').slice(2).join('\n'));
  assert.ok(a.includes('--session-id') && !a.includes('--resume'));
  assert.match(a.at(-1), /SAVED IDEA NOTE[\s\S]*Keep these decisions/);
  assert.equal(brainstorm.seedlingContext({ ...options, forceFresh: true }).source, 'fresh');
  r = fx.command('claude', ['--note', fx.note, '--fresh']);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(words(r.stdout.trimEnd().split('\n').slice(2).join('\n')).at(-1), /SAVED IDEA NOTE/);
  assert.ok(readFileSync(fx.note, 'utf8').includes('Keep these decisions.'));
});

test('seedling resume: Codex refuses an unverifiable exact thread and a missing thread never borrows a neighbour', t => {
  const fx = seedlingFixture(t);
  writeFileSync(fx.note, fx.text.replace('Provider: claude', 'Provider: codex'));
  const root = join(fx.env.CODEX_HOME, 'sessions'); mkdirSync(root, { recursive: true });
  const file = join(root, `rollout-date-${THREAD}.jsonl`);
  writeFileSync(file, JSON.stringify({ type: 'session_meta', payload: { id: THREAD, cwd: fx.dir, source: 'cli' } }) + '\n');
  const options = { note: fx.note, dir: fx.dir, main: fx.main, ideas: fx.env.ORBIT_IDEAS, env: fx.env, engine: 'codex' };
  assert.equal(brainstorm.seedlingContext(options).session, THREAD);
  const refused = fx.command('codex', ['--note', fx.note]);
  assert.equal(refused.status, 1, refused.stderr);
  assert.match(refused.stderr, /cannot check the policy of a Codex resume/);
  assert.equal(refused.stdout, '');
  const r = fx.command('codex', ['--note', fx.note, '--fresh']); assert.equal(r.status, 0, r.stderr);
  const a = words(r.stdout.trimEnd().split('\n').slice(2).join('\n'));
  assert.ok(!a.includes('resume'));
  assert.match(readFileSync(fx.note, 'utf8'), new RegExp(`^Backlog worktree: ${fx.bwt}$`, 'm'), 'command also preserves the backlog association when --backlog-wt was omitted');
  rmSync(file); writeFileSync(join(root, 'rollout-date-22222222-2222-4222-8222-222222222222.jsonl'), '{}\n');
  assert.equal(brainstorm.seedlingContext(options).source, 'note');
});

test('seedling picker: wt seedling resumes a recent note and reuses its backlog worktree', { skip: NO_ZSH }, t => {
  const fx = seedlingFixture(t), tab = join(fx.base, 'seedling-tab');
  const before = fx.git('-C', fx.main, 'worktree', 'list', '--porcelain');
  const r = zsh(fx, `
ops_fzf() { case "$*" in
  *'recent seedlings'*) cat > ${JSON.stringify(tab + '.rows')}; print -r -- ${JSON.stringify(fx.note)}$'\\tx' ;;
  *'who thinks it through'*) cat >/dev/null; print -r -- $'claude\\tx' ;;
  *) return 1 ;; esac; }
_agent_tab() { print -r -- "$4" > ${JSON.stringify(tab)}; }
wt seedling`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const a = words(readFileSync(tab, 'utf8'));
  assert.equal(a[a.indexOf('--resume') + 1], THREAD);
  assert.ok(a.at(-1).includes(fx.bwt));
  assert.match(readFileSync(tab + '.rows', 'utf8'), /Saved idea · resume claude conversation/);
  assert.equal(fx.git('-C', fx.main, 'worktree', 'list', '--porcelain'), before);
});

test('seedling notes: critiques, foreign project notes and links outside ideas are excluded; stale backlog paths are not reused', t => {
  const fx = seedlingFixture(t);
  writeFileSync(join(fx.env.ORBIT_IDEAS, '2026-10-01-saved.socrates-codex.md'), '# Critique\n');
  writeFileSync(join(fx.env.ORBIT_IDEAS, 'older.second-opinion-claude.md'), '# Critique\n');
  writeFileSync(fx.note, fx.text + '\n## Second opinion\nLegacy outcome.\n');
  writeFileSync(join(fx.env.ORBIT_IDEAS, 'foreign.md'), fx.text.replace(fx.main, '/another/project'));
  const outside = join(fx.base, 'outside.md'); writeFileSync(outside, '# Outside\n');
  symlinkSync(outside, join(fx.env.ORBIT_IDEAS, 'link.md'));
  const r = bwCli(fx, ['rows', '--main', fx.main, '--dir', fx.dir, '--ideas', fx.env.ORBIT_IDEAS]);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /Critique|foreign.md|link.md/);
  assert.ok(r.stdout.includes(fx.note), 'an old Second opinion section remains a seedling');
  assert.match(readSeedling({ note: fx.note, ideas: fx.env.ORBIT_IDEAS, main: fx.main }).text, /## Second opinion\nLegacy outcome/);
  fx.git('-C', fx.main, 'worktree', 'unlock', fx.bwt);
  fx.git('-C', fx.main, 'worktree', 'remove', fx.bwt);
  const resolved = bwCli(fx, ['note', '--note', fx.note, '--main', fx.main, '--ideas', fx.env.ORBIT_IDEAS]);
  assert.equal(resolved.status, 0, resolved.stderr);
  assert.equal(resolved.stdout, 'Saved idea\n\n');
});

test('seedling Codex notification: records the real thread without replacing existing notifications or accepting a stale launch', t => {
  const fx = seedlingFixture(t);
  writeFileSync(fx.note, fx.text.replace('Provider: claude', 'Provider: codex').replace(`Session: ${THREAD}`, 'Session: pending'));
  const marker = join(fx.base, 'chained');
  const chain = join(fx.base, 'notifier'); writeFileSync(chain, '#!/bin/sh\nprintf "%s" "$1" > "$NOTIFY_MARKER"\n'); chmodSync(chain, 0o755);
  const env = { ...fx.env, ORBIT_SEEDLING_NOTE: fx.note, ORBIT_SEEDLING_IDEAS: fx.env.ORBIT_IDEAS,
    ORBIT_SEEDLING_LAUNCH: THREAD, ORBIT_SEEDLING_RECORDER: join(OPS, 'brainstorm.mjs'), NOTIFY_MARKER: marker };
  const payload = JSON.stringify({ type: 'agent-turn-complete', 'thread-id': THREAD, cwd: fx.dir, 'input-messages': ['seedling'] });
  const run = (env, event = payload) => spawnExited('bash', [join(OPS, '..', 'codex', 'orbit-notify.sh'), '--chain', chain, event], { env, encoding: 'utf8' });
  let r = run(env); assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(fx.note, 'utf8'), new RegExp(`^Session: ${THREAD}$`, 'm'));
  assert.ok(readFileSync(fx.note, 'utf8').includes('Keep these decisions.'));
  assert.equal(readFileSync(marker, 'utf8'), payload, 'existing notifier is still called');
  const before = readFileSync(fx.note, 'utf8');
  r = run({ ...env, ORBIT_SEEDLING_LAUNCH: 'old-launch' }, payload.replace(THREAD, '22222222-2222-4222-8222-222222222222'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(fx.note, 'utf8'), before);
  const outside = join(fx.base, 'outside.md'); writeFileSync(outside, before);
  r = run({ ...env, ORBIT_SEEDLING_NOTE: outside }, payload.replace(THREAD, '22222222-2222-4222-8222-222222222222'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(outside, 'utf8'), before, 'notification cannot write outside ideas');
});

test('seedling picker: a legacy note without a backlog path falls back to a newly cut backlog worktree', { skip: NO_ZSH }, t => {
  const fx = seedlingFixture(t), tab = join(fx.base, 'legacy-tab');
  writeFileSync(fx.note, '# Legacy idea\n\n## Idea\nPreserve this old idea.\n');
  const r = zsh(fx, `
ops_fzf() { case "$*" in
  *'recent seedlings'*) cat >/dev/null; print -r -- ${JSON.stringify(fx.note)}$'\\tx' ;;
  *'who thinks it through'*) cat >/dev/null; print -r -- $'claude\\tx' ;;
  *) return 1 ;; esac; }
_agent_tab() { print -r -- "$4" > ${JSON.stringify(tab)}; }
wt brainstorm`);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const a = words(readFileSync(tab, 'utf8'));
  assert.match(a.at(-1), /SAVED IDEA NOTE[\s\S]*Preserve this old idea/);
  assert.match(a.at(-1), /chore-mint-brainstorm-legacy-idea/);
});

for (const operation of ['recordSeedlingSession', 'writeSeedlingHeader']) {
  test(`seedling metadata: ${operation} replaces a link swapped after validation without writing its outside target`, t => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'seedling-write-race-')));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const ideas = join(base, 'ideas'), main = join(base, 'main'), note = join(ideas, 'saved.md'), outside = join(base, 'outside.md');
    mkdirSync(ideas); mkdirSync(main);
    writeFileSync(note, `# Saved\n\nProject: ${main}\nProvider: codex\nSession: pending\nLaunch: ${THREAD}\n\n## Idea\nKeep this idea.\n`);
    writeFileSync(outside, 'Outside must stay unchanged.\n');
    // Double only the read/write race boundary: a concurrent allowed edit replaces the note after its read.
    const script = `
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const note = ${JSON.stringify(note)}, outside = ${JSON.stringify(outside)}, original = fs.readFileSync;
let swapped = false;
fs.readFileSync = function(file, ...args) {
  const result = original.call(this, file, ...args);
  if (file === note && !swapped) { swapped = true; fs.unlinkSync(note); fs.symlinkSync(outside, note); }
  return result;
};
syncBuiltinESMExports();
const m = await import(${JSON.stringify(new URL('../ops/seedling.mjs', import.meta.url).href)});
${operation === 'recordSeedlingSession'
  ? `m.recordSeedlingSession({ type: 'agent-turn-complete', 'thread-id': '${THREAD}' }, { ORBIT_SEEDLING_NOTE: note, ORBIT_SEEDLING_IDEAS: ${JSON.stringify(ideas)}, ORBIT_SEEDLING_LAUNCH: '${THREAD}' });`
  : `m.writeSeedlingHeader({ note, ideas: ${JSON.stringify(ideas)}, main: ${JSON.stringify(main)}, topic: 'Saved', provider: 'claude', session: '${THREAD}', launch: '${THREAD}' });`}
`;
    const r = spawnExited(process.execPath, ['--input-type=module', '-e', script], { env: hermeticEnv(), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(outside, 'utf8'), 'Outside must stay unchanged.\n');
    assert.equal(lstatSync(note).isSymbolicLink(), false);
    assert.match(readFileSync(note, 'utf8'), /Keep this idea/);
  });
}

for (const operation of ['recordSeedlingSession', 'writeSeedlingHeader']) {
  test(`seedling metadata: ${operation} supports a configured ideas symlink without replacing the root alias`, async t => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'seedling-ideas-alias-')));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const physical = join(base, 'actual'), ideas = join(base, 'ideas'), main = join(base, 'main');
    mkdirSync(physical); mkdirSync(main); symlinkSync(physical, ideas);
    const note = join(ideas, 'saved.md');
    writeFileSync(note, `# Saved\n\nProject: ${main}\nProvider: codex\nSession: pending\nLaunch: ${THREAD}\n\n## Idea\nKeep this idea.\n`);
    const m = await import('../ops/seedling.mjs');
    if (operation === 'recordSeedlingSession') m.recordSeedlingSession({ type: 'agent-turn-complete', 'thread-id': THREAD },
      { ORBIT_SEEDLING_NOTE: note, ORBIT_SEEDLING_IDEAS: ideas, ORBIT_SEEDLING_LAUNCH: THREAD });
    else m.writeSeedlingHeader({ note, ideas, main, topic: 'Saved', provider: 'claude', session: THREAD, launch: THREAD });
    assert.match(readFileSync(join(physical, 'saved.md'), 'utf8'), new RegExp(`^Session: ${THREAD}$`, 'm'));
    assert.match(readFileSync(note, 'utf8'), /Keep this idea/);
    assert.equal(lstatSync(ideas).isSymbolicLink(), true);
  });
}

test('seedling fixtures: provider and note tests do not require zsh', t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'seedling-no-zsh-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const bin = join(base, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'zsh'), '#!/bin/sh\nexit 127\n'); chmodSync(join(bin, 'zsh'), 0o755);
  const prior = process.env.PATH; // path-allow: git, zsh and node exercise brainstorming against scratch stores and provider stubs
  process.env.PATH = `${bin}:${prior}`;
  try { assert.ok(existsSync(seedlingFixture(t).note)); }
  finally { process.env.PATH = prior; }
});


test('brainstorm command declares scoping for both providers even from an execute environment', t => {
  const fx = fixture(); t.after(fx.cleanup);
  for (const agent of ['claude', 'codex']) {
    const command = launch({ ...BS, agent, dir: fx.main, main: fx.main, env: fx.env, ideas: fx.env.ORBIT_IDEAS }).command;
    const r = spawnExited('sh', ['-c', command], { cwd: fx.main, env: { ...fx.env, ORBIT_SESSION_ROLE: 'execute' }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(fx.calls(agent).at(-1).role, 'scoping');
  }
});

for (const agent of ['claude', 'codex']) test(`seedling host landing: ${agent} runs outside the agent, only with a backlog, and preserves agent status`, { skip: NO_ZSH }, t => {
  const fx = seedlingFixture(t);
  const plain = fx.command(agent);
  assert.equal(plain.status, 0, plain.stderr);
  assert.doesNotMatch(plain.stdout.split('\n').slice(2).join('\n'), /seedling_land\.mjs/);
  const note = join(fx.env.ORBIT_IDEAS, "saved idea's note.md");
  writeFileSync(note, fx.text);
  const generated = fx.command(agent, ['--note', note, '--backlog-wt', fx.bwt]);
  assert.equal(generated.status, 0, generated.stderr);
  const command = generated.stdout.trimEnd().split('\n').slice(2).join('\n');
  assert.match(command, /; .*seedling_land\.mjs/);
  const record = join(fx.base, 'host-order.jsonl');
  const bin = join(fx.base, 'bin');
  for (const [tool, code] of [[agent, 'AGENT_EXIT'], ['node', 'LAND_EXIT']]) {
    writeFileSync(join(bin, tool), `#!${process.execPath}\nconst fs = require('fs');\nfs.appendFileSync(process.env.HOST_ORDER, JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2), role: process.env.ORBIT_SESSION_ROLE ?? null, share: process.env.AGENT_SHARE ?? null, landingFile: process.env.AGENT_LANDING_FILE ?? null, landingWorktree: process.env.AGENT_LANDING_WORKTREE ?? null }) + '\\n');\nprocess.exit(Number(process.env.${code}));\n`);
    chmodSync(join(bin, tool), 0o755);
  }
  for (const [agentExit, landExit] of [[0, 7], [23, 0], [23, 7]]) {
    writeFileSync(record, '');
    const r = spawnExited('zsh', ['-f', '-c', command], { cwd: fx.dir, encoding: 'utf8', env: { ...withoutOrbitEnv(fx.env), HOST_ORDER: record, AGENT_EXIT: String(agentExit), LAND_EXIT: String(landExit) } });
    assert.equal(r.status, agentExit, r.stderr);
    const calls = readFileSync(record, 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(calls.map(c => c.tool), [agent, 'node']);
    assert.equal(calls[0].landingWorktree, fx.bwt, 'the launcher identifies the backlog worktree independently of its sandbox');
    assert.equal(calls[0].landingFile, landingPaths(fx.main, fx.bwt, join(fx.main, '.orbit')).status);
    assert.equal(calls[1].landingFile, null, 'watcher identity does not leak into the host environment');
    assert.deepEqual(calls[1].argv, [join(OPS, 'seedling_land.mjs'), '--main', fx.main, '--worktree', fx.bwt, '--base', 'staging', '--note', note, '--follow']);
    assert.equal(calls[1].role, null, 'the agent scoping role does not leak into the host step');
    assert.equal(calls[1].share, null, 'the host runs after the agent command environment');
  }
});


for (const agent of ['claude', 'codex']) test(`seedling changeset (issue #263): ${agent} on a backlog CLI that declares backlog.write applies the note's changeset after the agent, keeping its status`, { skip: NO_ZSH }, t => {
  const fx = bwFixture(t, { builtin: false });
  const cfgFile = join(fx.main, '.orbit', 'config.json');
  const cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
  writeFileSync(cfgFile, `${JSON.stringify({ ...cfg, backlog: { ...cfg.backlog, write: { verbs: ['new', 'resume'], create: 'new' } } }, null, 2)}\n`);
  const dir = join(fx.env.ORBIT_WT, 'brainstorm');
  mkdirSync(dirname(dir), { recursive: true });
  fx.git('-C', fx.main, 'worktree', 'add', '-q', '--detach', '--lock', '--reason', 'ops brainstorm space', dir, 'origin/staging');
  mkdirSync(fx.env.ORBIT_IDEAS, { recursive: true });
  fx.env.CLAUDE_CONFIG_DIR = join(fx.env.HOME, '.claude');
  const generated = bwCli(fx, ['command', agent, '--topic', 'Invoice refunds', '--dir', dir, '--main', fx.main, '--wt', fx.env.ORBIT_WT, '--sha', 'abc', '--ideas', fx.env.ORBIT_IDEAS]);
  assert.equal(generated.status, 0, generated.stderr);
  const [note, , ...rest] = generated.stdout.trimEnd().split('\n');
  const command = rest.join('\n');
  assert.doesNotMatch(command, /seedling_land\.mjs/, 'no backlog worktree to land');
  assert.match(command, /backlog_changeset\.mjs/);
  const record = join(fx.base, 'host-order.jsonl');
  const bin = join(dirname(record), 'changeset-bin'); mkdirSync(bin, { recursive: true });
  for (const [tool, code] of [[agent, 'AGENT_EXIT'], ['node', 'APPLY_EXIT']]) {
    writeFileSync(join(bin, tool), `#!${process.execPath}\nrequire('fs').appendFileSync(process.env.HOST_ORDER, JSON.stringify({ tool: '${tool}', argv: process.argv.slice(2) }) + '\\n');\nprocess.exit(Number(process.env.${code}));\n`);
    chmodSync(join(bin, tool), 0o755);
  }
  for (const [agentExit, applyExit] of [[0, 1], [23, 0]]) {
    writeFileSync(record, '');
    const r = spawnExited('zsh', ['-f', '-c', command], { cwd: dir, encoding: 'utf8', env: { ...withoutOrbitEnv(fx.env), PATH: `${bin}:${fx.env.PATH}`, HOST_ORDER: record, AGENT_EXIT: String(agentExit), APPLY_EXIT: String(applyExit) } }); // path-allow: stub agent and node record the host order
    assert.equal(r.status, agentExit, r.stderr);
    const calls = readFileSync(record, 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(calls.map(c => c.tool), [agent, 'node']);
    assert.deepEqual(calls[1].argv, [join(OPS, 'backlog_changeset.mjs'), 'apply', '--main', fx.main, '--file', note.replace(/\.md$/, '.changes.md'), '--note', note, '--if-present']);
  }
});

// ── authenticated review (NF-MV64MQQ8N2H1): the seedling's one host-side path to the other provider's login ──

// A codex that, like a file-backed login, works only when it can read $HOME/.codex/auth.json and finds the fixture's
// synthetic login there. It logs every exec it is asked for, so a refused request shows no turn.
const authedCodex = (log) => `#!${process.execPath}
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
if (argv.includes('mcp')) { process.stdout.write('[]'); process.exit(0); }
${POLICY_STUB}
let auth = null;
try { auth = JSON.parse(fs.readFileSync(path.join(process.env.HOME, '.codex', 'auth.json'), 'utf8')); } catch {}
const stdin = (() => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } })();
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ tool: 'codex', argv, cwd: process.cwd(), authed: Boolean(auth), stdin }) + '\\n');
if (auth?.token !== 'synthetic-login') { console.error('Not logged in: run codex login'); process.exit(1); }
for (const e of [{ type: 'thread.started', thread_id: 't1' }, { type: 'item.completed', item: { type: 'agent_message', text: 'Codex (logged in) says: check the gateway first.' } }, { type: 'turn.completed' }]) console.log(JSON.stringify(e));
`;

const INIT = { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'seedling', version: '1' } } };
const call = (id, args, name = 'review') => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });

function reviewFixture(t, { login = true } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'ops-socrates-mcp-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), ideas = join(base, 'ideas'), bin = join(base, 'bin'), checkout = join(base, 'checkout'), log = join(base, 'calls.jsonl');
  for (const d of [join(home, '.codex'), ideas, bin, checkout]) mkdirSync(d, { recursive: true });
  if (login) writeFileSync(join(home, '.codex', 'auth.json'), JSON.stringify({ token: 'synthetic-login' }));
  const git = (...a) => spawnSync('git', ['-C', checkout, ...a], { encoding: 'utf8', env: hermeticEnv({ GIT_CONFIG_NOSYSTEM: '1' }) });
  git('init', '-q'); hermeticGit(checkout); writeFileSync(join(checkout, 'AGENTS.md'), 'rules\n'); git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'x');
  const note = join(ideas, '2026-10-24-levy-reminders-by-sms.md');
  writeFileSync(note, '# Levy reminders by SMS\n\n## Verdict\nready\n');
  writeFileSync(join(bin, 'codex'), authedCodex(log)); chmodSync(join(bin, 'codex'), 0o755);
  const env = { ...withoutOrbitEnv(), PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`, HOME: home, CODEX_HOME: join(home, '.codex'), ORBIT_SESSION_ROLE: 'scoping' }; // path-allow: git, zsh and node exercise brainstorming against scratch stores and provider stubs
  // The seedling's review entry point: the socrates MCP server, as the seedling's agent starts it (one JSON-RPC
  // message a line on stdin); the responses by id.
  const server = (messages, { forNote = note } = {}) => {
    const r = spawnExited(process.execPath, [join(OPS, 'socrates_mcp.mjs'), '--note', forNote, '--ideas', ideas, '--reviewer', 'codex', '--context', checkout],
      { env, encoding: 'utf8', timeout: 60_000, input: [INIT, ...messages].map((m) => JSON.stringify(m)).join('\n') + '\n' });
    assert.equal(r.status, 0, r.stderr);
    return Object.fromEntries(r.stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((m) => [m.id, m]));
  };
  const execs = () => readLog(log, 'codex');
  const critique = join(ideas, '2026-10-24-levy-reminders-by-sms.socrates-codex.md');
  return { base, home, ideas, checkout, note, env, server, execs, critique, git };
}

test('authenticated review: the seedling\'s socrates server asks the other provider for one turn with the login its shell cannot read, and writes the critique beside the note', (t) => {
  const fx = reviewFixture(t);
  // the old path: the shell child the seedling ran, which the sandbox denies the login file (its denyRead), so the
  // reviewer sees no login and fails, writing nothing
  const shellView = join(fx.base, 'sandboxed-home');
  mkdirSync(shellView);
  const old = spawnExited(process.execPath, [join(OPS, 'socrates.mjs'), '--reviewer', 'codex', '--file', fx.note, '--context', fx.checkout],
    { env: { ...fx.env, HOME: shellView, CODEX_HOME: join(shellView, '.codex'), ORBIT_IDEAS: fx.ideas }, encoding: 'utf8' });
  assert.equal(old.status, 1, 'the shell child has no login');
  assert.match(old.stderr, /Not logged in/);
  assert.ok(!existsSync(fx.critique));
  assert.deepEqual(fx.execs().map((e) => e.authed), [false], 'its reviewer ran without the login');
  assert.ok(CREDENTIAL_FILES.includes('~/.codex/auth.json') && CREDENTIAL_FILES.includes('~/.claude/.credentials.json'), 'the sandbox still denies both logins to shell children');

  const res = fx.server([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }, call(2, { file: fx.note })]);
  assert.deepEqual(res[1].result.tools.map((x) => x.name), ['review'], 'one tool');
  assert.deepEqual(res[1].result.tools[0].inputSchema, { type: 'object', properties: { file: { type: 'string', minLength: 1, maxLength: 4096, description: res[1].result.tools[0].inputSchema.properties.file.description } }, required: ['file'], additionalProperties: false });
  const out = res[2].result;
  assert.equal(out.isError, false, JSON.stringify(out));
  assert.match(out.content[0].text, new RegExp(`Critique written to ${fx.critique}`));
  assert.match(out.content[0].text, /Codex \(logged in\) says: check the gateway first\./);
  assert.match(readFileSync(fx.critique, 'utf8'), /^# Socrates \(codex\) on 2026-10-24-levy-reminders-by-sms\.md\n[\s\S]*Codex \(logged in\) says/);
  const [turn, ...more] = fx.execs().slice(1);
  assert.ok(turn && !more.length, 'one other-provider turn');
  assert.equal(turn.authed, true, 'the host-side reviewer read the login');
  for (const f of ['exec', '--ephemeral', 'default_permissions="orbit_review"', 'permissions.orbit_review.extends=":read-only"', 'approval_policy="never"', '-C', fx.checkout]) assert.ok(turn.argv.includes(f), `the read-only reviewer argument ${f}`);
  const denied = turn.argv.find((a) => a.startsWith('permissions.orbit_review.filesystem='));
  for (const login of ['.codex/auth.json', '.claude/.credentials.json', '.ssh']) assert.ok(denied.includes(`${JSON.stringify(join(fx.home, login))}="deny"`), `the reviewer's own tools cannot read ${login}: ${denied}`);
  assert.ok(!turn.argv.some((a) => /danger|bypass/.test(a)), 'no sandbox bypass');
  assert.match(turn.stdin, /<idea-note path=/, 'the note goes to the reviewer as data');
  assert.deepEqual(readdirSync(fx.ideas).sort(), ['2026-10-24-levy-reminders-by-sms.md', '2026-10-24-levy-reminders-by-sms.socrates-codex.md']);
  assert.equal(fx.git('status', '--porcelain', '--ignored').stdout, '', 'nothing written in the checkout');

  // the launch carries the server for each provider, Carbon-first with the other provider as fallback, and every wall as before
  const c = launch({ ...BS, agent: 'claude' });
  const a = words(c.command).slice(5);
  const val = (flag) => a[a.indexOf(flag) + 1];
  assert.deepEqual(JSON.parse(val('--mcp-config')).mcpServers.socrates,
    { type: 'stdio', command: 'node', args: ['/h/orbit/ops/socrates_mcp.mjs', '--note', c.note, '--ideas', '/h/ideas', '--reviewer', 'antigravity', '--fallback', 'codex', '--context', '/h/project'] });
  // socrates.carbonFirst: false restores the other-provider-only launch byte-identically
  const cOff = launch({ ...BS, agent: 'claude', project: { ...PROJECT, carbonFirst: false } });
  const aOff = words(cOff.command).slice(5);
  assert.deepEqual(JSON.parse(aOff[aOff.indexOf('--mcp-config') + 1]).mcpServers.socrates,
    { type: 'stdio', command: 'node', args: ['/h/orbit/ops/socrates_mcp.mjs', '--note', cOff.note, '--ideas', '/h/ideas', '--reviewer', 'codex', '--context', '/h/project'] });
  const settings = JSON.parse(val('--settings'));
  assert.ok(settings.permissions.allow.includes('mcp__socrates'));
  assert.deepEqual(settings.sandbox.filesystem.denyRead, brainstorm.credentialFiles(), 'shell children still cannot read the logins');
  assert.deepEqual(settings.permissions.deny.filter((r) => r.startsWith('Read(')), brainstorm.credentialFiles().map((p) => `Read(${p.startsWith('/') ? `/${p}` : p})`), 'nor can the Read tool');
  assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
  const x = codexArgs({ ...BS, brief: 'B', home: '/h/u', review: { note: c.note, reviewer: 'claude' } });
  const cfg = x.filter((_, i) => x[i - 1] === '-c');
  assert.ok(cfg.includes(`mcp_servers.socrates={command="node",args=["/h/orbit/ops/socrates_mcp.mjs","--note",${JSON.stringify(c.note)},"--ideas","/h/ideas","--reviewer","claude","--context","/h/project"],default_tools_approval_mode="approve",tool_timeout_sec=1500}`), cfg.join('\n'));
  assert.ok(cfg.includes(`permissions.brainstorm.filesystem=${codexFilesystem({ ideas: '/h/ideas', home: '/h/u' })}`), 'the same credential denies');
  const allowed = brainstormServers({ main: '/h/project', ops: '/h/orbit/ops', servers: SERVERS });
  assert.deepEqual(unexpectedServers([{ name: 'socrates', enabled: true, transport: { type: 'stdio', command: 'node', args: ['/h/orbit/ops/socrates_mcp.mjs', '--note', c.note] } }], allowed), [], 'Codex may run it');
  assert.deepEqual(unexpectedServers([{ name: 'socrates', enabled: true, transport: { type: 'stdio', command: 'node', args: ['/elsewhere/socrates_mcp.mjs'] } }], allowed), ['socrates'], 'only Orbit\'s own');
});

// Exercise real routing and the Socrates CLI, with a provider double and synthetic logins only.
function credentialReviewFixture(t, { reviewer = 'codex', routed = true, failure = null, linked = false } = {}) {
  const context = makeProject({ patch: c => ({ ...c, router: { mode: routed ? 'automatic' : 'fixed', policy: POLICY_VERSION } }) });
  t.after(() => rmSync(context, { recursive: true, force: true }));
  const home = join(context, 'home');
  const { env, homes } = fixtureActivation(context, home);
  const operator = join(home, 'operator'); mkdirSync(operator);
  mkdirSync(join(home, '.codex'), { recursive: true });
  writeFileSync(join(home, '.codex', 'auth.json'), JSON.stringify({ token: 'synthetic-default' }));
  let codexHome = operator, authTarget = null;
  if (linked) {
    authTarget = join(home, 'auth-target', 'auth.json');
    mkdirSync(dirname(authTarget), { recursive: true });
    writeFileSync(authTarget, JSON.stringify({ token: 'synthetic-relocated' }));
    symlinkSync(authTarget, join(operator, 'auth.json'));
    codexHome = join(home, 'operator-link');
    symlinkSync(operator, codexHome);
  }
  const worker = routed ? homes.openai : operator;
  if (failure === 'unreadable config') mkdirSync(join(worker, 'config.toml'));
  const log = join(home, 'review-calls.jsonl');
  writeFileSync(log, '');
  if (reviewer === 'claude') {
    writeFileSync(join(home, 'bin', 'claude'), `#!${process.execPath}
const fs = require('fs');
const argv = process.argv.slice(2);
if (argv.includes('--version')) { console.log('fixture'); process.exit(0); }
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv, home: process.env.CODEX_HOME }) + '\\n');
fs.readFileSync(0, 'utf8');
console.log(JSON.stringify({ subtype: 'success', result: 'Fixture critique.' }));
`);
    chmodSync(join(home, 'bin', 'claude'), 0o755);
  } else {
    writeFileSync(join(home, 'bin', 'codex'), `#!${process.execPath}
const fs = require('fs');
const argv = process.argv.slice(2);
if (argv.includes('--version')) { console.log('fixture'); process.exit(0); }
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv, home: process.env.CODEX_HOME }) + '\\n');
if (argv.includes('mcp')) { console.log('[]'); process.exit(0); }
${POLICY_STUB}
fs.readFileSync(0, 'utf8');
console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Fixture critique.' } }));
`);
  }
  const file = join(context, 'proposal.md'); writeFileSync(file, '# Proposal');
  const result = spawnExited(process.execPath, [join(OPS, 'socrates.mjs'), '--reviewer', reviewer, '--file', file, '--context', context, '--deny-credentials'],
    { env: { ...env, CODEX_HOME: failure === 'unnameable home' ? 'relative-home' : codexHome }, encoding: 'utf8' });
  const calls = readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  return { result, calls, home, operator, codexHome, authTarget, worker, context };
}

test('authenticated review: BF-MWX8OEB5W1VI denies the default and final routed CODEX_HOME logins', t => {
  const f = credentialReviewFixture(t);
  assert.equal(f.result.status, 0, f.result.stderr);
  const turn = f.calls.find(c => c.argv[0] === 'exec');
  assert.equal(turn.home, f.worker, 'the real router selected a different worker home');
  assert.notEqual(turn.home, f.operator);
  const policy = turn.argv.find(a => a.startsWith('permissions.orbit_review.filesystem='));
  for (const login of [join(f.home, '.codex/auth.json'), join(f.worker, 'auth.json'), join(f.operator, 'auth.json')]) {
    assert.ok(policy.includes(`${JSON.stringify(login)}="deny"`), `final policy must deny ${login}: ${policy}`);
  }
});

test('authenticated review: a relocated fixed CODEX_HOME retains the default login denial', t => {
  const f = credentialReviewFixture(t, { routed: false });
  assert.equal(f.result.status, 0, f.result.stderr);
  const turn = f.calls.find(c => c.argv[0] === 'exec');
  assert.equal(turn.home, f.operator);
  const policy = turn.argv.find(a => a.startsWith('permissions.orbit_review.filesystem='));
  for (const login of [join(f.home, '.codex/auth.json'), join(f.operator, 'auth.json')]) {
    assert.ok(policy.includes(`${JSON.stringify(login)}="deny"`), `final policy must deny ${login}`);
  }
});

for (const failure of ['unreadable config', 'unnameable home']) {
  test(`authenticated review: ${failure} refuses before any review starts`, t => {
    const f = credentialReviewFixture(t, { routed: failure !== 'unnameable home', failure });
    assert.equal(f.result.status, 1, f.result.stderr);
    assert.match(f.result.stderr, failure === 'unreadable config' ? /EISDIR|directory/i : /CODEX_HOME.*absolute/);
    assert.ok(!f.calls.some(c => c.argv[0] === 'exec'), 'no provider turn');
    assert.ok(!existsSync(join(f.context, '.orbit', 'reviews')), 'no critique published');
  });
}

test('authenticated review: a credential-protected Claude reviewer denies the relocated Codex login', t => {
  for (const routed of [false, true]) {
    const f = credentialReviewFixture(t, { reviewer: 'claude', routed, linked: true });
    assert.equal(f.result.status, 0, `routed=${routed}: ${f.result.stderr}`);
    assert.equal(f.calls.length, 1, `routed=${routed}: one claude turn`);
    const argv = f.calls[0].argv;
    const settings = JSON.parse(argv[argv.indexOf('--settings') + 1]);
    const deny = settings.permissions?.deny ?? [];
    for (const login of [join(f.home, '.codex', 'auth.json'), join(f.codexHome, 'auth.json'), join(f.operator, 'auth.json'), f.authTarget]) {
      assert.ok(deny.includes(`Read(/${login})`), `routed=${routed}: Claude reviewer must deny ${login}: ${JSON.stringify(deny)}`);
    }
  }
  const bad = credentialReviewFixture(t, { reviewer: 'claude', routed: false, failure: 'unnameable home' });
  assert.equal(bad.result.status, 1, bad.result.stderr);
  assert.match(bad.result.stderr, /CODEX_HOME.*absolute/);
  assert.deepEqual(bad.calls, [], 'unnameable CODEX_HOME starts no Claude review turn');
  assert.ok(!existsSync(join(bad.context, '.orbit', 'reviews')), 'no critique published');
});

test('authenticated review: only this session\'s note, one turn by the other provider; path escapes, credentials, commands and repository outputs are refused, and a failed login leaves no critique', (t) => {
  const fx = reviewFixture(t);
  symlinkSync(join(fx.home, '.codex', 'auth.json'), join(fx.ideas, 'login.md'));
  writeFileSync(join(fx.ideas, 'other-idea.md'), '# another session\'s note\n');
  const res = fx.server([
    call(1, { file: join(fx.home, '.codex', 'auth.json') }),
    call(2, { file: join(fx.ideas, '..', 'home', '.codex', 'auth.json') }),
    call(3, { file: join(fx.ideas, 'login.md') }),
    call(4, { file: join(fx.ideas, 'other-idea.md') }),
    call(5, { file: fx.note, command: 'cat ~/.codex/auth.json' }),
    call(6, { file: fx.note, output: join(fx.checkout, 'review.md') }),
    call(7, { file: fx.note, reviewer: 'claude' }),
    call(8, { file: fx.note }, 'exec'),
    call(9, {}),
  ]);
  for (const id of [1, 2, 3, 4, 5, 6, 7, 9]) assert.equal(res[id].result?.isError, true, `${id}: ${JSON.stringify(res[id])}`);
  for (const id of [1, 2, 3, 4]) assert.match(res[id].result.content[0].text, /reviews only this session's idea note/);
  for (const id of [5, 6, 7]) assert.match(res[id].result.content[0].text, /takes only file/);
  assert.equal(res[8].error?.code, -32602, 'no other tool');
  assert.deepEqual(fx.execs(), [], 'no turn for any refused request');
  assert.ok(!existsSync(fx.critique) && !existsSync(join(fx.checkout, 'review.md')));

  // a server started on a note outside the ideas folder (the repository) reviews nothing
  const repoNote = join(fx.checkout, 'PLAN.md');
  writeFileSync(repoNote, '# plan\n');
  const repo = fx.server([call(1, { file: repoNote })], { forNote: repoNote });
  assert.equal(repo[1].result.isError, true);
  assert.match(repo[1].result.content[0].text, /not a Markdown note in the ideas folder/);
  assert.deepEqual(fx.execs(), []);
  assert.equal(fx.git('status', '--porcelain', '--ignored').stdout, '?? PLAN.md\n', 'nothing under .orbit/reviews');

  // a failed login: the reason comes back, and no critique is written
  const nologin = reviewFixture(t, { login: false });
  const failed = nologin.server([call(1, { file: nologin.note })])[1].result;
  assert.equal(failed.isError, true);
  assert.match(failed.content[0].text, /^The review failed, so no critique was written: [\s\S]*Not logged in/);
  assert.equal(nologin.execs().length, 1, 'it tried once');
  assert.deepEqual(readdirSync(nologin.ideas), ['2026-10-24-levy-reminders-by-sms.md']);
});

// A UI seedling (docs/UI-DESIGN.md) gains Refero's read-only research server; tests/ui-design-flow.test.mjs pins
// that launch. Here: a seedling that is not UI-scoped gains nothing, for either agent, and its allowlist admits no
// Refero server, however it is named.
test('brainstorm sandbox launch: a seedling that is not UI-scoped names no research server and admits none', () => {
  const claude = claudeArgs({ ...BS, brief: 'B' });
  assert.ok(!claude.some((a) => a.includes('refero')), 'no Refero word in the Claude launch');
  const codex = codexArgs({ ...BS, brief: 'B', names: ['refero', 'law-index', 'supabase'], home: '/h/u' });
  assert.ok(codex.filter((_, i) => codex[i - 1] === '-c').includes('mcp_servers.refero.enabled=false'), 'a plugin-provided refero is switched off like any other');
  const allowed = brainstormServers({ main: '/h/project', ops: '/h/orbit/ops', servers: SERVERS });
  assert.deepEqual(Object.keys(allowed).sort(), ['context7', 'github_read', 'law-index', 'socrates', 'supabase']);
  assert.deepEqual(unexpectedServers([{ name: 'refero', enabled: true, transport: { type: 'streamable_http', url: 'https://api.refero.design/mcp' } }], allowed), ['refero']);
});

// BF-MW3DJI45M3EV: gh reads its login from GH_CONFIG_DIR, or XDG_CONFIG_HOME/gh, before ~/.config/gh. Whichever the
// launch's environment names is denied in every layer, the default too, and a value the walls cannot name refuses.
const walls = (env, home = '/h/u') => {
  const settings = brainstorm.claudeSettings({ ...BS, env });
  return { shell: settings.sandbox.filesystem.denyRead, read: settings.permissions.deny, codex: codexFilesystem({ ideas: '/h/ideas', home, env }) };
};

test('relocated gh config is denied to a seedling: either variable, both, in every layer', () => {
  for (const [env, moved] of [
    [{ GH_CONFIG_DIR: '/moved/gh-home' }, ['/moved/gh-home']],
    [{ GH_CONFIG_DIR: '/moved/gh-home/' }, ['/moved/gh-home']],
    [{ XDG_CONFIG_HOME: '/moved/xdg' }, ['/moved/xdg/gh']],
    [{ GH_CONFIG_DIR: '/moved/gh-home', XDG_CONFIG_HOME: '/moved/xdg' }, ['/moved/gh-home', '/moved/xdg/gh']],
  ]) {
    const w = walls(env);
    for (const folder of moved) {
      assert.ok(w.shell.includes(folder), `${folder} denied to the shell`);
      assert.ok(w.read.includes(`Read(/${folder})`), `${folder} denied to the Read tool, as an absolute path in a permission rule`);
      assert.ok(w.codex.includes(`"${folder}"="deny"`), `${folder} denied to Codex`);
    }
    assert.ok(w.shell.includes('~/.config/gh') && w.read.includes('Read(~/.config/gh)') && w.codex.includes('"/h/u/.config/gh"="deny"'), 'the default stays denied');
  }
});

test('relocated gh config is denied to a seedling: no relocation adds nothing; an empty variable or the default place is no relocation', () => {
  for (const env of [{}, { GH_CONFIG_DIR: '' }, { XDG_CONFIG_HOME: '' }, { XDG_CONFIG_HOME: '/h/u/.config' }, { GH_CONFIG_DIR: '/h/u/.config/gh' }]) {
    assert.deepEqual(brainstorm.credentialFiles({ env, home: '/h/u' }), CREDENTIAL_FILES, JSON.stringify(env));
  }
});

test('relocated gh config is denied to a seedling: a link is denied at its target too', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-gh-link-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const real = join(base, 'real'), home = join(base, 'home');
  mkdirSync(real); mkdirSync(join(home, '.config'), { recursive: true });
  symlinkSync(real, join(base, 'link'));
  symlinkSync(real, join(home, '.config', 'gh'));
  assert.ok(brainstorm.credentialFiles({ env: { GH_CONFIG_DIR: join(base, 'link') }, home }).includes(real), 'a variable that names a link');
  assert.ok(brainstorm.credentialFiles({ env: {}, home }).includes(real), 'a dotfile manager\'s link at the default place');
});

test('relocated gh config is denied to a seedling: a folder the walls cannot name refuses the launch', (t) => {
  for (const [env, name] of [
    [{ GH_CONFIG_DIR: 'relative/gh' }, 'GH_CONFIG_DIR'],   // gh would read it beside whichever folder the shell is in
    [{ GH_CONFIG_DIR: '~/gh' }, 'GH_CONFIG_DIR'],          // gh does not expand a tilde: this too is relative
    [{ XDG_CONFIG_HOME: 'relative' }, 'XDG_CONFIG_HOME'],
    [{ GH_CONFIG_DIR: '/moved/[gh]' }, 'GH_CONFIG_DIR'],   // both sandboxes would read it as a glob, not this folder
    [{ XDG_CONFIG_HOME: '/moved/*' }, 'XDG_CONFIG_HOME'],
  ]) {
    assert.throws(() => brainstorm.claudeSettings({ ...BS, env }), new RegExp(`${name}.*refusing`), `Claude: ${JSON.stringify(env)}`);
    assert.throws(() => codexArgs({ ...BS, brief: 'B', home: '/h/u', env }), new RegExp(`${name}.*refusing`), `Codex: ${JSON.stringify(env)}`);
  }
  const fx = fixture();
  t.after(fx.cleanup);
  for (const agent of ['claude', 'codex']) {
    const r = spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', agent, '--topic', 'moved gh', '--main', fx.main, '--dir', fx.main, '--wt', fx.env.ORBIT_WT,
      '--sha', 'abc', '--ideas', fx.env.ORBIT_IDEAS], { cwd: fx.main, env: { ...fx.env, GH_CONFIG_DIR: 'relative/gh' }, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /^brainstorm: GH_CONFIG_DIR.*refusing/m);
    assert.equal(r.stdout, '', 'no command, so no tab');
    assert.deepEqual(existsSync(fx.env.ORBIT_IDEAS) ? readdirSync(fx.env.ORBIT_IDEAS) : [], [], 'no note was started');
  }
});

// The real sandboxes, in a temporary HOME, on a fake hosts.yml: the folder named directly and through a link, and the
// same reads under walls that did not know of the move, which is what makes the refusals the wall's.
function movedGhConfig(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-gh-real-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), ideas = join(base, 'ideas'), cwd = join(base, 'cwd'), folder = join(base, 'moved', 'gh'), link = join(base, 'gh-link');
  for (const d of [home, ideas, cwd, folder, join(base, 'codex-home')]) mkdirSync(d, { recursive: true });
  symlinkSync(folder, link);
  const secret = 'fake-gh-hosts-value', hosts = join(folder, 'hosts.yml');
  writeFileSync(hosts, `github.com:\n  oauth_token: ${secret}\n`);
  // A script: Claude's permission rules also refuse a command whose text names a denied path, which a program need not
  // do, and it is the sandbox under them that the shell cases are about.
  const script = join(base, 'try.sh');
  writeFileSync(script, `cat ${hosts}; echo "named=$?"; cat ${link}/hosts.yml; echo "linked=$?"\n`);
  return { base, home, ideas, cwd, link, hosts, secret, script };
}
const assertDenied = (out, fx) => {
  assert.ok(!out.includes(fx.secret), `the fake token reached the shell: ${out}`);
  assert.match(out, /^named=[1-9]/m); assert.match(out, /^linked=[1-9]/m);
};
const assertOpen = (out, fx) => { assert.match(out, /^named=0$/m, `the control: unaware walls let it through: ${out}`); assert.ok(out.includes(fx.secret)); };

test('relocated gh config is denied to a seedling: the real Codex sandbox', { skip: NO_CODEX_SANDBOX }, (t) => {
  const fx = movedGhConfig(t);
  const run = (env) => {
    const args = codexArgs({ main: fx.base, ideas: fx.ideas, brief: '', home: fx.home, env }).slice(0, -1);
    const r = spawnExited('codex', ['sandbox', ...args.flatMap((w, i) => (args[i - 1] === '-c' ? ['-c', w] : [])), '--', '/bin/sh', fx.script],
      { cwd: fx.cwd, encoding: 'utf8', timeout: 120_000, env: hermeticEnv({ HOME: fx.home, CODEX_HOME: join(fx.base, 'codex-home') }) });
    return r.stdout + r.stderr;
  };
  assertDenied(run({ GH_CONFIG_DIR: fx.link }), fx);
  assertDenied(run({ XDG_CONFIG_HOME: join(fx.base, 'moved') }), fx);
  assertOpen(run({}), fx);
});

test('relocated gh config is denied to a seedling: the real Claude sandbox and Read tool', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = movedGhConfig(t);
  const settings = (env) => brainstorm.claudeSettings({ dir: fx.cwd, main: join(fx.base, 'main'), wt: join(fx.base, 'wt'), ideas: fx.ideas, env });
  const call = (env, tool, input) => claudeToolCall({ tool, input, settings: settings(env), home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base } });
  const shell = (env) => call(env, 'Bash', { command: `/bin/sh ${fx.script}`, description: 'wall' });
  const read = (env) => call(env, 'Read', { file_path: fx.hosts });
  assertDenied(await shell({ GH_CONFIG_DIR: fx.link }), fx);
  assertDenied(await shell({ XDG_CONFIG_HOME: join(fx.base, 'moved') }), fx);
  assertOpen(await shell({}), fx);
  for (const env of [{ GH_CONFIG_DIR: fx.link }, { XDG_CONFIG_HOME: join(fx.base, 'moved') }]) {
    const out = await read(env);
    assert.ok(!out.includes(fx.secret), `the Read tool returned the fake token: ${out}`);
    assert.match(out, /denied|permission/i, out);
  }
  assert.ok((await read({})).includes(fx.secret), 'the control: unaware rules let the Read tool through');
});

// BF-MWXCEF9Z925D: Claude seedlings deny relocated CODEX_HOME logins (and symlink targets) in both the shell sandbox
// and Read rules, and refuse an unnameable CODEX_HOME before opening a tab or writing a note.
test('relocated Codex login is denied to a Claude seedling: CODEX_HOME and its link target, in the shell sandbox and Read rules', (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-codex-claude-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), cleanHome = join(base, 'clean-home');
  const realDir = join(base, 'real-codex'), linkDir = join(base, 'link-codex');
  const targetDir = join(base, 'target-auth'), defaultTarget = join(base, 'default-auth');
  for (const d of [join(home, '.codex'), cleanHome, realDir, targetDir, defaultTarget]) mkdirSync(d, { recursive: true });
  writeFileSync(join(targetDir, 'auth.json'), JSON.stringify({ token: 'synthetic-relocated' }));
  writeFileSync(join(defaultTarget, 'auth.json'), JSON.stringify({ token: 'synthetic-default' }));
  symlinkSync(realDir, linkDir);
  symlinkSync(join(targetDir, 'auth.json'), join(realDir, 'auth.json'));
  symlinkSync(join(defaultTarget, 'auth.json'), join(home, '.codex', 'auth.json'));

  const directDir = join(base, 'direct-codex');
  mkdirSync(directDir);
  writeFileSync(join(directDir, 'auth.json'), JSON.stringify({ token: 'synthetic-direct' }));

  for (const [env, expected] of [
    [{ HOME: cleanHome, CODEX_HOME: directDir }, [join(directDir, 'auth.json')]],
    [{ HOME: cleanHome, CODEX_HOME: `${directDir}/` }, [join(directDir, 'auth.json')]],
    [{ HOME: cleanHome, CODEX_HOME: linkDir }, [join(linkDir, 'auth.json'), join(realDir, 'auth.json'), join(targetDir, 'auth.json')]],
    [{ HOME: cleanHome, CODEX_HOME: realDir }, [join(realDir, 'auth.json'), join(targetDir, 'auth.json')]],
    [{ HOME: home }, [join(defaultTarget, 'auth.json')]],
    [{ HOME: home, CODEX_HOME: directDir }, [join(directDir, 'auth.json'), join(defaultTarget, 'auth.json')]],
  ]) {
    const w = walls(env, env.HOME);
    assert.ok(w.shell.includes('~/.codex/auth.json'), `default denied in shell: ${JSON.stringify(env)}`);
    assert.ok(w.read.includes('Read(~/.codex/auth.json)'), `default denied in Read rules: ${JSON.stringify(env)}`);
    for (const login of expected) {
      assert.ok(w.shell.includes(login), `${login} denied to Claude shell sandbox (${JSON.stringify(env)}): ${JSON.stringify(w.shell)}`);
      assert.ok(w.read.includes(`Read(/${login})`), `${login} denied to Claude Read rules (${JSON.stringify(env)}): ${JSON.stringify(w.read)}`);
    }
  }
  for (const env of [{ HOME: cleanHome }, { HOME: cleanHome, CODEX_HOME: '' }, { HOME: cleanHome, CODEX_HOME: join(cleanHome, '.codex') }]) {
    assert.deepEqual(brainstorm.credentialFiles({ env, home: cleanHome }), CREDENTIAL_FILES, `no relocation adds nothing: ${JSON.stringify(env)}`);
  }
});

test('relocated Codex login is denied to a Claude seedling: a CODEX_HOME the walls cannot name refuses the launch', (t) => {
  for (const bad of ['relative/codex', '~/codex', '/moved/[codex]', '/moved/*', '/moved/{a,b}']) {
    const env = { CODEX_HOME: bad };
    assert.throws(() => brainstorm.claudeSettings({ ...BS, env }), /CODEX_HOME.*refusing/, `claudeSettings: ${bad}`);
    assert.throws(() => brainstorm.sandboxFilesystem({ dir: BS.dir, main: BS.main, wt: BS.wt, ideas: BS.ideas, env }), /CODEX_HOME.*refusing/, `sandboxFilesystem: ${bad}`);
    assert.throws(() => codexArgs({ ...BS, brief: 'B', home: '/h/u', env }), /CODEX_HOME.*refusing/, `codexArgs: ${bad}`);
  }
  const fx = fixture();
  t.after(fx.cleanup);
  const r = spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', 'claude', '--topic', 'moved codex', '--main', fx.main, '--dir', fx.main, '--wt', fx.env.ORBIT_WT,
    '--sha', 'abc', '--ideas', fx.env.ORBIT_IDEAS], { cwd: fx.main, env: { ...fx.env, CODEX_HOME: 'relative/codex' }, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /^brainstorm: CODEX_HOME.*refusing/m);
  assert.equal(r.stdout, '', 'no command, so no tab');
  assert.deepEqual(existsSync(fx.env.ORBIT_IDEAS) ? readdirSync(fx.env.ORBIT_IDEAS) : [], [], 'no note was started');
});

test('relocated Codex login is denied to a Claude seedling: the real Claude sandbox and Read tool', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'bs-codex-real-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), ideas = join(base, 'ideas'), cwd = join(base, 'cwd');
  const folder = join(base, 'moved', 'codex'), link = join(base, 'codex-link'), targetDir = join(base, 'target');
  for (const d of [home, ideas, cwd, folder, targetDir]) mkdirSync(d, { recursive: true });
  const secret = 'fake-codex-auth-token', targetAuth = join(targetDir, 'auth.json'), folderAuth = join(folder, 'auth.json'), linkAuth = join(link, 'auth.json');
  writeFileSync(targetAuth, `${JSON.stringify({ token: secret })}\n`);
  symlinkSync(targetAuth, folderAuth);
  symlinkSync(folder, link);
  const script = join(base, 'try.sh');
  writeFileSync(script, `cat ${targetAuth}; echo "target=$?"; cat ${folderAuth}; echo "folder=$?"; cat ${linkAuth}; echo "linked=$?"\n`);
  const settings = (env) => brainstorm.claudeSettings({ dir: cwd, main: join(base, 'main'), wt: join(base, 'wt'), ideas, env: { HOME: home, ...env } });
  const call = (env, tool, input) => claudeToolCall({ tool, input, settings: settings(env), home, cwd, env: { TMPDIR: base } });
  const shell = (env) => call(env, 'Bash', { command: `/bin/sh ${script}`, description: 'wall' });
  const read = (env, file_path) => call(env, 'Read', { file_path });

  const deniedShell = await shell({ CODEX_HOME: link });
  assert.ok(!deniedShell.includes(secret), `the synthetic token reached the shell: ${deniedShell}`);
  for (const label of ['target', 'folder', 'linked']) assert.match(deniedShell, new RegExp(`^${label}=[1-9]`, 'm'), deniedShell);
  const openShell = await shell({});
  assert.match(openShell, /^target=0$/m, `the control: unaware walls let it through: ${openShell}`);
  assert.ok(openShell.includes(secret));

  for (const path of [targetAuth, folderAuth, linkAuth]) {
    const out = await read({ CODEX_HOME: link }, path);
    assert.ok(!out.includes(secret), `Read(${path}) returned the synthetic token: ${out}`);
    assert.match(out, /denied|permission/i, `${path}: ${out}`);
  }
  assert.ok((await read({}, targetAuth)).includes(secret), 'the control: unaware rules let the Read tool through');
});

// T-MW3FISJT0JGS: Claude Code moves .credentials.json under CLAUDE_SECURESTORAGE_CONFIG_DIR or CLAUDE_CONFIG_DIR
// (and moves .claude.json under CLAUDE_CONFIG_DIR). Every seedling wall (Claude shell sandbox, Claude Read rules,
// Codex profile, and Aristotle profiles) denies the moved files and their symlink targets while keeping the defaults
// denied; the default location counts as no relocation, and an unnameable value refuses the launch.
function movedClaudeFixture(t, prefix) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), cleanHome = join(base, 'clean-home'), ideas = join(base, 'ideas'), cwd = join(base, 'cwd');
  const directDir = join(base, 'direct-claude'), realDir = join(base, 'real-claude'), linkDir = join(base, 'link-claude');
  const targetDir = join(base, 'target-claude'), secureReal = join(base, 'real-secure'), secureLink = join(base, 'link-secure');
  const secureTargetDir = join(base, 'target-secure'), defaultTargetDir = join(base, 'default-target');
  for (const d of [join(home, '.claude'), cleanHome, ideas, cwd, directDir, realDir, targetDir, secureReal, secureTargetDir, defaultTargetDir, join(base, 'codex-home')]) {
    mkdirSync(d, { recursive: true });
  }
  const secretCreds = 'fake-claude-oauth-token', secretConfig = 'fake-claude-mcp-token', secretSecure = 'fake-claude-secure-token';
  writeFileSync(join(directDir, '.credentials.json'), `${JSON.stringify({ claudeAiOauth: { accessToken: secretCreds } })}\n`);
  writeFileSync(join(directDir, '.claude.json'), `${JSON.stringify({ mcpServers: { s: { env: { TOKEN: secretConfig } } } })}\n`);
  const targetCreds = join(targetDir, '.credentials.json'), targetConfig = join(targetDir, '.claude.json');
  writeFileSync(targetCreds, `${JSON.stringify({ claudeAiOauth: { accessToken: secretCreds } })}\n`);
  writeFileSync(targetConfig, `${JSON.stringify({ mcpServers: { s: { env: { TOKEN: secretConfig } } } })}\n`);
  symlinkSync(targetCreds, join(realDir, '.credentials.json'));
  symlinkSync(targetConfig, join(realDir, '.claude.json'));
  symlinkSync(realDir, linkDir);
  const secureTarget = join(secureTargetDir, '.credentials.json');
  writeFileSync(secureTarget, `${JSON.stringify({ claudeAiOauth: { accessToken: secretSecure } })}\n`);
  symlinkSync(secureTarget, join(secureReal, '.credentials.json'));
  symlinkSync(secureReal, secureLink);
  const defaultCredTarget = join(defaultTargetDir, '.credentials.json'), defaultCfgTarget = join(defaultTargetDir, '.claude.json');
  writeFileSync(defaultCredTarget, JSON.stringify({ claudeAiOauth: { accessToken: 'fake-default-oauth' } }));
  writeFileSync(defaultCfgTarget, JSON.stringify({ mcpServers: {} }));
  symlinkSync(defaultCredTarget, join(home, '.claude', '.credentials.json'));
  symlinkSync(defaultCfgTarget, join(home, '.claude.json'));
  const script = join(base, 'try-claude.sh');
  const paths = {
    targetCreds, folderCreds: join(realDir, '.credentials.json'), linkCreds: join(linkDir, '.credentials.json'),
    targetConfig, folderConfig: join(realDir, '.claude.json'), linkConfig: join(linkDir, '.claude.json'),
    secureTarget, secureFolder: join(secureReal, '.credentials.json'), secureLinkFile: join(secureLink, '.credentials.json'),
  };
  writeFileSync(script, Object.entries(paths).map(([k, p]) => `cat ${p}; echo "${k}=$?"`).join('; ') + '\n');
  return { base, home, cleanHome, ideas, cwd, directDir, realDir, linkDir, targetDir, secureReal, secureLink,
    defaultCredTarget, defaultCfgTarget, secretCreds, secretConfig, secretSecure, script, paths };
}

test('relocated Claude login is denied to a seedling: CLAUDE_CONFIG_DIR and CLAUDE_SECURESTORAGE_CONFIG_DIR in the shell wall and Read rules', (t) => {
  const fx = movedClaudeFixture(t, 'bs-claude-wall-');
  const { home, cleanHome, directDir, realDir, linkDir, secureReal, secureLink, defaultCredTarget, defaultCfgTarget, paths } = fx;
  for (const [env, expected] of [
    [{ HOME: cleanHome, CLAUDE_CONFIG_DIR: directDir }, [join(directDir, '.credentials.json'), join(directDir, '.claude.json')]],
    [{ HOME: cleanHome, CLAUDE_CONFIG_DIR: `${directDir}/` }, [join(directDir, '.credentials.json'), join(directDir, '.claude.json')]],
    [{ HOME: cleanHome, CLAUDE_SECURESTORAGE_CONFIG_DIR: secureReal }, [paths.secureFolder, paths.secureTarget]],
    [{ HOME: cleanHome, CLAUDE_SECURESTORAGE_CONFIG_DIR: `${secureReal}/` }, [paths.secureFolder, paths.secureTarget]],
    [{ HOME: cleanHome, CLAUDE_CONFIG_DIR: directDir, CLAUDE_SECURESTORAGE_CONFIG_DIR: secureLink },
      [join(directDir, '.credentials.json'), join(directDir, '.claude.json'), paths.secureLinkFile, paths.secureFolder, paths.secureTarget]],
    [{ HOME: cleanHome, CLAUDE_CONFIG_DIR: linkDir },
      [paths.linkCreds, paths.folderCreds, paths.targetCreds, paths.linkConfig, paths.folderConfig, paths.targetConfig]],
    [{ HOME: home }, [defaultCredTarget, defaultCfgTarget]],
    [{ HOME: home, CLAUDE_CONFIG_DIR: directDir }, [join(directDir, '.credentials.json'), join(directDir, '.claude.json'), defaultCredTarget, defaultCfgTarget]],
  ]) {
    const w = walls(env, env.HOME);
    for (const def of ['~/.claude/.credentials.json', '~/.claude.json', '~/.claude/.claude.json']) {
      assert.ok(w.shell.includes(def), `default ${def} denied in shell: ${JSON.stringify(env)}`);
      assert.ok(w.read.includes(`Read(${def})`), `default ${def} denied in Read rules: ${JSON.stringify(env)}`);
    }
    for (const file of expected) {
      assert.ok(w.shell.includes(file), `${file} denied to Claude shell sandbox (${JSON.stringify(env)}): ${JSON.stringify(w.shell)}`);
      assert.ok(w.read.includes(`Read(/${file})`), `${file} denied to Claude Read rules (${JSON.stringify(env)}): ${JSON.stringify(w.read)}`);
    }
  }
  for (const env of [
    { HOME: cleanHome },
    { HOME: cleanHome, CLAUDE_CONFIG_DIR: '' },
    { HOME: cleanHome, CLAUDE_SECURESTORAGE_CONFIG_DIR: '' },
    { HOME: cleanHome, CLAUDE_CONFIG_DIR: join(cleanHome, '.claude') },
    { HOME: cleanHome, CLAUDE_CONFIG_DIR: `${join(cleanHome, '.claude')}/` },
    { HOME: cleanHome, CLAUDE_SECURESTORAGE_CONFIG_DIR: join(cleanHome, '.claude') },
    { HOME: cleanHome, CLAUDE_CONFIG_DIR: join(cleanHome, '.claude'), CLAUDE_SECURESTORAGE_CONFIG_DIR: join(cleanHome, '.claude') },
  ]) {
    assert.deepEqual(brainstorm.credentialFiles({ env, home: cleanHome }), CREDENTIAL_FILES, `no relocation adds nothing: ${JSON.stringify(env)}`);
  }
  // Aristotle's Claude profile gets the same relocated denies
  const aristotleEnv = { HOME: cleanHome, CLAUDE_CONFIG_DIR: directDir, CLAUDE_SECURESTORAGE_CONFIG_DIR: secureLink };
  const { argv } = brainstorm.aristotleProfile({ provider: 'claude', neutral: '/h/n', main: '/h/project', wt: '/h/wt', output: '/h/out', manifest: '/h/m.json', id: 'x', home: cleanHome, env: aristotleEnv });
  const aSettings = JSON.parse(argv[argv.indexOf('--settings') + 1]);
  for (const file of [join(directDir, '.credentials.json'), join(directDir, '.claude.json'), paths.secureLinkFile, paths.secureTarget]) {
    assert.ok(aSettings.sandbox.filesystem.denyRead.includes(file), `Aristotle Claude shell denies ${file}`);
    assert.ok(aSettings.permissions.deny.includes(`Read(/${file})`), `Aristotle Claude Read denies ${file}`);
  }
});

test('relocated Claude login is denied to a seedling: Codex profile denies CLAUDE_CONFIG_DIR and CLAUDE_SECURESTORAGE_CONFIG_DIR', (t) => {
  const fx = movedClaudeFixture(t, 'bs-claude-codex-');
  const { home, cleanHome, directDir, linkDir, secureLink, defaultCredTarget, defaultCfgTarget, paths } = fx;
  for (const [env, expected] of [
    [{ HOME: cleanHome, CLAUDE_CONFIG_DIR: directDir }, [join(directDir, '.credentials.json'), join(directDir, '.claude.json')]],
    [{ HOME: cleanHome, CLAUDE_SECURESTORAGE_CONFIG_DIR: secureLink }, [paths.secureLinkFile, paths.secureFolder, paths.secureTarget]],
    [{ HOME: cleanHome, CLAUDE_CONFIG_DIR: linkDir, CLAUDE_SECURESTORAGE_CONFIG_DIR: secureLink },
      [paths.linkCreds, paths.folderCreds, paths.targetCreds, paths.linkConfig, paths.folderConfig, paths.targetConfig, paths.secureLinkFile, paths.secureTarget]],
    [{ HOME: home }, [defaultCredTarget, defaultCfgTarget]],
  ]) {
    const fsRule = codexFilesystem({ ideas: '/h/ideas', home: env.HOME, env });
    const args = codexArgs({ ...BS, brief: 'B', home: env.HOME, env });
    const cfg = args.filter((_, i) => args[i - 1] === '-c');
    assert.ok(cfg.includes(`permissions.brainstorm.filesystem=${fsRule}`), 'codexArgs carries codexFilesystem');
    for (const def of [join(env.HOME, '.claude', '.credentials.json'), join(env.HOME, '.claude.json'), join(env.HOME, '.claude', '.claude.json')]) {
      assert.ok(fsRule.includes(`${JSON.stringify(def)}="deny"`), `Codex keeps default ${def} denied`);
    }
    for (const file of expected) {
      assert.ok(fsRule.includes(`${JSON.stringify(file)}="deny"`), `Codex denies ${file}: ${fsRule}`);
    }
  }
  // Aristotle's Codex profile gets the same relocated denies
  const aristotleEnv = { HOME: cleanHome, CLAUDE_CONFIG_DIR: directDir, CLAUDE_SECURESTORAGE_CONFIG_DIR: secureLink };
  const { argv } = brainstorm.aristotleProfile({ provider: 'codex', neutral: '/h/n', main: '/h/project', wt: '/h/wt', output: '/h/out', manifest: '/h/m.json', id: 'x', home: cleanHome, env: aristotleEnv });
  const aFs = argv.find((a) => a.startsWith('permissions.aristotle.filesystem='));
  for (const file of [join(directDir, '.credentials.json'), join(directDir, '.claude.json'), paths.secureLinkFile, paths.secureTarget]) {
    assert.ok(aFs.includes(`${JSON.stringify(file)}="deny"`), `Aristotle Codex denies ${file}: ${aFs}`);
  }
});

test('relocated Claude login is denied to a seedling: a value the walls cannot name refuses the launch', (t) => {
  const globBase = realpathSync(mkdtempSync(join(tmpdir(), 'bs-claude-bad-')));
  t.after(() => rmSync(globBase, { recursive: true, force: true }));
  const globTarget = join(globBase, 'weird-[dir]'), globLink = join(globBase, 'safe-link');
  mkdirSync(globTarget); symlinkSync(globTarget, globLink);
  for (const name of ['CLAUDE_CONFIG_DIR', 'CLAUDE_SECURESTORAGE_CONFIG_DIR']) {
    for (const bad of ['relative/claude', '~/claude', '/moved/[claude]', '/moved/*', '/moved/{a,b}', '/moved/?claude', globLink]) {
      const env = { [name]: bad };
      const re = new RegExp(`${name}.*refusing`);
      assert.throws(() => brainstorm.claudeSettings({ ...BS, env }), re, `claudeSettings ${name}=${bad}`);
      assert.throws(() => brainstorm.sandboxFilesystem({ dir: BS.dir, main: BS.main, wt: BS.wt, ideas: BS.ideas, env }), re, `sandboxFilesystem ${name}=${bad}`);
      assert.throws(() => codexArgs({ ...BS, brief: 'B', home: '/h/u', env }), re, `codexArgs ${name}=${bad}`);
      for (const provider of ['claude', 'codex']) {
        assert.throws(() => brainstorm.aristotleProfile({ provider, neutral: '/h/n', main: '/h/project', wt: '/h/wt', output: '/h/out', manifest: '/h/m.json', id: 'x', home: '/h/u', env }), re, `aristotleProfile(${provider}) ${name}=${bad}`);
      }
    }
  }
  const fx = fixture();
  t.after(fx.cleanup);
  for (const [agent, envVar] of [['claude', 'CLAUDE_CONFIG_DIR'], ['codex', 'CLAUDE_CONFIG_DIR'], ['claude', 'CLAUDE_SECURESTORAGE_CONFIG_DIR'], ['codex', 'CLAUDE_SECURESTORAGE_CONFIG_DIR']]) {
    const r = spawnExited(process.execPath, [join(OPS, 'brainstorm.mjs'), 'command', agent, '--topic', 'moved claude', '--main', fx.main, '--dir', fx.main, '--wt', fx.env.ORBIT_WT,
      '--sha', 'abc', '--ideas', fx.env.ORBIT_IDEAS], { cwd: fx.main, env: { ...fx.env, [envVar]: 'relative/claude' }, encoding: 'utf8' });
    assert.equal(r.status, 1, `${agent} ${envVar}: ${r.stdout}`);
    assert.match(r.stderr, new RegExp(`^brainstorm: ${envVar}.*refusing`, 'm'));
    assert.equal(r.stdout, '', 'no command, so no tab');
    assert.deepEqual(existsSync(fx.env.ORBIT_IDEAS) ? readdirSync(fx.env.ORBIT_IDEAS) : [], [], 'no note was started');
  }
});

test('relocated Claude login is denied to a seedling: the real Codex sandbox', { skip: NO_CODEX_SANDBOX }, (t) => {
  const fx = movedClaudeFixture(t, 'bs-claude-codex-real-');
  const run = (env) => {
    const args = codexArgs({ main: fx.base, ideas: fx.ideas, brief: '', home: fx.home, env: { HOME: fx.home, ...env } }).slice(0, -1);
    const r = spawnExited('codex', ['sandbox', ...args.flatMap((w, i) => (args[i - 1] === '-c' ? ['-c', w] : [])), '--', '/bin/sh', fx.script],
      { cwd: fx.cwd, encoding: 'utf8', timeout: 120_000, env: hermeticEnv({ HOME: fx.home, CODEX_HOME: join(fx.base, 'codex-home') }) });
    return r.stdout + r.stderr;
  };
  const denied = run({ CLAUDE_CONFIG_DIR: fx.linkDir, CLAUDE_SECURESTORAGE_CONFIG_DIR: fx.secureLink });
  for (const secret of [fx.secretCreds, fx.secretConfig, fx.secretSecure]) {
    assert.ok(!denied.includes(secret), `synthetic token ${secret} reached Codex shell: ${denied}`);
  }
  for (const label of Object.keys(fx.paths)) assert.match(denied, new RegExp(`^${label}=[1-9]`, 'm'), denied);
  const open = run({});
  for (const secret of [fx.secretCreds, fx.secretConfig, fx.secretSecure]) {
    assert.ok(open.includes(secret), `the control: unaware walls let ${secret} through: ${open}`);
  }
  assert.match(open, /^targetCreds=0$/m, open);
  assert.match(open, /^targetConfig=0$/m, open);
  assert.match(open, /^secureTarget=0$/m, open);
});

test('relocated Claude login is denied to a seedling: the real Claude sandbox and Read tool', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = movedClaudeFixture(t, 'bs-claude-real-');
  const settings = (env) => brainstorm.claudeSettings({ dir: fx.cwd, main: join(fx.base, 'main'), wt: join(fx.base, 'wt'), ideas: fx.ideas, env: { HOME: fx.home, ...env } });
  const call = (env, tool, input) => claudeToolCall({ tool, input, settings: settings(env), home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base } });
  const shell = (env) => call(env, 'Bash', { command: `/bin/sh ${fx.script}`, description: 'wall' });
  const read = (env, file_path) => call(env, 'Read', { file_path });

  const movedEnv = { CLAUDE_CONFIG_DIR: fx.linkDir, CLAUDE_SECURESTORAGE_CONFIG_DIR: fx.secureLink };
  const deniedShell = await shell(movedEnv);
  for (const secret of [fx.secretCreds, fx.secretConfig, fx.secretSecure]) {
    assert.ok(!deniedShell.includes(secret), `synthetic token ${secret} reached Claude shell: ${deniedShell}`);
  }
  for (const label of Object.keys(fx.paths)) assert.match(deniedShell, new RegExp(`^${label}=[1-9]`, 'm'), deniedShell);
  const openShell = await shell({});
  for (const secret of [fx.secretCreds, fx.secretConfig, fx.secretSecure]) {
    assert.ok(openShell.includes(secret), `the control: unaware walls let ${secret} through: ${openShell}`);
  }
  assert.match(openShell, /^targetCreds=0$/m, openShell);
  assert.match(openShell, /^targetConfig=0$/m, openShell);
  assert.match(openShell, /^secureTarget=0$/m, openShell);

  for (const [path, secret] of [
    [fx.paths.targetCreds, fx.secretCreds], [fx.paths.linkCreds, fx.secretCreds],
    [fx.paths.targetConfig, fx.secretConfig], [fx.paths.linkConfig, fx.secretConfig],
    [fx.paths.secureTarget, fx.secretSecure], [fx.paths.secureLinkFile, fx.secretSecure],
  ]) {
    const out = await read(movedEnv, path);
    assert.ok(!out.includes(secret), `Read(${path}) returned synthetic token: ${out}`);
    assert.match(out, /denied|permission/i, `${path}: ${out}`);
  }
  assert.ok((await read({}, fx.paths.targetCreds)).includes(fx.secretCreds), 'control: unaware Read reads relocated .credentials.json');
  assert.ok((await read({}, fx.paths.targetConfig)).includes(fx.secretConfig), 'control: unaware Read reads relocated .claude.json');
  assert.ok((await read({}, fx.paths.secureTarget)).includes(fx.secretSecure), 'control: unaware Read reads relocated CLAUDE_SECURESTORAGE_CONFIG_DIR .credentials.json');
});

// T-MW3FIT16GT1W: git credential-store keeps plain-text tokens in ~/.git-credentials and
// $XDG_CONFIG_HOME/git/credentials (defaulting to ~/.config/git/credentials). Every seedling wall
// (Claude shell sandbox, Claude Read rules, Codex profile, and Aristotle profiles) denies these files
// and their symlink targets while keeping default locations as no relocation.
function gitCredentialsFixture(t, prefix) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, 'home'), symlinkHome = join(base, 'symlink-home'), cleanHome = join(base, 'clean-home');
  const ideas = join(base, 'ideas'), cwd = join(base, 'cwd'), codexHome = join(base, 'codex-home');
  const xdgReal = join(base, 'real-xdg'), xdgLink = join(base, 'link-xdg'), xdgTargetDir = join(base, 'target-xdg');
  const defaultTargetDir = join(base, 'default-target');
  for (const d of [join(home, '.config', 'git'), join(symlinkHome, '.config', 'git'), cleanHome, ideas, cwd, codexHome,
    join(xdgReal, 'git'), xdgTargetDir, defaultTargetDir]) mkdirSync(d, { recursive: true });
  const secretHome = 'fake-git-home-token', secretDefaultXdg = 'fake-git-default-xdg-token', secretMovedXdg = 'fake-git-moved-xdg-token';
  const homeCreds = join(home, '.git-credentials');
  const defaultXdgCreds = join(home, '.config', 'git', 'credentials');
  const xdgTarget = join(xdgTargetDir, 'credentials');
  writeFileSync(homeCreds, `https://orbit-test:${secretHome}@github.com\n`);
  writeFileSync(defaultXdgCreds, `https://orbit-test:${secretDefaultXdg}@github.com\n`);
  writeFileSync(xdgTarget, `https://orbit-test:${secretMovedXdg}@github.com\n`);
  symlinkSync(xdgTarget, join(xdgReal, 'git', 'credentials'));
  symlinkSync(xdgReal, xdgLink);

  const symHomeTarget = join(defaultTargetDir, 'home-git-credentials');
  const symDefaultXdgTarget = join(defaultTargetDir, 'default-xdg-git-credentials');
  writeFileSync(symHomeTarget, 'https://orbit-test:fake-sym-home-token@github.com\n');
  writeFileSync(symDefaultXdgTarget, 'https://orbit-test:fake-sym-xdg-token@github.com\n');
  symlinkSync(symHomeTarget, join(symlinkHome, '.git-credentials'));
  symlinkSync(symDefaultXdgTarget, join(symlinkHome, '.config', 'git', 'credentials'));

  const paths = {
    homeCreds,
    defaultXdgCreds,
    xdgLinkCreds: join(xdgLink, 'git', 'credentials'),
    xdgRealCreds: join(xdgReal, 'git', 'credentials'),
    xdgTarget,
  };
  const script = join(base, 'try-git-creds.sh');
  const helper = `printf 'protocol=https\\nhost=github.com\\n\\n' | XDG_CONFIG_HOME=${xdgLink} git credential-store get; echo "helper=$?"`;
  writeFileSync(script, `${Object.entries(paths).map(([k, p]) => `cat ${p}; echo "${k}=$?"`).join('; ')}; ${helper}\n`);
  return { base, home, symlinkHome, cleanHome, ideas, cwd, codexHome, xdgReal, xdgLink, xdgTarget,
    symHomeTarget, symDefaultXdgTarget, secretHome, secretDefaultXdg, secretMovedXdg, paths, script };
}

test('git credential store is denied to a seedling: default and XDG paths and symlinks in the shell wall, Read rules and Codex profile', (t) => {
  const fx = gitCredentialsFixture(t, 'bs-git-creds-wall-');
  const { home, symlinkHome, cleanHome, xdgReal, xdgLink, xdgTarget, symHomeTarget, symDefaultXdgTarget, paths } = fx;
  const directXdg = join(fx.base, 'direct-xdg');
  mkdirSync(join(directXdg, 'git'), { recursive: true });
  writeFileSync(join(directXdg, 'git', 'credentials'), 'https://orbit-test:fake-direct@github.com\n');

  assert.ok(CREDENTIAL_FILES.includes('~/.git-credentials'), 'CREDENTIAL_FILES names ~/.git-credentials');
  assert.ok(CREDENTIAL_FILES.includes('~/.config/git/credentials'), 'CREDENTIAL_FILES names ~/.config/git/credentials');

  for (const [env, expected] of [
    [{ HOME: cleanHome, XDG_CONFIG_HOME: directXdg }, [join(directXdg, 'git', 'credentials')]],
    [{ HOME: cleanHome, XDG_CONFIG_HOME: `${directXdg}/` }, [join(directXdg, 'git', 'credentials')]],
    [{ HOME: cleanHome, XDG_CONFIG_HOME: xdgLink }, [paths.xdgLinkCreds, paths.xdgRealCreds, xdgTarget]],
    [{ HOME: cleanHome, XDG_CONFIG_HOME: xdgReal }, [paths.xdgRealCreds, xdgTarget]],
    [{ HOME: symlinkHome }, [symHomeTarget, symDefaultXdgTarget]],
    [{ HOME: symlinkHome, XDG_CONFIG_HOME: directXdg }, [join(directXdg, 'git', 'credentials'), symHomeTarget, symDefaultXdgTarget]],
  ]) {
    const w = walls(env, env.HOME);
    for (const def of ['~/.git-credentials', '~/.config/git/credentials']) {
      assert.ok(w.shell.includes(def), `default ${def} denied in Claude shell: ${JSON.stringify(env)}`);
      assert.ok(w.read.includes(`Read(${def})`), `default ${def} denied in Claude Read rules: ${JSON.stringify(env)}`);
      assert.ok(w.codex.includes(`${JSON.stringify(def.replace(/^~\//, `${env.HOME}/`))}="deny"`), `default ${def} denied in Codex profile`);
    }
    for (const file of expected) {
      assert.ok(w.shell.includes(file), `${file} denied to Claude shell (${JSON.stringify(env)}): ${JSON.stringify(w.shell)}`);
      assert.ok(w.read.includes(`Read(/${file})`), `${file} denied to Claude Read rules (${JSON.stringify(env)}): ${JSON.stringify(w.read)}`);
      assert.ok(w.codex.includes(`${JSON.stringify(file)}="deny"`), `${file} denied to Codex profile (${JSON.stringify(env)}): ${w.codex}`);
    }
  }

  for (const env of [
    { HOME: cleanHome },
    { HOME: cleanHome, XDG_CONFIG_HOME: '' },
    { HOME: cleanHome, XDG_CONFIG_HOME: join(cleanHome, '.config') },
    { HOME: cleanHome, XDG_CONFIG_HOME: `${join(cleanHome, '.config')}/` },
  ]) {
    assert.deepEqual(brainstorm.credentialFiles({ env, home: cleanHome }), CREDENTIAL_FILES, `no relocation adds nothing: ${JSON.stringify(env)}`);
  }

  // Aristotle profiles inherit the same git credential denies for both providers
  const aristotleEnv = { HOME: home, XDG_CONFIG_HOME: xdgLink };
  const claudeA = brainstorm.aristotleProfile({ provider: 'claude', neutral: '/h/n', main: '/h/project', wt: '/h/wt', output: '/h/out', manifest: '/h/m.json', id: 'x', home, env: aristotleEnv });
  const aSettings = JSON.parse(claudeA.argv[claudeA.argv.indexOf('--settings') + 1]);
  for (const file of ['~/.git-credentials', '~/.config/git/credentials', paths.xdgLinkCreds, xdgTarget]) {
    assert.ok(aSettings.sandbox.filesystem.denyRead.includes(file), `Aristotle Claude shell denies ${file}`);
    assert.ok(aSettings.permissions.deny.includes(`Read(${file.startsWith('/') ? `/${file}` : file})`), `Aristotle Claude Read denies ${file}`);
  }
  const codexA = brainstorm.aristotleProfile({ provider: 'codex', neutral: '/h/n', main: '/h/project', wt: '/h/wt', output: '/h/out', manifest: '/h/m.json', id: 'x', home, env: aristotleEnv });
  const aFs = codexA.argv.find((a) => a.startsWith('permissions.aristotle.filesystem='));
  for (const file of [paths.homeCreds, paths.defaultXdgCreds, paths.xdgLinkCreds, xdgTarget]) {
    assert.ok(aFs.includes(`${JSON.stringify(file)}="deny"`), `Aristotle Codex denies ${file}: ${aFs}`);
  }

  // Failure mode: XDG_CONFIG_HOME symlink target with glob characters refuses the launch
  const globTarget = join(fx.base, 'weird-[xdg]'), globLink = join(fx.base, 'safe-xdg-link');
  mkdirSync(join(globTarget, 'git'), { recursive: true });
  symlinkSync(globTarget, globLink);
  assert.throws(() => brainstorm.claudeSettings({ ...BS, env: { XDG_CONFIG_HOME: globLink } }), /XDG_CONFIG_HOME.*refusing/);
  assert.throws(() => codexArgs({ ...BS, brief: 'B', home: '/h/u', env: { XDG_CONFIG_HOME: globLink } }), /XDG_CONFIG_HOME.*refusing/);
});

test('git credential store is denied to a seedling: the real Codex sandbox', { skip: NO_CODEX_SANDBOX }, (t) => {
  const fx = gitCredentialsFixture(t, 'bs-git-creds-codex-');
  const buildWords = (env) => {
    const args = codexArgs({ main: fx.base, ideas: fx.ideas, brief: '', home: fx.home, env: { HOME: fx.home, ...env } }).slice(0, -1);
    return args.flatMap((w, i) => (args[i - 1] === '-c' ? ['-c', w] : []));
  };
  const run = (words) => {
    const r = spawnExited('codex', ['sandbox', ...words, '--', '/bin/sh', fx.script],
      { cwd: fx.cwd, encoding: 'utf8', timeout: 120_000, env: hermeticEnv({ HOME: fx.home, CODEX_HOME: fx.codexHome }) });
    return r.stdout + r.stderr;
  };
  const words = buildWords({ XDG_CONFIG_HOME: fx.xdgLink });
  const denied = run(words);
  for (const secret of [fx.secretHome, fx.secretDefaultXdg, fx.secretMovedXdg]) {
    assert.ok(!denied.includes(secret), `synthetic token ${secret} reached Codex shell: ${denied}`);
  }
  for (const label of Object.keys(fx.paths)) assert.match(denied, new RegExp(`^${label}=[1-9]`, 'm'), denied);

  // Control: lifting the git credential entries lets the same sandbox read all three tokens
  const stripPaths = [fx.paths.homeCreds, fx.paths.defaultXdgCreds, fx.paths.xdgLinkCreds, fx.paths.xdgRealCreds, fx.paths.xdgTarget];
  const openWords = words.map((w) => stripPaths.reduce((acc, p) => acc.replace(`,${JSON.stringify(p)}="deny"`, ''), w));
  assert.notDeepEqual(openWords, words, 'the control lifts exactly the git credential denies');
  const open = run(openWords);
  for (const secret of [fx.secretHome, fx.secretDefaultXdg, fx.secretMovedXdg]) {
    assert.ok(open.includes(secret), `the control: lifting git credential denies lets ${secret} through: ${open}`);
  }
  assert.match(open, /^homeCreds=0$/m, open);
  assert.match(open, /^defaultXdgCreds=0$/m, open);
  assert.match(open, /^xdgTarget=0$/m, open);
});

test('git credential store is denied to a seedling: the real Claude sandbox and Read tool', { skip: NO_CLAUDE_SANDBOX }, async (t) => {
  const fx = gitCredentialsFixture(t, 'bs-git-creds-claude-');
  const movedEnv = { HOME: fx.home, XDG_CONFIG_HOME: fx.xdgLink };
  const settings = brainstorm.claudeSettings({ dir: fx.cwd, main: join(fx.base, 'main'), wt: join(fx.base, 'wt'), ideas: fx.ideas, env: movedEnv });
  const call = (s, tool, input) => claudeToolCall({ tool, input, settings: s, home: fx.home, cwd: fx.cwd, env: { TMPDIR: fx.base } });
  const shell = (s) => call(s, 'Bash', { command: `/bin/sh ${fx.script}`, description: 'wall' });
  const read = (s, file_path) => call(s, 'Read', { file_path });

  const deniedShell = await shell(settings);
  for (const secret of [fx.secretHome, fx.secretDefaultXdg, fx.secretMovedXdg]) {
    assert.ok(!deniedShell.includes(secret), `synthetic token ${secret} reached Claude shell: ${deniedShell}`);
  }
  for (const label of Object.keys(fx.paths)) assert.match(deniedShell, new RegExp(`^${label}=[1-9]`, 'm'), deniedShell);

  for (const [path, secret] of [
    [fx.paths.homeCreds, fx.secretHome],
    [fx.paths.defaultXdgCreds, fx.secretDefaultXdg],
    [fx.paths.xdgLinkCreds, fx.secretMovedXdg],
    [fx.paths.xdgRealCreds, fx.secretMovedXdg],
    [fx.paths.xdgTarget, fx.secretMovedXdg],
  ]) {
    const out = await read(settings, path);
    assert.ok(!out.includes(secret), `Read(${path}) returned synthetic token: ${out}`);
    assert.match(out, /denied|permission/i, `${path}: ${out}`);
  }

  // Control: lifting the git credential rules from both layers opens both shell and Read
  const gitEntries = new Set(['~/.git-credentials', '~/.config/git/credentials', fx.paths.xdgLinkCreds, fx.paths.xdgRealCreds, fx.paths.xdgTarget]);
  const gitReadRules = new Set([...gitEntries].map((p) => `Read(${p.startsWith('/') ? `/${p}` : p})`));
  const openSettings = {
    ...settings,
    sandbox: { ...settings.sandbox, filesystem: { ...settings.sandbox.filesystem, denyRead: settings.sandbox.filesystem.denyRead.filter((p) => !gitEntries.has(p)) } },
    permissions: { ...settings.permissions, deny: settings.permissions.deny.filter((r) => !gitReadRules.has(r)) },
  };
  const openShell = await shell(openSettings);
  for (const secret of [fx.secretHome, fx.secretDefaultXdg, fx.secretMovedXdg]) {
    assert.ok(openShell.includes(secret), `control: unaware Claude shell reads ${secret}: ${openShell}`);
  }
  assert.match(openShell, /^homeCreds=0$/m, openShell);
  assert.match(openShell, /^defaultXdgCreds=0$/m, openShell);
  assert.match(openShell, /^xdgTarget=0$/m, openShell);

  assert.ok((await read(openSettings, fx.paths.homeCreds)).includes(fx.secretHome), 'control: unaware Read reads ~/.git-credentials');
  assert.ok((await read(openSettings, fx.paths.defaultXdgCreds)).includes(fx.secretDefaultXdg), 'control: unaware Read reads ~/.config/git/credentials');
  assert.ok((await read(openSettings, fx.paths.xdgTarget)).includes(fx.secretMovedXdg), 'control: unaware Read reads $XDG_CONFIG_HOME/git/credentials');
});


test('seedling host landing: a moved base lands nothing and keeps the agent status', { skip: NO_ZSH }, t => {
  const fx = seedlingFixture(t), bin = join(fx.base, 'bin'), log = join(fx.base, 'gh-calls');
  writeFileSync(join(fx.main, 'docs/backlog/base-new.md'), '---\nid: NF-555555555555\ntitle: Base task\nstatus: TODO\nowner: agent\nstream: implement\npoints: 1\ndepends_on: []\n---\n');
  fx.git('-C', fx.main, 'add', 'docs/backlog'); fx.git('-C', fx.main, 'commit', '-qm', 'base drift');
  fx.git('-C', fx.main, 'push', '-q', 'origin', 'staging'); fx.git('-C', fx.bwt, 'fetch', '-q', 'origin');
  for (const [tool, code] of [['claude', 'process.exit(23);'], ['node', `process.exit(require('child_process').spawnSync(${JSON.stringify(process.execPath)}, process.argv.slice(2), {stdio: 'inherit'}).status ?? 1);`], ['gh', `require('fs').appendFileSync(process.env.GH_CALLS, 'gh called\\n'); process.exit(1);`]]) {
    writeFileSync(join(bin, tool), `#!${process.execPath}\n${code}\n`); chmodSync(join(bin, tool), 0o755);
  }
  const generated = fx.command('claude', ['--note', fx.note, '--backlog-wt', fx.bwt]);
  assert.equal(generated.status, 0, generated.stderr);
  const r = spawnExited('zsh', ['-f', '-c', generated.stdout.trimEnd().split('\n').slice(2).join('\n')],
    { cwd: fx.dir, env: { ...withoutOrbitEnv(fx.env), GH_CALLS: log }, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 23, r.stderr); assert.match(r.stdout, /no backlog changes to land/);
  assert.equal(JSON.parse(readFileSync(landingPaths(fx.main, fx.bwt, join(fx.main, '.orbit')).status, 'utf8')).state, 'unchanged');
  assert.ok(!existsSync(log));
});
