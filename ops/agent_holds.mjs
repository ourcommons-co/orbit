#!/usr/bin/env node
// agent_holds.mjs: which live agent holds which worktree (docs/OPS-MENU.md, "WORKTREES").
//
//   node agent_holds.mjs <main checkout> < worktree paths, one per line
//   node agent_holds.mjs --roots    layer, repository root, label, status per claude/codex/mirror process (_agent_layers)
//   node agent_holds.mjs --agent-ancestor    prints "agent" if an agent session started this command
//
// An agent holds a worktree when it runs there (its own folder, or a process it started runs there)
// or when it works there by path from another folder: a Codex orchestrator whose sub-agents run
// commands with workdir set or patch files there, a Claude session that cds into it, runs a writing or
// unrecognized git -C on it (proven read-only inspections do not count), edits its files, or has a sub-agent working inside it (a call a hook or guard refused never ran and does not
// count). `wt clean`, the BACKLOG dispatch guard and _wt_take keep a worktree its agent
// holds by path only while that agent's turn runs (status working or waiting) and the touch
// is in its current turn or the last 30 minutes (unknown timing retains the hold), and always keeps its
// own folder and a folder a process it started runs in. The WORKTREES view groups worktrees under the
// agent holding them either way, with sub-agents and child agents (a chain supervisor's unit agents)
// nested inside. Prints tab-separated records:
//
//   AGENT <key> <tool> <pid> <parent key> <kind> <status> <started s> <cwd> <name> <helpers> <session> <process started s> <root sessions JSON>
//   HOLD  <worktree> <key> <how> <epoch s> <via>
//   PROCESS <pid> <parent pid> <process started s> (the same scan, for verified terminal joins)
//   CHAIN_ERROR <runs root path or run id> <why> (nesting unavailable; holds are unaffected)
//
// key: tool:pid, or chain:<run> for a live chain run whose supervisor session has gone.
// kind: interactive | bg | chain. helpers: the agent's live sub-agents, comma separated.
// status: working | waiting | done | idle | '' (unknown). A Codex session is working while any of its
// live threads is, so a root thread waiting on its sub-agents never reads as done.
// how: folder | child | edit | workdir | cd | cwd (strongest first; a HOLD carries the strongest).
// via: who did it, comma separated, most recent first (sub-agent names; empty = the agent itself).
//
// Sources (overridable, so tests/ops-tooling.test.mjs runs against fake ones):
//   processes  OPS_PROCS: a JSON file [{pid, ppid, args, cwd, started, files}] instead of ps + lsof
//   claude     OPS_CLAUDE_SESSIONS (~/.claude/sessions)/<pid>.json gives the session id; its
//              transcript and sub-agent transcripts sit under OPS_CLAUDE_PROJECTS (~/.claude/projects)
//   codex      the rollouts the codex process holds open: one per live thread (tab_status.mjs). A
//              daemon-backed session (Codex 0.157+, a plain interactive codex) holds none: the shared
//              app-server daemon holds its rollouts and runs its tools, so a daemon rollout or tool
//              process counts for the codex in the same worktree that holds no rollout itself; the
//              rest (a task left running in the background) makes the daemon an agent of its own
//              A seedling's launch marker in argv, verified against its project and registered tree,
//              supplies its brainstorm topic name even before the first Session notification.
//   chains     <main>/.orbit/chain/*/log.jsonl: a run's agent-launched pids nest under its supervisor
//              until supervisor-stop
// A missing Claude session record names no transcript to read, and a missing Claude projects folder, transcript,
// sub-agents folder or Codex rollout holds nothing; one that cannot be read fails the scan ("hold scan
// incomplete: ..."), so wt clean and the launch and dispatch guards refuse.
import { isMain } from '../lib/is-main.mjs';
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { claudeStatus, codexStatus, isCodexDaemon, rolloutMeta, sourcesFromEnv } from './tab_status.mjs';
import { isMirrorCommand, mirrorArgv } from './mirror_dispatch.mjs';
import { liveSeedlingName } from './seedling.mjs';

export const HOW = ['folder', 'child', 'edit', 'workdir', 'cd', 'cwd'];   // strongest first
const CLAUDE_DAEMON = /^\S*claude\s+daemon\b/;
// lsof escapes non-ASCII path bytes under C. These names must match real folders and rollout files.
const LSOF_LOCALE = process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8';

// Subcommands that are not an agent session (they never hold a worktree).
const NOT_AGENT = new Set(['agents', 'attach', 'mcp', 'doctor', 'update', 'install', 'login', 'logout',
  'completion', 'plugin', 'config', 'stop', 'app-server', 'mcp-server', '--chrome-native-host', '-v', '--version', '-h', '--help']);
// What an infra process is, by subcommand; the rest show as "<tool> <subcommand>".
const INFRA_NAME = { agents: 'Agent View', 'bg-spare': 'Agent View spare', 'bg-pty-host': 'Agent View host',
  daemon: 'Claude daemon', 'app-server': 'Codex app-server', '--chrome-native-host': 'Chrome bridge', acp: 'Mirror ACP server' };
// Mirror's words that are no session: its ACP server serves an editor, the rest print and exit.
const MIRROR_NOT_AGENT = new Set(['acp', '--version', '--help', '-h']);
// Antigravity's (`agy`) words that list or print and exit; a session is `agy -p …` or `agy` interactive.
const AGY_NOT_AGENT = new Set(['models', 'agents', 'update', '--version', '-v', '--help', '-h']);

/**
 * The tool a command line runs and its first word after it: claude and codex by their executable, mirror by its
 * executable or by the interpreter that runs the `mirror` script (ps shows `/…/python3.12 /…/bin/mirror …`;
 * ops/mirror_dispatch.mjs isMirrorCommand). Null for anything else.
 */
export function toolOf(args) {
  const words = String(args ?? '').trim().split(/\s+/);
  const tool = basename(words[0] ?? '');
  if (tool === 'claude' || tool === 'codex') return { tool, sub: words[1] ?? '' };
  if (tool === 'agy') return { tool: 'antigravity', sub: words[1] ?? '' };
  if (isMirrorCommand(args)) {
    const own = mirrorArgv(args);
    // mirror's subcommand is its first word that is not an option or an option's value (`--api openrouter … exec -`)
    let sub = '';
    for (let i = 0; i < own.length; i++) {
      if (own[i] === '--version' || own[i] === '--help' || own[i] === '-h') { sub = own[i]; break; }
      if (own[i].startsWith('--')) { if (!own[i].includes('=') && !/^--(no-update|remote-insecure|stream|no-stream|stream-usage|no-stream-usage|strict-finish-reason|no-strict-finish-reason|showcase|continue|allow-foreign-workspace|flush-scrollback|no-flush-scrollback|trust-extensions)$/.test(own[i])) i++; continue; }
      sub = own[i]; break;
    }
    return { tool: 'mirror', sub };
  }
  return null;
}

/**
 * The layer a process sits in, from its command line and (claude) its session record: {layer, name},
 * or null for anything but claude/codex. agent: a session (name claude, claude bg or codex, the labels
 * _agent_roots prints). infra: it hosts or serves sessions but is none (Agent View, its daemon, a warm
 * spare, a helper subcommand, the Codex app-server daemon), shown apart and never counted as an agent.
 */
export function processLayer(args, record = null) {
  if (/\bbacklog_observer\.mjs(?:\s|$)/.test(String(args))) return { layer: 'infra', name: 'Shared state observer' };
  const found = toolOf(args);
  if (!found) return null;
  const { tool, sub } = found;
  const infra = () => ({ layer: 'infra', name: INFRA_NAME[sub] ?? `${tool} ${sub}`.trim() });
  if (tool === 'mirror') return MIRROR_NOT_AGENT.has(sub) ? infra() : { layer: 'agent', name: 'mirror' };
  if (tool === 'antigravity') return AGY_NOT_AGENT.has(sub) ? infra() : { layer: 'agent', name: 'antigravity' };
  if (NOT_AGENT.has(sub)) return infra();
  // Agent View plumbing (bg-pty-host, bg-spare, the daemon) is an agent only once a session
  // claims it; an unclaimed spare has no record or a spare one.
  if (tool === 'claude' && (record?.spare || (!record && /^(bg-|daemon)/.test(sub)))) return infra();
  return { layer: 'agent', name: tool === 'claude' && sub === 'bg-spare' ? 'claude bg' : tool };
}

/** "[[dd-]hh:]mm:ss" (ps etime) -> seconds. */
export function etimeSeconds(etime) {
  const m = String(etime).trim().match(/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/);
  if (!m) return 0;
  return ((Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * 60 + Number(m[3])) * 60 + Number(m[4]);
}

/** Every process as {pid, ppid, args, cwd, started, files}; cwd and files only for the ones asked. */
export function liveProcs(env) {
  const procs = psProcs(env);
  if (env.OPS_PROCS) return procs;
  // cwd for agents and everything below them (tools and background commands run as children), open rollouts for
  // codex; the Claude daemon's tree is its sessions', each probed as its own agent
  const agents = procs.filter((p) => agentTool(p.args) || isCodexDaemon(p.args));
  const kids = childMap(procs);
  const want = new Set(agents.map((a) => a.pid));
  const codexPids = new Set(agents.filter((a) => agentTool(a.args) === 'codex' || isCodexDaemon(a.args)).map((a) => a.pid));
  for (const a of agents) if (!CLAUDE_DAEMON.test(a.args.trim())) for (const d of descendants(kids, a.pid)) want.add(d);
  if (want.size) {
    const byPid = new Map(procs.map((p) => [p.pid, p]));
    const cwdOnlyPids = [...want].filter((pid) => !codexPids.has(pid));
    const runLsof = (lsofArgs) => {
      const probe = spawnSync('lsof', lsofArgs, { encoding: 'utf8', env: { ...env, LC_ALL: LSOF_LOCALE }, maxBuffer: 64 << 20 });
      // No rows at all is what lsof prints when every pid asked for has exited since ps; the per-process check
      // below still refuses any of them that is alive.
      // Silent exit 1 also occurs with surviving rows when only some pids exited; check missing pids below.
      if (probe.error || (probe.status !== 0 && !(probe.status === 1 && !probe.stderr))) {
        throw new Error('cannot inspect agent folders; cleanup refused');
      }
      let cur = null, fd = '';
      for (const l of probe.stdout.split('\n')) {
        if (l[0] === 'p') { cur = byPid.get(Number(l.slice(1))); fd = ''; }
        else if (l[0] === 'f') fd = l.slice(1);
        else if (l[0] === 'n' && cur) {
          if (fd === 'cwd') cur.cwd = l.slice(1);
          else if (/\/rollout-[^/]*\.jsonl$/.test(l)) (cur.files ??= []).push(l.slice(1));
        }
      }
    };
    if (codexPids.size) runLsof(['-n', '-P', '-p', [...codexPids].join(','), '-F', 'pfn']);
    if (cwdOnlyPids.length) runLsof(['-n', '-P', '-a', '-d', 'cwd', '-p', cwdOnlyPids.join(','), '-F', 'pfn']);
  }
  const unread = [];
  for (const p of procs.filter(p => want.has(p.pid))) {
    if (!p.cwd) {
      try { process.kill(p.pid, 0); } catch (e) { if (e.code === 'ESRCH') continue; }
      unread.push(p.pid);
    }
  }
  // A process ps listed can exit before lsof runs: a zombie still answers kill(pid, 0) until its parent
  // reaps it, but holds no folder. Only a process ps now reports gone or a plain zombie is let through:
  // Linux shows Zl for a group leader whose other threads still run, and still hold its folder.
  if (unread.length) {
    const stat = spawnSync('ps', ['-o', 'pid=,stat=', '-p', unread.join(',')], { encoding: 'utf8', env });
    const states = new Map(String(stat.stdout ?? '').split('\n').map((l) => l.trim().split(/\s+/)).filter((f) => f.length === 2).map(([pid, s]) => [Number(pid), s]));
    for (const pid of unread) {
      const s = states.get(pid);
      if (s?.startsWith('Z') && !s.includes('l')) continue;
      if (!states.has(pid) && !stat.error) { try { process.kill(pid, 0); } catch (e) { if (e.code === 'ESRCH') continue; } }
      throw new Error(`cannot inspect process ${pid} folder; cleanup refused`);
    }
  }
  return procs;
}

/** Every process as {pid, ppid, started, args}, from ps or the fixture process table. */
export function psProcs(env) {
  if (env.OPS_PROCS) return JSON.parse(readFileSync(env.OPS_PROCS, 'utf8'));
  const probe = spawnSync('ps', ['-ww', '-axo', 'pid=,ppid=,tty=,lstart=,args='], { encoding: 'utf8', env: { ...env, LC_ALL: 'C' }, maxBuffer: 64 << 20 });
  if (probe.status !== 0) throw new Error('cannot inspect processes; cleanup refused');
  const procs = [];
  for (const line of probe.stdout.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(\w+\s+\w+\s+\d+\s+[\d:]+\s+\d+)\s+(.*)$/);
    if (m) procs.push({ pid: Number(m[1]), ppid: Number(m[2]), tty: m[3], started: Date.parse(m[4]) / 1000, args: m[5] });
  }
  return procs;
}

/**
 * Every claude/codex process sitting in a repository: [{layer, root, label, status}], label "<name> (pid N)",
 * status working | waiting | idle for a claude session with a record, else ''. A process whose folder cannot
 * be read is left out, and a session record that cannot be read counts as none (no status; a claimed Agent
 * View spare reads as infra): this is a display and launch-guard reading, never a cleanup's. Refusing instead
 * would hide every agent, since _agent_layers prints nothing when this fails.
 */
export function roots({ env = process.env, project } = {}) {
  const procs = psProcs(env).filter((p) => processLayer(p.args));
  const missing = procs.filter((p) => !p.cwd);
  if (missing.length) {
    const probe = spawnSync('lsof', ['-n', '-P', '-a', '-d', 'cwd', '-p', missing.map((p) => p.pid).join(','), '-F', 'pn'], { encoding: 'utf8', env: { ...env, LC_ALL: LSOF_LOCALE } });
    const byPid = new Map(missing.map((p) => [p.pid, p]));
    let cur = null;
    for (const l of String(probe.stdout ?? '').split('\n')) {
      if (l[0] === 'p') cur = byPid.get(Number(l.slice(1)));
      else if (l[0] === 'n' && cur) cur.cwd = l.slice(1);
    }
  }
  const sources = sourcesFromEnv(env);
  const recordOf = (p) => { try { return claudeRecord(sources.claude, p); } catch { return null; } };
  const top = new Map();
  let registered;
  if (project) {
    const r = spawnSync('git', ['-C', project, 'worktree', 'list', '--porcelain', '-z'], { encoding: 'utf8', env });
    if (r.status !== 0) throw new Error('cannot list project worktrees');
    registered = r.stdout.split('\0').filter(s => s.startsWith('worktree ')).map(s => s.slice(9)).sort((a, b) => b.length - a.length);
  }
  const rootOf = (cwd) => {
    if (registered) return registered.find(p => cwd === p || cwd.startsWith(p + '/'));
    if (!top.has(cwd)) {
      const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', env });
      top.set(cwd, r.status === 0 ? r.stdout.replace(/\n$/, '') : '');   // whitespace can belong to the folder
    }
    return top.get(cwd);
  };
  const out = [];
  for (const p of procs) {
    const root = p.cwd ? rootOf(p.cwd) : '';
    if (!root) continue;
    const record = basename(String(p.args).trim().split(/\s+/)[0]) === 'claude' ? recordOf(p) : null;
    const { layer, name } = processLayer(p.args, record);
    const status = layer === 'agent' && record ? claudeStatus(JSON.stringify(record)) ?? '' : '';
    out.push({ layer, root, label: `${name} (pid ${p.pid})`, status });
  }
  return out;
}

/** claude | codex | mirror | antigravity for an agent session's command line, else null. */
export function agentTool(args) {
  const found = toolOf(args);
  if (!found) return null;
  if (found.tool === 'mirror') return MIRROR_NOT_AGENT.has(found.sub) ? null : 'mirror';
  if (found.tool === 'antigravity') return AGY_NOT_AGENT.has(found.sub) ? null : 'antigravity';
  return NOT_AGENT.has(found.sub) ? null : found.tool;
}

/** Agent session pids above the requesting process in this process snapshot. */
export function agentAncestors(procs) {
  const byPid = new Map(procs.map(p => [p.pid, p]));
  const seen = new Set(), agents = new Set();
  for (let p = byPid.get(process.ppid); p && !seen.has(p.pid); p = byPid.get(p.ppid)) {
    seen.add(p.pid);
    if (agentTool(p.args)) agents.add(p.pid);
  }
  return agents;
}

function childMap(procs) {
  const kids = new Map();
  for (const p of procs) kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p.pid]);
  return kids;
}

function descendants(kids, pid) {
  const out = [];
  const queue = [...(kids.get(pid) ?? [])];
  for (let i = 0; i < queue.length && i < 2000; i++) { out.push(queue[i]); queue.push(...(kids.get(queue[i]) ?? [])); }
  return out;
}

const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

/**
 * A claude process's own session record, or null when it has none, it is caught mid-write (not JSON yet) or
 * it is another process's. One that is there but cannot be read (a folder in its place, no permission) fails
 * the scan (readSource): without its session id collect never opens the transcript, and every by-path hold
 * it shows would vanish. roots() reads it as no record instead.
 */
function claudeRecord(dir, p) {
  const registry = join(dir, `${p.pid}.json`);
  const text = readSource('Claude session record', registry, readText);
  let s = null;
  try { s = text && JSON.parse(text); } catch { /* caught mid-write */ }
  if (!s) return null;
  let recordedAt = Number(s.startedAt);
  if (!(recordedAt > 0)) { try { recordedAt = statSync(registry).mtimeMs; } catch { recordedAt = 0; } }
  return (s.pid && Number(s.pid) !== p.pid) || recordedAt < (p.started || 0) * 1000 ? null : s;
}
const readHead = (f) => {
  const fd = openSync(f, 'r');
  try { const buf = Buffer.alloc(16_384); return buf.toString('utf8', 0, readSync(fd, buf, 0, buf.length, 0)); } finally { closeSync(fd); }
};
const epochOf = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.floor(t / 1000) : 0; };
const readText = (f) => readFileSync(f, 'utf8');
/**
 * read(path), or null when the source is missing (by default ENOENT): no record, so no touches. Any other
 * failure (a file where a folder belongs, a folder where a file does, no permission) leaves a live agent's
 * by-path holds unknown, so the scan fails, naming the source, and every guard that reads it refuses.
 */
function readSource(what, path, read, missing = ['ENOENT']) {
  try { return read(path); } catch (e) {
    if (missing.includes(e.code)) return null;
    throw new Error(`hold scan incomplete: cannot read ${what} ${path} (${e.code ?? e.message})`);
  }
}

// A command's cd / git -C targets. Tool inputs are scanned raw, so the leading \\* skips the
// backslashes of a JSON-escaped quote, as in a Codex rollout's cmd string.
const CD_RE = /(?:^|[\s;&|("'])(?:cd|pushd)\s+\\*["']?((?:~|\/)[^\s"'\\;&|)]*)/g;
const DASH_C_RE = /\s-C\s+\\*["']?((?:~|\/)[^\s"'\\;&|)]*)/g;
const WORKDIR_RE = /workdir\\*"\s*:\s*\\*"([^"\\]+)/g;
const PATCH_RE = /\*\*\* (?:Update|Add|Delete) File: (\/[^\s"\\]+)/g;
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
// Error results of Claude tool calls that never ran (claudeTouches).
const NEVER_RAN = [
  /^PreToolUse:\S+ hook error/,
  /^<tool_use_error>/,
  /^This session is isolated in the worktree [\s\S]*Refusing to run it/,
  /^The user doesn't want to proceed with this tool use/,
  /^Permission (?:for|to) [\s\S]* (?:was )?denied/,
  /^This command requires approval/,
];

// An exemption must prove the operation and every option read-only. Unknown options (including
// abbreviations), config overrides, redirections and shell expansion retain the conservative hold.
const READ_GIT_OPTIONS = {
  status: /^(?:-[sb]+|--(?:short|branch|show-stash|ahead-behind|no-ahead-behind)|--porcelain(?:=v[12])?|--untracked-files(?:=(?:all|normal|no))?|--ignored(?:=(?:traditional|matching|no))?)$/,
  log: /^(?:-\d+|-[nps]|--(?:oneline|graph|all|stat|name-only|name-status|no-patch|patch|reverse|no-merges|merges|no-color|no-ext-diff)|--(?:format|pretty|date|max-count|skip)=.+|--decorate(?:=(?:short|full|no|auto))?)$/,
  show: /^(?:-[ps]|--(?:stat|name-only|name-status|no-patch|patch|summary|no-color|no-ext-diff)|--(?:format|pretty|date)=.+)$/,
  diff: /^(?:-[pU]\d*|--(?:stat|numstat|shortstat|name-only|name-status|summary|check|cached|staged|exit-code|quiet|no-color|no-ext-diff|no-textconv)|--unified=\d+)$/,
  'rev-parse': /^(?:-q|--(?:verify|quiet|show-toplevel|show-prefix|git-dir|git-common-dir|is-inside-work-tree|is-bare-repository|abbrev-ref|symbolic|symbolic-full-name)|--short(?:=\d+)?)$/,
  branch: /^(?:-[arv]+|--(?:list|all|remotes|verbose|show-current|no-color)|--format=.+)$/,
};

/** A deliberately small shell grammar: literal words and quotes, no expansion or redirection. */
function readOnlyGit(segment) {
  if (/[\\$`()<>{}*?\[\]#!&|]/.test(segment)) return false;
  const words = [];
  let word = '', quote = null, hasWord = false;
  for (const c of segment) {
    if (quote) { if (c === quote) quote = null; else word += c; }
    else if (c === '"' || c === "'") { quote = c; hasWord = true; }
    else if (/\s/.test(c)) { if (hasWord) words.push(word); word = ''; hasWord = false; }
    else { word += c; hasWord = true; }
  }
  if (quote) return false;
  if (hasWord) words.push(word);
  if (words.shift() !== 'git') return false;
  let targets = 0;
  while (words.length) {
    if (words[0] === '-C') {
      words.shift();
      if (!/^(?:\/|~\/)/.test(words.shift() ?? '')) return false;
      targets++;
    } else if (['--no-pager', '--no-optional-locks'].includes(words[0])) words.shift();
    else break;
  }
  if (targets !== 1) return false;   // repeated -C paths are relative to each other; keep all holds
  let sub = words.shift();
  if (sub === 'stash') {
    if (words.shift() !== 'list') return false;
    sub = 'log';
  }
  if (!Object.hasOwn(READ_GIT_OPTIONS, sub)) return false;
  const options = READ_GIT_OPTIONS[sub];
  const optionWords = words.includes('--') ? words.slice(0, words.indexOf('--')) : words;
  const branchList = sub === 'branch' && optionWords.includes('--list');
  let paths = false;
  for (const word of words) {
    if (word === '--') { paths = true; continue; }
    if (!paths && word.startsWith('-')) { if (!options.test(word)) return false; }
    else if (sub === 'branch' && !branchList) return false;   // a bare name creates a branch
  }
  return true;
}

/** Paths changed into or pointed at by git, except proven read-only git invocations. */
export function commandPaths(cmd) {
  const text = String(cmd);
  // A preceding function, alias or configuration command can change what a later git does.
  // Grant exemptions only when the whole list consists of proven read-only git invocations.
  const readsOnly = text.split(/;|\n|&&/).filter((part) => part.trim()).every(readOnlyGit);
  const gitTargets = readsOnly ? [] : [...text.matchAll(/(?:^|[\s;&|("'])(?:[^\s;|&()"']*\/)?git\s+[^;|&\n)]*/g)]
    .flatMap(([command]) => [...command.matchAll(DASH_C_RE)]);
  return [...text.matchAll(CD_RE), ...gitTargets].map((m) => m[1]);
}

/**
 * Touches in a Claude transcript: [{path, how, at, via}]. Only the agent's own tool calls count
 * (cd, git -C, file edits, and the folder each call ran in), never tool output, so a session that
 * merely listed a worktree does not hold it.
 */
export function claudeRefusals(text) {
  const lines = text.split('\n');
  const refused = new Set();   // tool_use ids
  for (const line of lines) {
    if (!line.includes('"tool_result"') || !line.includes('"is_error":true')) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    for (const b of Array.isArray(d.message?.content) ? d.message.content : []) {
      if (b?.type !== 'tool_result' || b.is_error !== true) continue;
      const body = typeof b.content === 'string' ? b.content : (Array.isArray(b.content) ? b.content : []).map((c) => c?.text ?? '').join('');
      if (NEVER_RAN.some((re) => re.test(body))) refused.add(b.tool_use_id);
    }
  }
  return refused;
}

export function claudeTouches(text, via = '') {
  const out = [];
  const lines = text.split('\n');
  // Calls that never ran touched nothing: their error result is one of the refusals below (a hook, the isolation
  // guard, the tool rejecting its input, a permission or user denial). Any other error, a Bash call's
  // "Exit code <n>" or a result rewritten later, may have run, so it still counts.
  const refused = claudeRefusals(text);
  for (const line of lines) {
    if (!line.includes('"tool_use"')) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    const at = epochOf(d.timestamp);
    const calls = (Array.isArray(d.message?.content) ? d.message.content : [])
      .filter((b) => b?.type === 'tool_use' && !refused.has(b.id));
    if (calls.length && d.cwd) out.push({ path: d.cwd, how: 'cwd', at, via });
    for (const b of calls) {
      const inp = b.input ?? {};
      if (EDIT_TOOLS.has(b.name)) for (const p of [inp.file_path, inp.notebook_path]) if (p) out.push({ path: p, how: 'edit', at, via });
      if (b.name === 'Bash' && inp.command) for (const p of commandPaths(inp.command)) out.push({ path: p, how: 'cd', at, via });
    }
  }
  return out;
}

/** Touches in a Codex rollout: workdir of each command, files it patched, cd / git -C targets. */
export function codexTouches(text, via = '') {
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.includes('"payload":{"type":"function_call"') && !line.includes('"payload":{"type":"custom_tool_call"')) continue;
    const at = epochOf(line.match(/^\{"timestamp":"([^"]+)"/)?.[1]);
    for (const m of line.matchAll(WORKDIR_RE)) out.push({ path: m[1], how: 'workdir', at, via });
    for (const m of line.matchAll(PATCH_RE)) out.push({ path: m[1], how: 'edit', at, via });
    // Decode direct exec arguments before classifying git; JSON-escaped quotes are not shell syntax.
    // Other call formats keep the raw scan, so unfamiliar wrappers cannot accidentally release holds.
    let command = line.replaceAll('\\n', '\n');
    try {
      const payload = JSON.parse(line).payload;
      if (/(?:^|\.)exec_command$/.test(payload.name)) {
        const args = typeof payload.arguments === 'string' ? JSON.parse(payload.arguments) : payload.arguments;
        if (typeof args?.cmd === 'string') command = args.cmd;
      }
    } catch { /* malformed or unfamiliar calls retain the raw path scan */ }
    for (const p of commandPaths(command)) out.push({ path: p, how: 'cd', at, via });
  }
  return out;
}

/** Update the native transcript's current-turn clock. Tool results are not user turns. */
export function observeTurn(state, row, provider) {
  const content = row?.message?.content;
  const boundary = provider === 'codex'
    ? row?.type === 'event_msg' && row.payload?.type === 'task_started'
    : row?.type === 'user' && !row.isMeta && (typeof content === 'string' ||
      (Array.isArray(content) && content.some(b => b?.type === 'text') && !content.some(b => b?.type === 'tool_result')));
  if (boundary) state.turnAt = epochOf(row.timestamp);
}

/** Single-pass scan of a Claude transcript: computes turn timing and non-refused touches with one JSON.parse per line. */
export function claudeTranscriptScan(text, via = '') {
  const timing = { turnAt: 0, turnError: false };
  const refused = new Set();
  const pending = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let d;
    try { d = JSON.parse(line); } catch { timing.turnError = true; continue; }
    observeTurn(timing, d, 'claude');
    const content = Array.isArray(d?.message?.content) ? d.message.content : null;
    if (!content) continue;
    let calls = null;
    for (const b of content) {
      if (b?.type === 'tool_result' && b.is_error === true) {
        const body = typeof b.content === 'string' ? b.content : (Array.isArray(b.content) ? b.content : []).map((c) => c?.text ?? '').join('');
        if (NEVER_RAN.some((re) => re.test(body))) refused.add(b.tool_use_id);
      } else if (b?.type === 'tool_use') {
        (calls ??= []).push(b);
      }
    }
    if (calls) pending.push({ cwd: d.cwd, at: epochOf(d.timestamp), calls });
  }
  const touches = [];
  for (const row of pending) {
    const calls = row.calls.filter((b) => !refused.has(b.id));
    if (calls.length && row.cwd) touches.push({ path: row.cwd, how: 'cwd', at: row.at, via });
    for (const b of calls) {
      const inp = b.input ?? {};
      if (EDIT_TOOLS.has(b.name)) for (const p of [inp.file_path, inp.notebook_path]) if (p) touches.push({ path: p, how: 'edit', at: row.at, via });
      if (b.name === 'Bash' && inp.command) for (const p of commandPaths(inp.command)) touches.push({ path: p, how: 'cd', at: row.at, via });
    }
  }
  return { timing, touches };
}

function transcriptTurn(text, provider) {
  const state = { turnAt: 0, turnError: false };
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { observeTurn(state, JSON.parse(line), provider); }
    catch { state.turnError = true; }
  }
  return state;
}

/** Only positive evidence of both age and an earlier turn releases a by-path touch. */
export function touchIsCurrent(touch, timing, now) {
  return !touch.at || !timing?.turnAt || timing.turnError ||
    touch.at >= timing.turnAt || touch.at >= now - 30 * 60;
}

/** A Codex rollout's thread: nickname, and whether it is a sub-agent. */
export function codexThread(head) {
  const meta = rolloutMeta(head);
  if (!meta) return null;
  let id = '';
  for (const line of head.split('\n')) {
    try { const row = JSON.parse(line); if (row.type === 'session_meta') { id = row.payload?.id || ''; break; } } catch { /* partial tail */ }
  }
  return { ...meta, id, nickname: head.match(/"agent_nickname"\s*:\s*"([^"]+)"/)?.[1] ?? '' };
}

/** A resolver from any path to the worktree (deepest first) that contains it, or null. */
export function worktreeResolver(worktrees, main) {
  const home = homedir();
  const roots = worktrees.filter((w) => w && w !== main).sort((a, b) => b.length - a.length);
  return (p) => {
    if (!p) return null;
    let q = p.startsWith('~/') ? join(home, p.slice(2)) : p;
    q = q.replace(/\/+$/, '');
    return roots.find((w) => q === w || q.startsWith(`${w}/`)) ?? null;
  };
}

/**
 * {runs, errors}: live runs {run, supervisor, launched [{pid, unit, session?}]} from .orbit/chain logs.
 * Missing roots/logs mean no runs; other read failures are keyed by root path or run id.
 */
export function liveChains(main) {
  const runs = [], errors = {};
  const dir = join(main, '.orbit', 'chain');
  let names;
  try { names = readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(); }
  catch (e) {
    if (e.code !== 'ENOENT') errors[resolve(dir)] = `runs root unreadable: ${e.message}`;
    return { runs, errors };
  }
  for (const run of names) {
    let text;
    try { text = readFileSync(join(dir, run, 'log.jsonl'), 'utf8'); }
    catch (e) {
      if (e.code !== 'ENOENT') errors[run] = `run log unreadable: ${e.message}`;
      continue;
    }
    let sup = null, stopped = false, launched = [];
    for (const line of text.split('\n')) {
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      if (e.event === 'supervisor-start') { sup = e.session_id; stopped = false; launched = []; }
      else if (e.event === 'supervisor-stop') stopped = true;
      else if ((e.event === 'agent-launched' || e.event === 'recovery-launched') && e.pid) {
        const session = e.event === 'recovery-launched' ? e.agent_session_id : e.session_id;
        launched.push({ pid: Number(e.pid), unit: e.unit, ...(session ? { session } : {}) });
      }
    }
    if (sup && !stopped && launched.length) runs.push({ run, supervisor: sup, launched });
  }
  return { runs, errors };
}

/** Everything: {agents: Map key -> agent, holds: Map "wt\tkey" -> hold, processes, chainErrors}. */
export function collect({ worktrees, main, env = process.env, processes = null, transcripts = null, now = Math.floor(Date.now() / 1000) }) {
  const sources = sourcesFromEnv(env);
  const projects = env.OPS_CLAUDE_PROJECTS || join(homedir(), '.claude', 'projects');
  const resolve = worktreeResolver(worktrees, main);
  const procs = processes ?? liveProcs(env);
  const byPid = new Map(procs.map((p) => [p.pid, p]));
  const kids = childMap(procs);
  const agents = new Map();
  const holds = new Map();
  const hold = (key, { path, how, at, via }) => {
    const wt = resolve(path);
    if (!wt) return;
    const k = `${wt}\t${key}`;
    const h = holds.get(k) ?? { wt, key, how, at: 0, via: new Map() };
    if (HOW.indexOf(how) < HOW.indexOf(h.how)) h.how = how;
    h.at = Math.max(h.at, at || 0);
    if (via) h.via.set(via, Math.max(h.via.get(via) ?? 0, at || 0));
    holds.set(k, h);
  };
  let projectDirs = null;   // read once a live Claude session needs it
  const claudeProjects = () => (projectDirs ??= readSource('Claude projects', projects, readdirSync) ?? []);

  // A daemon-backed codex (Codex 0.157+) holds no rollout and starts no tool process: the shared
  // app-server daemon does both for every session it hosts. Each daemon rollout and tool process
  // goes to the codex that holds no rollout itself and sits in the same worktree (or folder, outside
  // every worktree); what no such codex claims stays with the daemon.
  const daemons = procs.filter((p) => isCodexDaemon(p.args));
  const tuis = procs.filter((p) => agentTool(p.args) === 'codex' && !(p.files ?? []).length && p.cwd);
  const place = (path) => resolve(path) ?? path;
  const ownerOf = (path) => {
    const candidates = path ? tuis.filter(t => place(t.cwd) === place(path)) : [];
    return candidates.length === 1 ? candidates[0].pid : undefined;
  };
  const extra = new Map();   // pid -> {files, kids} handed over from a daemon
  const give = (pid, kind, x) => { const e = extra.get(pid) ?? { files: [], kids: [] }; e[kind].push(x); extra.set(pid, e); };
  for (const d of daemons) {
    for (const f of d.files ?? []) {
      const head = readSource('Codex rollout', f, transcripts ? path => transcripts.read(path, 'codex') : readHead);
      let meta = null;
      try { meta = transcripts ? head?.thread : head && rolloutMeta(head); } catch { /* a malformed header names no folder */ }
      if (meta) give(ownerOf(meta.cwd) ?? d.pid, 'files', f);
    }
    // its tool processes: everything below it, short of another daemon process (the watchdog's
    // app-server, whose processes are its own)
    const q = [...(kids.get(d.pid) ?? [])];
    for (let i = 0; i < q.length && i < 2000; i++) {
      if (isCodexDaemon(byPid.get(q[i])?.args)) continue;
      give(ownerOf(byPid.get(q[i])?.cwd) ?? d.pid, 'kids', q[i]);
      q.push(...(kids.get(q[i]) ?? []));
    }
  }
  // A Codex session's threads (its own rollouts, or the ones handed over): status, sub-agents and
  // touches. rootHow: hold each root thread's folder that way (the daemon's background tasks);
  // otherwise the first root thread's folder becomes the agent's.
  const codexThreads = (a, files, rootHow = '') => {
    let busy = false;   // a live thread (the root or a sub-agent) mid-turn keeps the session working
    for (const f of files) {
      const native = transcripts ? readSource('Codex rollout', f, path => transcripts.read(path, 'codex')) : null;
      const text = transcripts ? null : readSource('Codex rollout', f, readText);
      if (native === null && text === null) continue;   // gone since lsof listed it
      const t = native ? native.thread : codexThread(text.slice(0, 16_384));
      if (!t) continue;
      const st = native ? native.status : codexStatus(text.slice(-65_536), { whole: text.length <= 65_536 });
      if (native) { a.model = native.model; a.sourceRevision = native.revision; a.sourceError = native.error; a.presentationStatus = native.presentationStatus; }
      if (st === 'working' || st === 'waiting') busy = true;
      if (t.subagent) a.helpers.push(t.nickname || 'sub-agent');
      else {
        (a.sessions ??= []).push({ session: t.id, status: st ?? '', cwd: t.cwd });
        a.session ||= t.id;
        a.status = st ?? '';
        if (rootHow) hold(a.key, { path: t.cwd, how: rootHow, at: now, via: '' });
        else a.cwd = a.cwd || t.cwd;
      }
      const via = t.subagent ? t.nickname || 'sub-agent' : '';
      const timing = native ?? transcriptTurn(text, 'codex');
      for (const x of native ? native.touches.map(touch => ({ ...touch, via })) : codexTouches(text, via)) {
        if (touchIsCurrent(x, timing, now)) hold(a.key, x);
      }
    }
    if (busy && a.status !== 'waiting') a.status = 'working';
  };

  for (const p of procs) {
    const tool = agentTool(p.args);
    if (!tool) continue;
    const key = `${tool}:${p.pid}`;
    const a = { key, tool, pid: p.pid, parent: '', kind: 'interactive', status: '', started: p.started ?? 0, processStarted: p.started ?? 0, cwd: p.cwd ?? '', name: '', helpers: [] };
    if (tool === 'claude') {
      const s = claudeRecord(sources.claude, p);
      if (processLayer(p.args, s).layer !== 'agent') continue;
      if (s) {
        a.kind = s.kind === 'bg' ? 'bg' : 'interactive';
        a.status = claudeStatus(JSON.stringify(s)) ?? s.status ?? '';
        a.name = s.name ?? '';
        a.cwd = a.cwd || s.cwd || '';
        a.session = s.sessionId;
        if (s.startedAt) a.started = Math.floor(s.startedAt / 1000);
      }
      // The incremental reader remembers which folders hold the transcript; a direct (action-time) read probes them all.
      for (const dir of !a.session ? [] : transcripts?.folders ? transcripts.folders(projects, a.session, claudeProjects) : claudeProjects()) {
        const base = join(projects, dir, a.session);
        // the session's transcript sits in one project folder; ENOTDIR: this entry is no folder (a stray file)
        const text = readSource('Claude transcript', `${base}.jsonl`, transcripts ? path => transcripts.read(path, 'claude') : readText, ['ENOENT', 'ENOTDIR']);
        if (text === null) continue;
        if (transcripts) { a.model = text.model; a.sourceRevision = text.revision; a.sourceError = text.error; if (text.error) a.status = ''; }
        const scanned = transcripts ? null : claudeTranscriptScan(text);
        const timing = transcripts ? text : scanned.timing;
        for (const t of transcripts ? text.touches : scanned.touches) {
          if (touchIsCurrent(t, timing, now)) hold(key, t);
        }
        for (const f of (readSource('Claude sub-agents', join(base, 'subagents'), readdirSync) ?? []).filter((n) => n.endsWith('.jsonl'))) {
          const meta = readJson(join(base, 'subagents', f.replace(/\.jsonl$/, '.meta.json')));
          const via = meta?.description || meta?.agentType || 'sub-agent';
          const sub = readSource('Claude sub-agent transcript', join(base, 'subagents', f), transcripts ? path => transcripts.read(path, 'claude', via) : readText);
          if (sub !== null) {
            const subScanned = transcripts ? null : claudeTranscriptScan(sub, via);
            const timing = transcripts ? sub : subScanned.timing;
            for (const t of transcripts ? sub.touches : subScanned.touches) {
              if (touchIsCurrent(t, timing, now)) hold(key, t);
            }
          }
        }
      }
      // a command it started that still runs (a background dev server, a long test) holds where it runs
      for (const d of descendants(kids, p.pid)) hold(key, { path: byPid.get(d)?.cwd, how: 'child', at: now, via: '' });
    } else if (tool === 'mirror' || tool === 'antigravity') {
      // A Mirror or Antigravity session (an unattended turn or the interactive view): its own folder, and the folders of
      // what it started (its tool commands). Its turn state has no source Orbit has qualified, so status stays unknown.
      for (const d of descendants(kids, p.pid)) hold(key, { path: byPid.get(d)?.cwd, how: 'child', at: now, via: '' });
    } else {
      a.name = liveSeedlingName({ args: p.args, cwd: p.cwd, main });
      const own = extra.get(p.pid) ?? { files: [], kids: [] };
      codexThreads(a, [...(p.files ?? []), ...own.files]);
      for (const d of [...descendants(kids, p.pid), ...own.kids]) hold(key, { path: byPid.get(d)?.cwd, how: 'child', at: now, via: '' });
    }
    if (a.cwd) hold(key, { path: a.cwd, how: 'folder', at: now, via: '' });
    agents.set(key, a);
  }

  // The daemon, for what no codex claimed: background tasks (their folder held like a transcript
  // cwd, so only while a turn runs) and tool processes (always). Listed only when it holds something.
  for (const d of daemons) {
    const own = extra.get(d.pid);
    if (!own) continue;
    const key = `codex:${d.pid}`;
    const a = { key, tool: 'codex', pid: d.pid, parent: '', kind: 'bg', status: '', started: d.started ?? 0, processStarted: d.started ?? 0, cwd: '', name: 'Codex app-server', helpers: [] };
    codexThreads(a, own.files, 'cwd');
    for (const k of own.kids) hold(key, { path: byPid.get(k)?.cwd, how: 'child', at: now, via: '' });
    if ([...holds.values()].some((h) => h.key === key)) agents.set(key, a);
  }

  // A live chain run's unit agents nest under its supervisor (or the run, once the supervisor is gone).
  const { runs, errors: chainErrors } = main ? liveChains(main) : { runs: [], errors: {} };
  if (main) {
    const bySession = new Map([...agents.values()].filter((a) => a.session).map((a) => [a.session, a.key]));
    for (const c of runs) {
      const units = c.launched.flatMap(l => {
        const direct = agents.get(`claude:${l.pid}`);
        if (direct) return !l.session || direct.session === l.session ? [{ agent: direct, unit: l.unit }] : [];
        // launch-agent execs the monitor under the logged PID; Claude is its direct child.
        // Require the monitor's launch identity and the child's validated session record:
        // a reused PID, unrelated descendant or stale record must not acquire chain ownership.
        const monitor = byPid.get(l.pid);
        const words = String(monitor?.args ?? '').trim().split(/\s+/);
        const script = words.findIndex(w => /(?:^|\/)claude-agent\.mjs$/.test(w));
        if (!l.session || basename(words[0]) !== 'node' || script < 1 ||
            words[script + 1] !== c.run || words[script + 2] !== String(l.unit) ||
            words[script + 3] !== l.session) return [];
        const children = (kids.get(l.pid) ?? []).map(pid => agents.get(`claude:${pid}`))
          .filter(a => a?.session === l.session);
        return children.length === 1 ? [{ agent: children[0], unit: l.unit }] : [];
      });
      if (!units.length) continue;
      let parent = bySession.get(c.supervisor);
      if (!parent) {
        parent = `chain:${c.run}`;
        agents.set(parent, { key: parent, tool: 'chain', pid: '', parent: '', kind: 'chain', status: '', started: 0, cwd: '', name: c.run, helpers: [] });
      } else if (!agents.get(parent).name) agents.get(parent).name = `chain ${c.run}`;
      for (const u of units) {
        const a = u.agent;
        if (a.key !== parent) { a.parent = parent; a.name ||= `unit ${u.unit}`; }
      }
    }
  }
  return { agents, holds, processes: procs, chainErrors };
}

const clean = (s) => String(s ?? '').replace(/[\t\n]/g, ' ');

/** The records, as the header describes. */
export function format({ agents, holds, processes = [], chainErrors = {} }) {
  const lines = [];
  for (const a of agents.values()) {
    lines.push(['AGENT', a.key, a.tool, a.pid, a.parent, a.kind, a.status, a.started, a.cwd, a.name, a.helpers.join(','), a.session, a.processStarted, JSON.stringify(a.sessions ?? [])].map(clean).join('\t'));
  }
  for (const h of holds.values()) {
    const via = [...h.via.entries()].sort((x, y) => y[1] - x[1]).map(([v]) => v).join(',');
    lines.push(['HOLD', h.wt, h.key, h.how, h.at, via].map(clean).join('\t'));
  }
  for (const p of processes) lines.push(['PROCESS', p.pid, p.ppid, p.started || 0].join('\t'));
  for (const [source, why] of Object.entries(chainErrors)) lines.push(['CHAIN_ERROR', source, why].map(clean).join('\t'));
  return lines.join('\n');
}

if (isMain(import.meta.url) && process.argv[2] === '--agent-ancestor') {
  try {
    if (agentAncestors(psProcs(process.env)).size) process.stdout.write('agent\n');
  } catch (e) {
    process.stderr.write(`cannot determine the dispatch launcher: ${e.message}\n`);
    process.exitCode = 1;
  }
} else if (isMain(import.meta.url) && process.argv[2] === '--roots') {
  for (const r of roots({ project: process.argv[3] === '--project' ? process.argv[4] : null })) process.stdout.write(`${[r.layer, r.root, r.label, r.status].map(clean).join('\t')}\n`);
} else if (isMain(import.meta.url)) {
  const main = process.argv[2] ?? '';
  const worktrees = readFileSync(0, 'utf8').split('\n').filter(Boolean);
  let out;
  if (process.argv.includes('--observed')) {
    const { harnessSnapshot } = await import('../lib/backlog-state.mjs');
    try {
      const observation = await harnessSnapshot(main);
      if (observation.state !== 'fresh') throw new Error(observation.error || 'harness observations unavailable');
      out = observation.records;
    } catch (error) {
      if (!/monitoring unavailable/.test(error.message)) throw error;
      out = format(collect({ worktrees, main: existsSync(main) ? main : '' }));
    }
  } else out = format(collect({ worktrees, main: existsSync(main) ? main : '' }));
  if (out) process.stdout.write(`${out}\n`);
}
