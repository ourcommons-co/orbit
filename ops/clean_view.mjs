#!/usr/bin/env node
// clean_view.mjs: the Ops WORKTREES view, map and clean up in one (docs/OPS-MENU.md, "WORKTREES").
//
//   _wt_clean --preview | node clean_view.mjs           (agents.zsh; width from FZF_PREVIEW_COLUMNS,
//                                                         FZF_COLUMNS or COLUMNS)
//   OPS_VIEW_TIPS=1 ... | node clean_view.mjs           the WORKTREES view's rows: "<tip><TAB><line>", the tip
//                                                         being what the bar under the list says for that line
//   _wt_facts --trunk | node clean_view.mjs --band      only the trunk band (the Ops menu's WORKTREES pane)
//
// _wt_clean alone decides what goes. It prints one WT record per worktree with every blocker it
// found (not just the first), plus agent_holds.mjs's AGENT and HOLD records and _wt_facts's plain
// facts; this file only lays them out, and no fact ever turns into a verdict here (T-RAJET2KRBNT8
// retired wt_map.py, whose own copy of the verdict disagreed with _wt_clean). The view, top down:
//   - the trunk band: origin/<base> as a line through time, each branch with unlanded work forking
//     off where it started and pointing at its folder (or parked: display only, nothing deletes it),
//     and how far the main checkout is behind;
//   - ELIGIBLE NOW, then KEPT grouped under the live agent holding each worktree, as a tree: an
//     orchestrator envelopes the worktrees its sub-agents work in and its child agents (a chain
//     supervisor's units), and worktrees no agent holds come last; then PERMANENT spaces.
// Layout rules, so every line lines up the same way:
//   - a section heading at column 0 carries the column titles, right-aligned;
//   - an agent heading at column 0, its worktrees below it on ├─ / └─ branches, nested per level;
//   - under a heading or a worktree, one labelled line per fact: "✗ <label>" for each thing
//     blocking its clean-up, "! <label>" for a warning that blocks nothing, "  <label>" for plain
//     facts (tasks, sub-agents, the folder it sits inside, open tabs and shells); the mark sits under
//     the first letter of the name above it and labels are padded to one width;
//   - every line is cut to the pane width with "…", never wrapped.
//
// A "rest" entry is not a blocker: an agent whose turn is done worked there by path, or sits there and is
// ended with the clean-up. It groups the worktree under that agent and prints as a plain line; _wt_clean did
// not count it. A "nopr" blocker is a finished session that stays because no merged PR carried the branch. Open Ghostty tabs
// and shells are plain lines too: they never block. A process still running in an eligible worktree
// that is neither a shell nor an agent's (a dev server started from a tab, an editor) adds a "!"
// warning line, display only: the clean does not wait for it.
//
// Records (tab separated; a blocker is "<kind>\x1f<detail>"):
//   WT     <path> <branch> <eligible 0|1> <task ids> <edited> <commit> <merged> <note> <blocker>...
//                                     note: the finished sessions the clean ends there, e.g. "stops finished
//                                     session <id>; ends idle session claude 4242"
//   SPACE  <path> <name> <short sha>  a permanent space (the brainstorm space): listed apart, never
//                                     kept or eligible, because _wt_clean never judges it
//   ORPHAN <path>                     an orphaned worktree folder (agents.zsh _wt_orphan): its registration in
//                                     the main checkout is gone, so git cannot say whether its work landed. Listed
//                                     apart (ORPHANED), never eligible, kept or a decision, never removed by clean-up;
//                                     `orbit wt drop <path>` or d on its row removes one
//   AGENT / HOLD  as agent_holds.mjs prints them
//   CHAIN_ERROR <runs root path or run id> <why>  a nesting-only scan failure
//   TRUNK  <short sha> <subject>      origin/<base>'s newest commit           (_wt_facts, plain facts)
//   MAIN   <path> <branch> <behind> <ahead>   the main checkout against origin/<base>
//   BRANCH <branch> <ahead> <behind> <worktree path, or empty when parked>   a branch with commits
//                                     not in origin/<base> (empty branch: a detached worktree)
//   TAB    <tab title> <working directory>    an open Ghostty tab
//   PROC   <pid> <command> <working directory> <parent pid> <arguments>   every process's working folder
// Morse's pending transfers (docs/MORSE.md, "Operator surfaces") come from its journal, read through
// lib/morse/attention.mjs for the MAIN checkout: a worktree with a ticket that is not yet acknowledged or
// aborted gets a plain `transfer` line naming the successor and the ticket's state (transferMarker).
// Open PRs come from OPS_PRS_FILE: `gh pr list --json number,headRefName,isDraft,mergeStateStatus,
// statusCheckRollup` output, which agents.zsh refreshes at most once a minute. OPS_VIEW_SELF is the pid
// of the shell drawing the view: it and everything under it (fzf, lsof, this node) are never shown.
import { textCols } from './markdown_view.mjs';
import { agentRows, identity } from './agent_rows.mjs';
import { backgroundLabel } from './agent_labels.mjs';
import { isMain } from '../lib/is-main.mjs';
import { paint as stylePaint, reset, ansiPattern, ansiTokens, ansiPrefix, shellBold, shellReset } from './style.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { baseBranch, trunkRef } from './project.mjs';
import { TYPES } from './backlog_cli.mjs';
import { newestRuns } from '../lib/status.mjs';
import { worktreeContext } from './stranded_resume.mjs';
import { isMirrorCommand } from './mirror_dispatch.mjs';

const paint = (code) => (s) => stylePaint(code, s);
const bold = paint('1'), dim = paint('dim'), yellow = paint('33'), green = paint('32'), cyan = paint('36');
export const BADGE = { codex: '🟣', claude: '🟠', mirror: '🪞', chain: '🔗', none: '⚪' };
const LABEL_W = 10;
const COLS_W = 27;   // "EDITED  COMMIT  MERGED" block: %6s  %6s  %-11s

/** The shared terminal width rule, including ANSI escapes and Unicode W/F code points. */
export const visibleWidth = textCols;

/** Cut a line to `width` visible cells, ending in … when cut; colours are closed either way. */
export function fit(s, width) {
  if (visibleWidth(s) <= width) return s;
  let out = '', w = 0;
  for (const tok of s.match(ansiTokens) ?? []) {
    if (tok.startsWith(ansiPrefix)) { out += tok; continue; }
    const cw = visibleWidth(tok);
    if (w + cw > width - 1) break;
    out += tok; w += cw;
  }
  return `${out}…${reset}`;
}

const pad = (s, width) => s + ' '.repeat(Math.max(0, width - visibleWidth(s)));

/** Word-wrap plain text to width. */
function wrap(text, width) {
  const lines = [];
  let cur = '';
  for (const word of text.split(/\s+/)) {
    if (cur && cur.length + 1 + word.length > width) { lines.push(cur); cur = word; } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function age(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/** Parse the records into {wts, spaces, orphans, agents, holds} and the plain facts {trunk, main, branches, tabs, procs}. */
export function parse(text) {
  const wts = [], spaces = [], orphans = [], agents = new Map(), holds = new Map(), details = new Map();
  const facts = { trunk: null, main: null, branches: [], tabs: [], procs: [], chainErrors: [], sessions: [], runs: [], units: [], unavailable: [], processes: new Map() };
  for (const line of text.split('\n')) {
    const f = line.split('\t');
    if (f[0] === 'WT') {
      const [, path, branch, eligible, tasks, edited, commit, merged, note, ...bl] = f;
      wts.push({
        path, branch, eligible: eligible === '1', tasks: (tasks ?? '').split(' ').filter(Boolean),
        edited: edited ?? '', commit: commit ?? '', merged: merged ?? '', note: note ?? '',
        blockers: bl.filter(Boolean).map((b) => { const [kind, detail = ''] = b.split('\x1f'); return { kind, detail }; }),
      });
    } else if (f[0] === 'DETAIL') {
      try { details.set(f[1], JSON.parse(f[2])); } catch { /* unavailable facts exclude the row */ }
    } else if (f[0] === 'SPACE') {
      const [, path, name, sha] = f;
      spaces.push({ path, name: name || basename(path), sha: sha ?? '' });
    } else if (f[0] === 'ORPHAN' && f[1]) {
      orphans.push({ path: f[1] });
    } else if (f[0] === 'SESSION') {
      const [, pid, id, state, cwd, metadata] = f;
      facts.sessions.push({ pid, id, state, cwd, ...(metadata ? JSON.parse(metadata) : {}) });
    } else if (f[0] === 'RUN' || f[0] === 'UNIT') {
      (f[0] === 'RUN' ? facts.runs : facts.units).push(JSON.parse(f[1]));
    } else if (f[0] === 'UNAVAILABLE') {
      facts.unavailable.push(f[1]);
    } else if (f[0] === 'CAPTURED') {
      facts.captured = Number(f[1]);
    } else if (f[0] === 'PROCESS') {
      facts.processes.set(f[1], f[2]);
    } else if (f[0] === 'AGENT') {
      const [, key, tool, pid, parent, kind, status, started, cwd, name, helpers, session, processStarted, roots] = f;
      agents.set(key, { key, tool, pid, parent, kind, status, started: Number(started) || 0, cwd, name, session, processStarted: Number(processStarted), sessions: roots ? JSON.parse(roots) : [], helpers: (helpers ?? '').split(',').filter(Boolean) });
    } else if (f[0] === 'HOLD') {
      const [, wt, key, how, at, via] = f;
      holds.set(`${wt}\t${key}`, { wt, key, how, at: Number(at) || 0, via: (via ?? '').split(',').filter(Boolean) });
    } else if (f[0] === 'CHAIN_ERROR') {
      facts.chainErrors.push({ source: f[1], why: f[2] });
    } else if (f[0] === 'TRUNK') {
      facts.trunk = { sha: f[1] ?? '', subject: f[2] ?? '' };
    } else if (f[0] === 'MAIN') {
      facts.main = { path: f[1] ?? '', branch: f[2] ?? '', behind: Number(f[3]) || 0, ahead: Number(f[4]) || 0 };
    } else if (f[0] === 'BRANCH') {
      facts.branches.push({ branch: f[1] ?? '', ahead: Number(f[2]) || 0, behind: Number(f[3]) || 0, path: f[4] ?? '' });
    } else if (f[0] === 'TAB' && f.length >= 3) {
      facts.tabs.push({ name: f[1], cwd: f[2] });
    } else if (f[0] === 'PROC' && f.length >= 4) {
      facts.procs.push({ pid: f[1], cmd: f[2], cwd: f[3], ppid: f[4] ?? '', args: f[5] ?? '' });
    }
  }
  for (const wt of wts) Object.assign(wt, details.get(wt.path));
  return { wts, spaces, orphans, agents, holds, ...facts };
}

/** Group only cleanup's kept verdicts; missing timestamps or holds fail closed. */
export function needsDecision({ wts, holds = new Map() }, now = Date.now() / 1000) {
  return wts.filter(w => !w.eligible && w.blockers.length > 0 &&
    w.blockers.every(b => ['unmerged', 'dirty'].includes(b.kind)) &&
    ![...holds.values()].some(h => h.wt === w.path) &&
    Number.isFinite(w.editedAt) && Number.isFinite(w.commitAt) &&
    now - Math.max(w.editedAt, w.commitAt) > 7 * 86400);
}

export function decisionLines(parsed, now = Date.now() / 1000) {
  const rows = needsDecision(parsed, now);
  return [`NEEDS A DECISION (${rows.length})`, ...rows.flatMap(w => [
    `  ${w.branch || w.path} · idle ${age(now - Math.max(w.editedAt, w.commitAt))}`,
    `    ${w.ahead} commits not on base · remote ${w.remote ? 'yes' : 'no'} · ${w.changed} changed · ${w.untracked} untracked`,
  ])];
}

const TASK_BRANCH = new RegExp(`(^|/)(${Object.keys(TYPES).join('|').toLowerCase()})-([0-9a-z]{12})(-(.*))?$`);

export const ORPHAN_REASON = 'its registration in the main checkout is gone, so git cannot say whether its work landed';

/** wt clean -n's ORPHANED group: nothing when there are no orphans. */
export function orphanLines({ orphans = [] }) {
  if (!orphans.length) return [];
  return [`ORPHANED (${orphans.length}): never removed by clean-up; remove one with orbit wt drop <path>`,
    ...orphans.flatMap(o => [`  ${o.path}`, `    ${ORPHAN_REASON}`])];
}

/** "BF-<ID> <slug>" for a task branch, else the branch minus its type prefix (agents.zsh's _branch_label). */
export function branchLabel(branch) {
  const m = branch.match(TASK_BRANCH);
  return m ? `${m[2].toUpperCase()}-${m[3].toUpperCase()}${m[5] ? ` ${m[5].slice(0, 24)}` : ''}` : branch.replace(/^[^/]*\//, '');
}

/** The deepest of `paths` whose folder contains `p` (p itself included when `self`), or null. */
export function ownerOf(p, paths, { self = true } = {}) {
  let best = null;
  for (const q of paths) {
    if (((self && p === q) || p.startsWith(`${q}/`)) && (best === null || q.length > best.length)) best = q;
  }
  return best;
}

const SHELLS = new Set(['zsh', 'bash', 'fish', 'sh', 'dash', 'ksh', 'tcsh', 'login', 'tmux']);
// Part of a shell or an agent, not activity: a prompt's git helper, Claude Code's keep-awake, and the
// tab status watcher the claude and codex wrappers start beside the agent (ops/tab_status.mjs).
const QUIET = /^(gitstatusd|caffeinate)/;
const QUIET_ARGS = /(?:^|\/)ops\/(?:tab_status|keep_awake)\.mjs\b/;

/**
 * Who has each worktree open, from the TAB and PROC facts: {tabs, shells, active} per worktree path.
 * Shells (and the processes of a claude or codex, which _wt_clean judges as agents) are never activity;
 * active = every other process whose working folder is in the worktree. The view's own process tree
 * (self: the shell drawing it, with fzf, lsof and this node under it) is skipped altogether.
 */
export function openIn(paths, { tabs = [], procs = [] }, self = '') {
  const out = new Map(paths.map((p) => [p, { tabs: [], shells: 0, active: [] }]));
  for (const t of tabs) {
    const o = ownerOf(t.cwd, paths);
    if (o && !out.get(o).tabs.includes(t.name)) out.get(o).tabs.push(t.name);
  }
  const byPid = new Map(procs.map((p) => [p.pid, p]));
  const base = (cmd) => basename(String(cmd)).replace(/^-/, '').toLowerCase();
  const under = (pid, test) => {   // pid or one of its ancestors passes test
    for (let p = byPid.get(pid), i = 0; p && i < 32; p = byPid.get(p.ppid), i++) if (test(p)) return true;
    return false;
  };
  const isSelf = (p) => Boolean(self) && p.pid === String(self);
  const isAgent = (p) => /^(claude|codex)/.test(base(p.cmd)) || isMirrorCommand(p.args ?? p.cmd);
  for (const p of procs) {
    const o = ownerOf(p.cwd, paths);
    if (!o || under(p.pid, isSelf) || under(p.pid, isAgent) || QUIET.test(base(p.cmd)) || QUIET_ARGS.test(p.args ?? '')) continue;
    if (SHELLS.has(base(p.cmd))) out.get(o).shells++;
    else out.get(o).active.push({ pid: p.pid, cmd: basename(String(p.cmd)) });
  }
  return out;
}

const HOW_RANK = ['folder', 'child', 'edit', 'workdir', 'cd', 'cwd'];
// The order a worktree's lines print in: who holds it first, then what it carries.
const FACT_ORDER = ['detached', 'locked', 'agent', 'nopr', 'job', 'held', 'rest', 'unmerged', 'nested', 'dirty'];

/** "codex (pid 4275)" / "claude bg (pid 12)" (an _agent_roots label) -> an agent key. */
function keyFromLabel(label) {
  const m = label.match(/^(\w+).*\(pid (\d+)\)/);
  return m ? `${m[1]}:${m[2]}` : null;
}

/**
 * The agents holding a worktree: [{key, how, at, via, blocking}], the one that groups it first.
 * blocking: agent (runs there) and held (works there by path, mid-turn) keep the worktree; rest
 * (worked there, turn now done) only groups it under that agent.
 */
export function holders(wt, { agents, holds }) {
  const out = [];
  for (const b of wt.blockers) {
    let key = null;
    if (b.kind === 'agent' || b.kind === 'nopr') key = keyFromLabel(b.detail);
    else if (b.kind === 'held' || b.kind === 'rest') key = b.detail;
    if (key && !agents.has(key)) {   // a blocker names an agent agent_holds.mjs did not list: still one
      const [tool, pid] = key.split(':');
      agents.set(key, { key, tool, pid: tool === 'chain' ? '' : pid, parent: '', kind: /\bbg\b/.test(b.detail) ? 'bg' : 'interactive',
        status: '', started: 0, cwd: b.kind === 'agent' ? wt.path : '', name: tool === 'chain' ? pid : '', helpers: [], gone: b.kind === 'nopr' });
    }
    if (!key || out.some((h) => h.key === key)) continue;
    const h = holds.get(`${wt.path}\t${key}`) ?? { wt: wt.path, key, how: ['agent', 'nopr'].includes(b.kind) ? 'folder' : 'cd', at: 0, via: [] };
    out.push({ ...h, blocking: b.kind !== 'rest' });
  }
  return out.sort((x, y) => y.blocking - x.blocking || HOW_RANK.indexOf(x.how) - HOW_RANK.indexOf(y.how) || y.at - x.at);
}

export function agentLabel(a) {
  return a.tool === 'chain' ? `chain ${a.name}` : `${a.tool} ${a.pid}`;
}

/** Navigation follows the agent's process ancestry, never a tab title or another shell in its folder. */
export function agentAction(agent, { procs = [], terminals = new Map() } = {}) {
  if (agent.gone) return { kind: 'none', terminal: null, tip: 'Cannot select a tab: this finished session is no longer a live agent. Select its worktree to inspect resume.' };
  const byPid = new Map(procs.map(p => [String(p.pid), p]));
  let terminal = null, pid = String(agent.pid || '');
  const seen = new Set();
  while (agent.kind !== 'bg' && agent.tool !== 'chain' && pid && !seen.has(pid)) {
    seen.add(pid);
    if (terminals.has(pid)) { terminal = terminals.get(pid); break; }
    pid = String(byPid.get(pid)?.ppid || '');
  }
  const location = agent.kind === 'bg' ? backgroundLabel(agent.tool) : agent.tool === 'chain'
    ? `background chain ${agent.name}` : `${agent.cwd || 'folder unknown'} · Ghostty tab unknown`;
  return { kind: 'goto', agent, terminal, tip: `enter: ${terminal ? "select the agent's tab" : `locate the agent's tab: ${location}`}. Cannot resume: a live agent holds this worktree.` };
}

/** Decide keys and bar text from read-only facts, independently of cleanup's verdict. */
export function rowAction(wt, { agents = new Map(), holds = new Map(), procs = [], terminals = new Map(),
  unpushed = 0, context = { source: 'task' }, now = Math.floor(Date.now() / 1000) } = {}) {
  if (!wt) return { kind: 'none', tip: 'Cannot resume from this line: select a worktree row with uncommitted or unpushed work.' };
  const keys = [...holds.values()].filter(h => h.wt === wt.path).map(h => h.key);
  for (const b of wt.blockers ?? []) {
    if (['agent', 'nopr'].includes(b.kind)) keys.push(keyFromLabel(b.detail));
    else if (['held', 'rest'].includes(b.kind)) keys.push(b.detail);
  }
  const agent = [...new Set(keys)].map(key => {
    const a = agents.get(key);
    const h = [...holds.values()].find(h => h.wt === wt.path && h.key === key);
    const rest = wt.blockers?.some(b => b.kind === 'rest' && b.detail === key);
    const blocking = !rest && (['folder', 'child'].includes(h?.how) || ['working', 'waiting'].includes(a?.status) || !h?.how);
    return { a, h, blocking };
  }).filter(x => x.a && !x.a.gone).sort((x, y) => y.blocking - x.blocking ||
    (HOW_RANK.indexOf(x.h?.how) < 0 ? 99 : HOW_RANK.indexOf(x.h.how)) - (HOW_RANK.indexOf(y.h?.how) < 0 ? 99 : HOW_RANK.indexOf(y.h.how)) ||
    (y.h?.at || 0) - (x.h?.at || 0))[0]?.a;
  if (agent) return agentAction(agent, { procs, terminals });
  const job = wt.blockers?.find(b => b.kind === 'job');
  if (job) return { kind: 'goto', agent: null, terminal: null, tip: `enter: Agent View job ${job.detail} (claude agents), background. Cannot resume: a live job holds this worktree.` };
  if (wt.blockers?.some(b => b.kind === 'locked')) return { kind: 'none', tip: 'Cannot resume: the worktree is locked; its owner must release it.' };
  if (!wt.blockers?.some(b => b.kind === 'dirty') && !(unpushed > 0)) {
    return { kind: 'none', tip: 'Cannot resume: no uncommitted or unpushed work. Pushed work can be followed through its PR.' };
  }
  const source = context.source === 'conversation'
    ? `${context.engine} conversation ${context.session} (${context.at ? `${age(now - context.at)} ago` : 'age unknown'})`
    : context.source === 'handoff' ? 'handoff.md plus the task record' : 'the task record (or the worktree brief when no task is recorded)';
  return { kind: 'resume', tip: `r restores ${source}. R starts fresh from the task record / worktree brief. Landing consent is still required.` };
}

const targetToken = target => Buffer.from(JSON.stringify(target)).toString('base64url');

function savedTerminals(procs, env) {
  const out = new Map();
  for (const p of procs) {
    try {
      const terminal = readFileSync(join(env.HOME || homedir(), '.cache/ops/tabs', String(p.pid)), 'utf8').trim();
      if (/^[\w-]+$/.test(terminal)) out.set(String(p.pid), terminal);
    } catch { /* tabs not opened by Orbit have no stable mapping */ }
  }
  return out;
}

const STATUS = { working: 'working', waiting: 'waiting on you', idle: 'idle', done: 'turn done' };

function agentHeading(a, now) {
  const bits = [a.tool === 'chain' ? `${bold('chain')} ${a.name} (supervisor gone)` : `${bold(a.tool)} ${a.pid}`];
  if (a.kind === 'bg') bits.push('background');
  if (a.status) bits.push(STATUS[a.status] ?? a.status);
  if (a.started) bits.push(`up ${age(now - a.started)}`);
  const name = a.tool === 'codex' ? a.name || basename(a.cwd || '') : a.tool === 'chain' ? '' : a.name;
  if (name) bits.push(dim(name));
  return `${BADGE[a.tool] ?? BADGE.none} ${bits.join(dim(' · '))}`;
}

const VERB = {
  folder: 'runs in this folder', child: 'has a process running here', edit: 'edited files here',
  workdir: 'ran commands here', cd: 'worked here by path (cd / git -C)', cwd: 'ran tools here',
  seedling: 'owns this seedling backlog worktree',
};

function holdText(h, agents, groupKey, now) {
  const a = agents.get(h.key);
  // the agent itself runs in its folder and starts its processes; sub-agents only work by path
  const own = ['folder', 'child'].includes(h.how) || !h.via.length;
  const who = own ? agentLabel(a) : h.via.join(', ') + (h.key === groupKey ? '' : ` (${agentLabel(a)})`);
  const when = ['folder', 'child', 'seedling'].includes(h.how) || !h.at ? '' : ` ${age(now - h.at)} ago`;
  return `${who} ${VERB[h.how] ?? 'works here'}${when}`;
}

/** Checks and merge state of a PR, briefly: "checks green", "2 failing, conflicts". Each workflow's newest run counts. */
export function prState(pr) {
  const c = { fail: 0, pending: 0 };
  for (const r of newestRuns(pr.statusCheckRollup ?? [])) {
    const v = String(r.conclusion || r.state || r.status || '').toUpperCase();
    if (['FAILURE', 'ERROR', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(v)) c.fail++;
    else if (['', 'PENDING', 'QUEUED', 'IN_PROGRESS', 'EXPECTED', 'WAITING', 'REQUESTED'].includes(v)) c.pending++;
  }
  const bits = [c.fail ? `${c.fail} failing` : c.pending ? `${c.pending} pending` : 'checks green'];
  const merge = { DIRTY: 'conflicts', BEHIND: `behind ${baseBranch()}`, BLOCKED: 'blocked' }[pr.mergeStateStatus];
  if (pr.isDraft) bits.push('draft');
  else if (merge) bits.push(merge);
  return bits.join(', ');
}

const gitLines = (git, cwd, args) => (git(cwd, args) ?? '').split('\n').filter(Boolean);

/**
 * What "N commits not in origin/<base>" is made of, for a worktree: how many sit in an open PR
 * (its own, or one it is stacked on), how many are pushed without one, and how many exist only
 * locally; and when every local-only commit is also on another worktree's branch, which one, so
 * it is clear whether removing the worktree could lose work.
 */
export function commitsText(wt, { git, prs, others }) {
  const mine = gitLines(git, wt.path, ['rev-list', `${trunkRef()}..HEAD`]);
  if (!mine.length) return null;
  const left = new Set(mine);
  const local = new Set(gitLines(git, wt.path, ['rev-list', `${trunkRef()}..HEAD`, '--not', '--remotes']));
  const parts = [];
  const ordered = [...(prs ?? [])].sort((x, y) => (y.headRefName === wt.branch) - (x.headRefName === wt.branch) || x.number - y.number);
  for (const pr of ordered) {
    const theirs = gitLines(git, wt.path, ['rev-list', `${trunkRef()}..origin/${pr.headRefName}`]);
    const n = theirs.filter((c) => left.delete(c)).length;
    if (n) parts.push({ n, text: `in PR #${pr.number} (${prState(pr)})` });
  }
  const localLeft = [...left].filter((c) => local.has(c)).length;
  const pushed = left.size - localLeft;
  if (pushed) parts.push({ n: pushed, text: prs ? 'pushed, no PR' : 'pushed' });
  if (localLeft) {
    const also = others.find((b) => b !== wt.branch && git(wt.path, ['rev-list', '--count', 'HEAD', '--not', '--remotes', b])?.trim() === '0');
    parts.push({ n: localLeft, text: `only local${also ? ` (all also on ${also})` : ''}` });
  }
  const head = `${mine.length} not in ${baseBranch()}`;
  if (parts.length === 1) return `${head}, ${parts[0].text.startsWith('in PR') ? 'all ' : ''}${parts[0].text}`;
  return `${head}: ${parts.map((p) => `${p.n} ${p.text}`).join(', ')}`;
}

function taskText(ids, width) {
  let out = '';
  for (let i = 0; i < ids.length; i++) {
    const rest = ids.length - i - 1;
    const next = out ? `${out} ${ids[i]}` : ids[i];
    if (visibleWidth(next) + (rest ? ` +${rest}`.length : 0) > width) return `${out} +${ids.length - i}`;
    out = next;
  }
  return out;
}

// A tip: the lines the bar under the WORKTREES view shows for one row, as one line for printf %b
// (the first line bold, "\n" between lines, no tabs).
const tipOf = (lines) => lines.filter(Boolean).map((l, i) => {
  const t = String(l).replace(/\\/g, '\\\\').replace(/[\t\n]/g, ' ');
  return i ? t : `${shellBold}${t}${shellReset}`;
}).join('\\n');
const short = (p) => p.replace(homedir(), '~');
const magenta = paint('35'), failure = paint('fail');

/**
 * The trunk band, from the TRUNK, MAIN and BRANCH facts: [{line, tip}]. origin/<base> is a line
 * through time (left to right, ● now); each branch with commits not in it forks off where it started,
 * newest fork first, with a ◆ per commit and the folder it is checked out in, or parked (display only).
 */
export function band({ trunk, main, branches }, width = 100) {
  const out = [];
  if (!trunk && !main && !branches.length) return out;
  const W = Math.max(60, width);
  const T = Math.max(16, Math.min(48, W - 56));   // the trunk line's width
  const growing = branches.filter((b) => b.ahead > 0).sort((x, y) => x.behind - y.behind || x.branch.localeCompare(y.branch));
  const span = Math.max(1, ...growing.map((g) => g.behind));
  const pos = (b) => T - Math.round((T - 1) * Math.log1p(b) / Math.log1p(span));   // 1..T; T sits under ●
  const push = (line, tip) => out.push({ line, tip: tipOf(tip) });
  push(`${bold('TRUNK AND BRANCHES')}  ${dim(`the code: what is not in ${trunkRef()} yet`)}`, [
    'TRUNK AND BRANCHES: the code, not the folders',
    `The trunk is ${trunkRef()}, where finished work lands through PRs. Time runs left to right: ● is now, and each ┳ is where a branch below split off.`,
    'A parked branch has no folder. It is shown only: nothing in this view deletes a branch.',
  ]);
  const ticks = new Set(growing.map((g) => pos(g.behind)));
  const line = Array.from({ length: T }, (_, i) => (ticks.has(i) ? '┳' : '━')).join('');
  push(`  ${green(bold('trunk'))} ${green(`${line}●`)} ${dim('now')}${trunk ? `  ${dim(`${trunk.sha} · ${trunk.subject}`)}` : ''}`, [
    `trunk = ${trunkRef()}`,
    'The copy on GitHub that every finished branch merges into, only through a PR.',
    trunk && `Newest commit: ${trunk.sha} · ${trunk.subject}`,
  ]);
  growing.forEach((g, k) => {
    const p = pos(g.behind);
    const below = new Set(growing.slice(k + 1).map((h) => pos(h.behind)));
    const rail = Array.from({ length: p }, (_, i) => (below.has(i) ? '┃' : ' ')).join('');
    const stars = '◆'.repeat(Math.min(g.ahead, 8)) + (g.ahead > 8 ? '…' : '');
    const label = g.branch ? branchLabel(g.branch) : `${basename(g.path)} (detached)`;
    const where = g.path ? dim(`→ 📁 ${basename(g.path)}`) : magenta('parked, not checked out');
    const fork = below.has(p) ? '┣' : '┗';   // another branch below forked at the same point
    push(`        ${dim(rail)}${cyan(`${fork}━${stars}`)} ${bold(label)}  ${where}`, [
      g.branch ? `branch ${g.branch}` : `detached HEAD in ${short(g.path)}`,
      `${g.ahead} commit(s) (◆) not in the trunk yet; it split off ${g.behind} trunk commit(s) ago. It lands when a PR merges it.`,
      g.path ? `Checked out in ${short(g.path)}${g.branch ? `. Open it: wt ${g.branch}` : ''}`
        : `Parked: no folder has it checked out. Open it: wt ${g.branch}. Shown only: nothing here deletes it.`,
    ]);
  });
  if (!growing.length) push(`        ${dim('no branch has unlanded work')}`, ['Every branch is already in the trunk.']);
  if (main) {
    const st = main.ahead ? failure(`${main.ahead} local commit(s) not on origin: cannot fast-forward`)
      : main.behind ? cyan(`⬇ ${main.behind} to pull`) : green('at now');
    push(`  ${dim(`main checkout (${main.branch || 'detached'})`)} ${st}`, [
      `main checkout ${short(main.path)}, on ${main.branch || 'no branch'}`,
      main.ahead ? `It has ${main.ahead} commit(s) ${trunkRef()} does not, so it cannot fast-forward: move them to a branch.`
        : main.behind ? `${main.behind} commit(s) behind the trunk: PULL it from the Ops menu, because background sessions start their work here.`
          : 'It matches the trunk, so new work starts from the latest code.',
    ]);
  }
  return out;
}

const KEPT_WORDS = {
  detached: 'detached HEAD', locked: 'locked', agent: 'an agent runs here', job: 'an Agent View job works on its task',
  held: 'an agent works here by path', get unmerged() { return `commits not in ${trunkRef()}`; }, nested: 'holds another worktree', dirty: 'uncommitted or untracked files',
  nopr: 'a finished session waits for a merged PR',
};

/**
 * The whole view. With tips, every line is "<tip><TAB><line>" (the WORKTREES view's rows); self is the
 * pid of the shell drawing it (OPS_VIEW_SELF), whose process tree is never shown.
 */
export function render({ text, width = 100, prs = null, git, now = Math.floor(Date.now() / 1000), tips = false, self = '',
  actions = false, contextFor = () => ({ source: 'task' }), terminals = new Map() }) {
  const W = Math.max(60, width);
  const parsed = parse(text);
  const { wts, spaces, agents, holds } = parsed;
  if (parsed.captured && (now - parsed.captured > 30 || now < parsed.captured)) parsed.unavailable.push('claude (listing expired)');
  const pairs = agentRows(parsed);
  const decisions = needsDecision(parsed, now);
  const out = [];
  let tip = '', target = '';   // every fact under a worktree shares its target
  const push = (...ls) => { for (const line of ls) out.push({ line, tip, target }); };
  const cols = (e, c, m) => `${cyan(e.padStart(6))}  ${cyan(c.padStart(6))}  ${cyan(m.padEnd(11).slice(0, 11))}`;
  const row = (prefix, name, wt) => {
    const room = W - COLS_W - 1 - visibleWidth(prefix);
    return `${prefix}${pad(fit(bold(name), room), room)} ${cols(wt.edited, wt.commit, wt.merged)}`;
  };
  const section = (title) => `${pad(bold(title), W - COLS_W)}${dim(`${'EDITED'.padStart(6)}  ${'COMMIT'.padStart(6)}  ${'MERGED'.padEnd(11)}`)}`;
  // indent = the column of the name above; the mark goes there, the label two columns right.
  // ✗ = keeps the worktree, ! = a warning that keeps nothing, blank = a plain fact.
  const detail = (indent, mark, label, body) => {
    const m = mark === '✗' ? yellow('✗') : mark === '!' ? yellow(bold('!')) : ' ';
    return `${indent}${m} ${dim(label.padEnd(LABEL_W))}${mark === '✗' || mark === '!' ? yellow(body) : body}`;
  };

  // The plain facts beside each worktree: the folder it sits inside, who has it open, what still runs there.
  const paths = [...wts.map((w) => w.path), ...spaces.map((sp) => sp.path)];
  const open = openIn(paths, parsed, self);
  const nameOf = (p) => {
    const w = wts.find((x) => x.path === p);
    if (w) return w.branch || `${basename(p)} (detached)`;
    const sp = spaces.find((x) => x.path === p);
    return sp ? `${sp.name} space` : basename(p);
  };
  const openText = (o) => [...o.tabs.map((t) => `tab ${t}`), o.shells && `${o.shells} shell${o.shells === 1 ? '' : 's'}`].filter(Boolean).join(', ');
  const procText = (o) => o.active.map((p) => `${p.cmd} ${p.pid}`).join(', ');
  const factLines = (wt, sub) => {
    const parent = ownerOf(wt.path, paths, { self: false });
    if (parent) push(detail(sub, ' ', 'inside', nameOf(parent)));
    const o = open.get(wt.path);
    if (openText(o)) push(detail(sub, ' ', 'open', openText(o)));
    if (o.active.length) {
      push(wt.eligible ? detail(sub, '!', 'running', `${procText(o)}: still running here; the clean does not wait for it`)
        : detail(sub, ' ', 'running', procText(o)));
    }
  };
  const worktreeTips = new Map();
  const wtTip = (wt) => {
    target = targetToken({ path: wt.path, ...(decisions.includes(wt) ? { archive: true } : {}) });
    if (worktreeTips.has(wt.path)) return worktreeTips.get(wt.path).message;
    const local = git?.(wt.path, ['rev-list', '--count', 'HEAD', '--not', '--remotes']);
    const facts = { ...parsed, terminals, unpushed: Number(local) || 0, now };
    const available = rowAction(wt, facts);
    const action = available.kind === 'resume' ? rowAction(wt, { ...facts, context: contextFor(wt.path) }) : available;
    const o = open.get(wt.path);
    const kinds = [...new Set(wt.blockers.filter((b) => b.kind !== 'rest').map((b) => KEPT_WORDS[b.kind] ?? b.kind))];
    const message = tipOf([
      `📁 ${short(wt.path)}${wt.branch ? `  ·  ${wt.branch}` : '  ·  no branch (detached HEAD)'}`,
      wt.eligible ? 'Eligible: c removes it with its branch, after a fresh fetch and judgement.' : `Kept: ${kinds.join(', ')}.`,
      wt.eligible && wt.note && `Its session goes first: ${wt.note}. The conversation stays resumable (claude --resume, codex resume).`,
      openText(o) && `Open: ${openText(o)}. Tabs and shells never keep a worktree.`,
      o.active.length && (wt.eligible ? `Still running here: ${procText(o)}. A warning only: the clean removes the folder anyway, so stop it first if it matters.`
        : `Running here: ${procText(o)}.`),
      wt.branch && `Open it: wt ${wt.branch}`,
      action.tip,
      decisions.includes(wt) && "a archives the files and commits, then removes this worktree; its branch stays.",
    ]);
    worktreeTips.set(wt.path, { message, action });
    return message;
  };

  const textField = value => String(value || '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
  const pairTarget = r => targetToken({ pair: identity(r) });
  const pairKeys = r => [r.enter && `enter ${r.enter}`, r.stop && 'x stop', r.remove && 'd remove'].filter(Boolean).join(' · ');
  const rank = r => r.attention || ['failed', 'crashed', 'silent'].includes(r.state) ? 0 : r.live ? 1 : 2;
  push(bold('WORKTREES AND AGENTS'));
  for (const source of new Set(parsed.unavailable)) push(yellow(`! unavailable: ${textField(source)}`));
  for (const r of pairs.sort((a, b) => rank(a) - rank(b))) {
    const label = [r.provider, r.mode, r.mode !== 'worktree' && r.id, r.unit, r.run && `under ${r.run}`].filter(Boolean).join(' ');
    const state = r.attention ? yellow(`! ${r.state} · needs you`) : rank(r) === 0 ? yellow(`! ${r.state}`) : textField(r.state);
    const location = r.path ? basename(r.path) : 'worktree unknown';
    let keys = pairKeys(r);
    if (r.worktree) {
      tip = wtTip(r.worktree);
      keys = r.worktree.eligible ? 'c clean' : worktreeTips.get(r.path).action.kind === 'resume' ? 'r resume' : '';
    } else {
      target = pairTarget(r);
      const report = ['background', 'headless'].includes(r.mode) ? `Last activity: ${textField(r.reported) || 'unknown'}` : '';
      tip = tipOf([textField(label), textField(r.path), textField(r.tasks.join(' ')), textField(r.detail), report, keys]);
    }
    push('  ' + [state, textField([r.provider, r.mode].filter(Boolean).join(' ')), textField(r.tasks.join(' ')), textField(location), keys, textField(r.run || r.id)].filter(Boolean).join(' · '));
  }
  target = ''; tip = ''; push('');
  tip = tipOf([
    'WORKTREES: map and clean up',
    'c cleans now: wt clean, with a fresh fetch and judgement (never this snapshot), then the view reloads. a explicitly archives the selected decision row.',
    'n is the dry run (wt clean -n), enter locates a live agent, r resumes idle work, R starts fresh, a archives a decision row, ctrl-r reloads; esc, q or ← go back.',
  ]);
  for (const para of [
    'Clean up removes every worktree whose work has landed and that nothing holds: all its commits in '
      + `${trunkRef()}, nothing uncommitted, not locked, nothing nested inside, no live agent working there, and `
      + 'no agent mid-turn working there by path (an orchestrator\'s sub-agents, a session that cds in). Its branch goes too. '
      + 'A finished session sitting there is ended first, only once a merged PR carried the branch.',
    '✗ keeps a worktree, ! only warns, open tabs and shells never block. In the view: c clean now, n dry run. From a shell: wt clean, wt clean -n',
  ]) for (const l of wrap(para, W)) push(dim(l));

  for (const { source, why } of parsed.chainErrors) {
    tip = tipOf(['Chain nesting is incomplete; worktree holds are unchanged.', `${source}: ${why}`]);
    push(yellow(`! chain scan: ${source}: ${why}`));
  }

  const trunk = band(parsed, W);
  if (trunk.length) { tip = ''; push(''); for (const b of trunk) out.push(b); }

  const eligible = wts.filter((w) => w.eligible);
  tip = tipOf(['ELIGIBLE NOW', 'Landed, clean and held by nothing: c removes these with their branches.',
    '! is a warning only: a process still running there does not stop the clean.']);
  push('', section(`ELIGIBLE NOW (${eligible.length})`));
  if (!eligible.length) push(`  ${dim('nothing to clean up')}`);
  for (const wt of eligible) {
    tip = wtTip(wt);
    push(row(`  ${green('✓')} `, wt.branch || `${basename(wt.path)} (detached)`, wt));
    if (wt.note) push(detail('    ', ' ', 'session', wt.note));
    factLines(wt, '    ');
  }

  tip = 'Unheld work idle over seven days. a archives and removes the selected worktree; r resumes it.';
  target = '';
  push('', bold(`NEEDS A DECISION (${decisions.length})`));
  for (const wt of decisions) {
    tip = wtTip(wt);
    push(...decisionLines({ wts: [wt], holds }, now).slice(1));
  }

  // Group kept worktrees under the root of the agent that holds each most strongly.
  const kept = wts.filter((w) => !w.eligible && !decisions.includes(w));
  const branches = wts.map((w) => w.branch).filter(Boolean);
  const nodes = new Map();   // agent key -> {wts, kids}
  const node = (k) => { if (!nodes.has(k)) nodes.set(k, { wts: [], kids: new Set() }); return nodes.get(k); };
  const free = [];
  for (const wt of kept) {
    wt.holders = holders(wt, { agents, holds });
    if (!wt.holders.length) { free.push(wt); continue; }
    const k = wt.holders[0].key;
    node(k).wts.push(wt);
    for (let c = k, i = 0; agents.get(c)?.parent && agents.has(agents.get(c).parent) && i < 10; c = agents.get(c).parent, i++) node(agents.get(c).parent).kids.add(c);
  }
  const ahead = (wt) => Number(wt.blockers.find((b) => b.kind === 'unmerged')?.detail) || 0;
  const byStack = (x, y) => ahead(x) - ahead(y) || x.branch.localeCompare(y.branch);
  const latest = (k) => Math.max(0, ...nodes.get(k).wts.flatMap((w) => w.holders.map((h) => (['folder', 'child'].includes(h.how) ? now : h.at))),
    ...[...nodes.get(k).kids].map(latest));
  const agentTip = (a) => {
    target = a.gone ? '' : targetToken({ agent: a.key });
    return tipOf([`${agentLabel(a)}${a.status ? ` · ${STATUS[a.status] ?? a.status}` : ''}`,
    'The worktrees below are grouped under this agent: it runs there, or works there by path.',
    'A worktree it works in by path stays only while its turn runs; once the turn is done the line says "not blocking".',
    agentAction(a, { procs: parsed.procs, terminals }).tip]);
  };

  const drawWt = (wt, prefix, last, groupKey) => {
    tip = wtTip(wt);
    push(row(`${prefix}${last ? '└─ ' : '├─ '}`, wt.branch || `${basename(wt.path)} (detached)`, wt));
    const sub = `${prefix}${last ? '   ' : '│  '}`;
    if (wt.tasks.length) push(detail(sub, ' ', 'tasks', taskText(wt.tasks, W - visibleWidth(sub) - LABEL_W - 2)));
    for (const b of [...wt.blockers].sort((x, y) => FACT_ORDER.indexOf(x.kind) - FACT_ORDER.indexOf(y.kind))) {
      if (['agent', 'held', 'rest', 'nopr'].includes(b.kind)) {
        const h = wt.holders.find((x) => x.key === (['agent', 'nopr'].includes(b.kind) ? keyFromLabel(b.detail) : b.detail));
        if (h && b.kind === 'rest') { if (!h.blocking) push(detail(sub, ' ', 'agent', `${holdText(h, agents, groupKey, now)}; turn done, not blocking`)); }
        else if (b.kind === 'nopr') push(detail(sub, '✗', 'session', `${b.detail}: turn done, but no merged PR yet, so it stays`));
        else if (h) push(detail(sub, '✗', 'agent', holdText(h, agents, groupKey, now)));
      } else if (b.kind === 'job') push(detail(sub, '✗', 'agent', `Agent View job ${b.detail} works on its task`));
      else if (b.kind === 'unmerged') push(detail(sub, '✗', 'commits', commitsText(wt, { git, prs, others: branches }) ?? `${b.detail} not in ${trunkRef()}`));
      else if (b.kind === 'dirty') {
        const [mod, unt, matching, total, ...reason] = b.detail.split(' ');
        const counts = [Number(mod) && `${mod} uncommitted`, Number(unt) && `${unt} untracked`].filter(Boolean).join(', ');
        const proof = matching === undefined ? '' : `${matching}/${total} already on the base${reason.length ? ` (${reason.join(' ')})` : ''}`;
        push(detail(sub, '✗', 'files', [counts, proof].filter(Boolean).join('; ')));
      } else if (b.kind === 'locked') push(detail(sub, '✗', 'locked', b.detail || 'git worktree lock'));
      else if (b.kind === 'detached') push(detail(sub, '✗', 'branch', `detached HEAD: ${b.detail || 'no branch to judge'}`));
      else if (b.kind === 'nested') push(detail(sub, '✗', 'nested', `holds the worktree ${short(b.detail)}`));
      else push(detail(sub, '✗', b.kind, b.detail));
    }
    factLines(wt, sub);
  };
  const drawNode = (k, prefix) => {
    const n = nodes.get(k);
    const kids = [...n.kids].sort((x, y) => latest(y) - latest(x));
    const items = [...n.wts.sort(byStack).map((wt) => ({ wt })), ...kids.map((kid) => ({ kid }))];
    items.forEach((it, i) => {
      const last = i === items.length - 1;
      if (it.wt) drawWt(it.wt, prefix, last, k);
      else {
        tip = agentTip(agents.get(it.kid));
        push(`${prefix}${last ? '└─ ' : '├─ '}${agentHeading(agents.get(it.kid), now)}`);
        drawNode(it.kid, `${prefix}${last ? '   ' : '│  '}`);
      }
    });
  };

  const roots = [...nodes.keys()].filter((k) => !agents.get(k)?.parent || !agents.has(agents.get(k).parent)).sort((x, y) => latest(y) - latest(x) || x.localeCompare(y));
  target = '';
  tip = tipOf(['KEPT', 'Grouped under the live agent holding each one, then the ones no live agent holds. ✗ is what keeps it.',
    'Open Ghostty tabs and shells are plain facts: they never keep a worktree.']);
  push('', section(`KEPT (${kept.length})`));
  if (!kept.length) push(`  ${dim('nothing kept')}`);
  for (const k of roots) {
    const a = agents.get(k);
    tip = agentTip(a);
    push(agentHeading(a, now));
    if (a.helpers.length) push(detail('│  ', ' ', 'subagents', a.helpers.join(', ')));
    drawNode(k, '');
    push('');
  }
  if (free.length) {
    target = '';
    tip = tipOf(['no live agent', 'Kept for what their lines say: commits, files, a lock, a nested worktree or a detached HEAD.']);
    push(`${BADGE.none} ${dim('no live agent')}`);
    free.sort(byStack).forEach((wt, i) => drawWt(wt, '', i === free.length - 1, null));
    push('');
  }
  // Orphaned folders: listed apart, never judged, counted or removed by clean-up; d (wt drop) removes one.
  const { orphans } = parsed;
  if (orphans.length) {
    tip = tipOf(['ORPHANED', `A folder whose registration in the main checkout is gone (the checkout was cloned again, or its .git/worktrees entry deleted): ${ORPHAN_REASON}.`,
      'Clean-up never removes one, attended or not. d on its row removes it after asking; from a shell: orbit wt drop <path>.']);
    target = '';
    if (out.at(-1)?.line !== '') push('');
    push(bold(`ORPHANED (${orphans.length})`));
    for (const o of orphans) {
      target = targetToken({ path: o.path, orphan: true });
      tip = tipOf([`📁 ${short(o.path)}  ·  orphaned worktree folder`, `Its ${ORPHAN_REASON}: nothing here proves it is safe to delete.`,
        'Clean-up never removes it. d removes it (asks first; refused while a process or a live agent is in it): orbit wt drop ' + short(o.path)]);
      push(`  ${yellow('?')} ${bold(basename(o.path))}  ${dim(short(o.path))}`);
      push(detail('    ', ' ', 'orphaned', ORPHAN_REASON));
    }
    push('');
  }
  // Permanent spaces: never removed, so never "kept" and never a blocker list.
  if (spaces.length) {
    target = '';
    tip = tipOf(['PERMANENT', `The brainstorm space: never judged and never removed; reset to ${trunkRef()} on every open.`]);
    if (out.at(-1)?.line !== '') push('');
    push(bold(`PERMANENT (${spaces.length})`));
    for (const sp of spaces) {
      const sessions = [...agents.values()].filter((a) => a.cwd === sp.path).length;
      push(`  💡 ${bold(`${sp.name} space`)}  ${dim(short(sp.path))}`);
      push(detail('     ', ' ', 'status', `permanent, never cleaned up; reset to ${trunkRef()} on every open${sp.sha ? ` (now ${sp.sha})` : ''}`));
      if (sessions) push(detail('     ', ' ', 'sessions', `${sessions} open, read-only`));
    }
    push('');
  }
  const grouped = kept.length - free.length;
  tip = ''; target = '';
  push(dim(`${eligible.length} eligible · ${kept.length + decisions.length} kept${decisions.length ? ` · ${decisions.length} need a decision` : ''}${kept.length ? `: ${grouped} under ${roots.length} agent${roots.length === 1 ? '' : 's'}, ${free.length} under no live agent` : ''}${orphans.length ? ` · ${orphans.length} orphaned` : ''}${spaces.length ? ` · ${spaces.length} permanent` : ''}`));
  return out.map((o) => (tips ? `${o.tip}${actions && !o.target ? `\\n${rowAction(null).tip}` : ''}\t${fit(o.line, W)}${actions ? `\t${o.target || '_'}` : ''}` : fit(o.line, W))).join('\n');
}

const defaultGit = (cwd, args) => {
  const r = spawnSync('git', ['--no-optional-locks', '--git-dir', join(cwd, '.git'), '--work-tree', cwd, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout : null;
};

if (isMain(import.meta.url)) {
  const env = process.env;
  const text = readFileSync(0, 'utf8');
  if (process.argv.includes('--decision-count')) {
    console.log(needsDecision(parse(text)).length);
  } else if (process.argv.includes('--decisions')) {
    const parsed = parse(text);
    console.log([...decisionLines(parsed), ...orphanLines(parsed)].join('\n'));
  } else if (process.argv.includes('--pair-action')) {
    const [action, token] = process.argv.slice(3);
    const wanted = JSON.parse(Buffer.from(token, 'base64url')).pair;
    const r = agentRows(parse(text)).find(row => JSON.stringify(identity(row)) === JSON.stringify(wanted));
    const verb = action === 'goto' ? r?.enter : action === 'stop' && r?.stop ? 'stop' : action === 'remove' && r?.remove ? 'remove' : '';
    if (!verb) { console.error('This session or action is unavailable. Refresh WORKTREES.'); process.exitCode = 1; }
    else console.log([verb, r.provider, r.id, r.path, r.key || '', r.stopPid || '', r.run || ''].join('\x1f'));
  } else if (process.argv.includes('--holder')) {
    const dir = process.argv[process.argv.indexOf('--holder') + 1];
    process.stdout.write(`${rowAction({ path: dir, blockers: [] }, parse(text)).agent?.key || ''}\n`);
  } else if (process.argv.includes('--band')) {
    const width = Number(env.FZF_PREVIEW_COLUMNS || env.COLUMNS) || 100;
    const rows = band(parse(text), width).map((b) => fit(b.line, Math.max(60, width)));
    if (rows.length) process.stdout.write(`${rows.join('\n')}\n`);
  } else {
    let prs = null;
    try { prs = JSON.parse(readFileSync(env.OPS_PRS_FILE ?? '', 'utf8')); } catch { /* no gh, or not yet fetched */ }
    const width = Number(env.OPS_VIEW_WIDTH || env.FZF_PREVIEW_COLUMNS || env.COLUMNS) || 100;
    const parsed = parse(text);
    process.stdout.write(`${render({ text, width, prs, git: defaultGit, tips: env.OPS_VIEW_TIPS === '1', self: env.OPS_VIEW_SELF ?? '',
      actions: env.OPS_VIEW_ACTIONS === '1', terminals: savedTerminals(parsed.procs, env),
      contextFor: dir => { try { return worktreeContext(dir, { withAge: true, main: parsed.main?.path, admin: defaultGit(dir, ['rev-parse', '--absolute-git-dir'])?.trim() }); } catch { return { source: 'task' }; } } })}\n`);
  }
}
