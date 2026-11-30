#!/usr/bin/env node
// tab_status.mjs: live agent state in Ghostty tab titles (docs/OPS-MENU.md).
//
// agents.zsh starts one watcher per claude/codex launch, in the background, just before the agent:
//
//   node tab_status.mjs watch --tool claude|codex --shell <shell pid> --cwd <worktree>
//        --badge 🟠 --label 'T-XXXXXXXXXXXX slug' --exit-file <path> [--pid <agent pid>] [--term <id>]
//        [--tty <the agent shell's terminal device>] [--agent-label <AGENT_LABEL>]
//        [--role claude|codex|ops] (persistent role title; requires --term)
//        [--landing-file <status json> --landing-worktree <seedling backlog worktree>]
//   node tab_status.mjs title --role claude|codex|ops [--state exited]
//
// It pins the Ghostty terminal it was launched from (by id, so it retitles that tab even after focus
// moves), finds the agent among the shell's descendants, polls the agent's own session record and
// retitles the tab "<badge> <state> <label>" on every change, with no keypress. When the agent exits,
// agents.zsh writes its exit code to --exit-file and the watcher shows done or failed, then exits.
//
// Session sources (overridable, so tests/ops-ui.test.mjs runs against fake ones):
//   claude  OPS_CLAUDE_SESSIONS (~/.claude/sessions)/<pid>.json, Claude Code's per-process registry:
//           status busy = working, waiting (a permission prompt or question) = waiting, idle = idle
//   codex   the session's root rollout (OPS_CODEX_SESSIONS, ~/.codex/sessions): among the rollouts the
//           codex process holds open (lsof), else the newest one whose session_meta cwd is this
//           worktree, written since launch under YYYY/MM/DD/ or held open by the shared Codex
//           app-server daemon (Codex 0.157+ runs a plain interactive codex on it, so the TUI process
//           holds no rollout itself; a resumed session's older file is found there); sub-agent
//           rollouts (same cwd, their own turns) never count. task_started = working, task_complete / turn_aborted = done,
//           an unanswered request_user_input call = waiting, and so is a turn that completes on a
//           question (its last message's last line ends in "?"): Codex offers request_user_input
//           only in Plan mode, so in Default mode a question ending the turn is how it asks
//
// OPS_TAB_POLL_MS sets the poll interval (default 2000).
//
// Mint tabs: in a worktree on a chore/mint-* branch, done becomes not landed while
// the branch, or its working tree, adds a docs/backlog/t-*.md file origin/staging does not have and
// the branch has no merged pull request (stranded_tasks.mjs, mintLanding and mintPr). Once the agent
// has exited, the watcher stays until the task lands, the tab's shell exits or another agent starts
// there. OPS_TAB_LANDING_MS sets how often that is re-checked (default 30000; gh is asked at most then).
// Seedling tabs: the launcher passes their landing record and backlog worktree explicitly, independently of
// the read-only sandbox cwd. After agent exit, landing shows 📤 landing…, merge-queued shows 📤 merge queued ·
// PR #N, and failed shows 📤 not landed. Local records refresh at OPS_TAB_POLL_MS; queued PRs are checked at
// OPS_TAB_LANDING_MS. Merged shows done and uses the existing merged cue once. Unchanged shows exited;
// missing, unreadable, malformed or stale records fall back to the existing exit/not-landed detector.
//
// Spoken cues (NF-MVFZLFHGDP7F): on a change to waiting, to idle after a turn, or to exited, failed or merged, the
// watcher rings one BEL on the tab's terminal device (--tty; Ghostty's bell-features flash the tab) and says
// "<name> needs your input", "has finished", "has failed" or "has been merged" (cueFor, spokenName), one cue at a
// time across every watcher (a lock under the Orbit state folder). No speech while the tab is the focused terminal
// of Ghostty's front window, with OPS_TAB_SPEAK=off, or with no speaker program (OPS_TAB_SPEAKER, default say;
// OPS_TAB_VOICE picks its -v voice); the bell rings anyway. A tab that is no mint, on a branch with an upstream
// whose pull request is open, keeps asking gh at most every OPS_TAB_LANDING_MS once its agent is idle or has exited,
// and says merged once when it merges.
import { isMain } from '../lib/is-main.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, constants, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { TYPES } from './backlog_cli.mjs';
import { mintLanding, mintPr } from './stranded_tasks.mjs';

export const GLYPH = { working: '⏳', waiting: '🔴 ✋', done: '✅', idle: '○ idle', interrupted: '⏸ interrupted', exited: '○ exited', failed: '✗', notlanded: '📤' };
const ROLE_TITLE = { claude: '🟠 Claude', codex: '🟣 Codex', ops: '🟢 Ops' };
const ROLE_GLYPH = { ...GLYPH, idle: '', exited: '↩' };

/** Optional role selects a persistent title with a suffix; omitted preserves task identity/outcomes. */
export function titleFor({ badge, label, state, note, role }) {
  if (role !== undefined) {
    if (!Object.hasOwn(ROLE_TITLE, role)) throw new TypeError(`unknown tab role: ${role}`);
    if (role === 'ops') return ROLE_TITLE.ops;
    return [ROLE_TITLE[role], ROLE_GLYPH[state], note].filter(Boolean).join(' ');
  }
  return [badge, GLYPH[state], note, label].filter(Boolean).join(' ');
}

const CODES = Object.keys(TYPES).join('|');
const TASK_BRANCH = new RegExp(`^(?:[^/]+/)?(?:${CODES})-[0-9a-z]{12}(?:-(.*))?$`, 'i');
const LEADING_CODE = new RegExp(`^(?:${CODES})-[0-9a-z]{12}(?:\\s+|$)`, 'i');
const words = (text) => text.replace(/[-_/.]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * A tab's speakable name, never a task code: a label a launch set (AGENT_LABEL: a brainstorm topic) without its
 * badge or leading code; "main checkout"; a task branch's whole slug; any other branch's words after its first /,
 * without dates or runs of 4 or more digits; else the tool's name.
 */
export function spokenName({ branch = '', label = '', main = false, tool = '' } = {}) {
  const fallback = tool ? tool[0].toUpperCase() + tool.slice(1) : 'this tab';
  const said = String(label ?? '').replace(/^[^\p{L}\p{N}]+/u, '').replace(LEADING_CODE, '').trim();
  if (said) return said;
  if (main) return 'main checkout';
  const b = String(branch ?? '');
  const task = b.match(TASK_BRANCH);
  if (task) return words(task[1] ?? '') || fallback;
  const rest = b.includes('/') ? b.slice(b.indexOf('/') + 1) : b;
  return words(rest.replace(/\d{4}-\d{2}-\d{2}/g, ' ').replace(/\d{4,}/g, ' ')) || fallback;
}

/**
 * The sentence for a change from previous to next, or null: waiting (or idle once the agent was seen working) needs
 * your input; exited (code 0) has finished; failed has failed; merged has been merged. The first state seen after
 * launch, a repeat, working and interrupted (the operator's own Ctrl-C) say nothing.
 */
export function cueFor({ previous, next, seenWorking, name }) {
  if (!previous || !next || previous === next) return null;
  if (next === 'waiting' || (next === 'idle' && seenWorking)) return `${name} needs your input`;
  return { exited: `${name} has finished`, failed: `${name} has failed`, merged: `${name} has been merged` }[next] ?? null;
}

/** The lock every watcher's speech takes, so cues from several tabs follow one another: under the Orbit state folder. */
export const speechLockDir = (env = process.env) => join(env.ORBIT_STATE_DIR || join(env.HOME || homedir(), '.cache', 'orbit'), 'tab-speech.lock');

// Only ESRCH proves an owner has ended; an unqueryable pid is not proof.
const ended = (pid) => { try { process.kill(pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; } };

/**
 * Run fn holding the speech lock (a folder: mkdir is atomic across processes). A lock whose owner has died, or one
 * older than staleMs, is taken over; one still busy after waitMs is given up, and fn does not run.
 */
export async function withSpeechLock(dir, fn, { waitMs = 60_000, staleMs = 60_000 } = {}) {
  try { mkdirSync(dirname(dir), { recursive: true }); } catch { return; }
  for (const end = Date.now() + waitMs; ;) {
    try { mkdirSync(dir); break; } catch (e) {
      if (e.code !== 'EEXIST') return;
      let owner = null, age = 0;
      try { owner = JSON.parse(readFileSync(join(dir, 'owner'), 'utf8')); } catch { /* not written yet */ }
      try { age = Date.now() - statSync(dir).mtimeMs; } catch { continue; }
      if ((owner && ended(owner.pid)) || age > staleMs) { rmSync(dir, { recursive: true, force: true }); continue; }
      if (Date.now() > end) return;
      await sleep(50);
    }
  }
  try { writeFileSync(join(dir, 'owner'), JSON.stringify({ pid: process.pid })); await fn(); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

/** One BEL on the tab's terminal device (appended, never created): Ghostty's bell-features flash that tab. */
export function ringBell(tty) {
  if (!tty) return;
  try {
    const fd = openSync(tty, constants.O_WRONLY | constants.O_APPEND);
    try { writeSync(fd, '\x07'); } finally { closeSync(fd); }
  } catch { /* no terminal to ring */ }
}

/** Run the speaker with argv to its end; a missing or failing speaker is silence, never an error in the tab. */
const runSpeaker = (speaker) => (argv) => new Promise((done) => {
  let child;
  try { child = spawn(speaker, argv, { stdio: 'ignore' }); } catch { done(); return; }
  child.on('error', () => done());
  child.on('exit', () => done());
});

/** The tab's spoken name, from its folder: the branch checked out there, and whether it is the main checkout. */
export function nameFor({ cwd, label, tool }) {
  const git = (...a) => spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8' });
  const branch = (git('branch', '--show-current').stdout ?? '').trim();
  const common = (git('rev-parse', '--path-format=absolute', '--git-common-dir').stdout ?? '').trim();
  return spokenName({ branch, label, main: Boolean(common) && same(dirname(common), cwd), tool });
}

/** True when a message's last non-blank line is a question (closing quotes, brackets or markup allowed). */
export function endsOnQuestion(text) {
  const last = String(text ?? '').trimEnd().split('\n').pop() ?? '';
  return /\?["'”’)\]*_`]*$/.test(last.trim());
}

/**
 * A mint tab's landing, from mintLanding and mintPr: null when the tab is no mint or its task has
 * landed (on origin/staging, or the branch's pull request merged); otherwise the not-landed note,
 * naming an open pull request.
 */
export function landingNote(landing, pr) {
  if (!landing || !landing.tasks.length || pr?.state === 'MERGED') return null;
  return pr?.state === 'OPEN' ? `not landed · PR #${pr.number}` : 'not landed';
}

/** A version-1 seedling landing record -> title fields; invalid records preserve the ordinary fallback. */
export function seedlingLandingTitle(record, pr = null) {
  if (!record || record.version !== 1 || !['landing', 'merge-queued', 'merged', 'failed', 'unchanged', 'declined', 'proposed'].includes(record.state)) return null;
  if (record.pr !== null && (!Number.isSafeInteger(record.pr) || record.pr <= 0)) return null;
  if (['merge-queued', 'merged', 'proposed'].includes(record.state) && record.pr === null) return null;
  if (record.state === 'merged' || (record.pr && pr?.number === record.pr && pr.state === 'MERGED')) return { state: 'done' };
  if (record.state === 'unchanged') return { state: 'exited' };
  const note = record.state === 'landing' ? 'landing…'
    : record.state === 'merge-queued' ? (pr?.number === record.pr && pr.state === 'CLOSED' ? 'not landed' : `merge queued · PR #${record.pr}`)
    : record.state === 'proposed' ? `not landed · PR #${record.pr}` : 'not landed';
  return { state: 'notlanded', note };
}

/** Exit code to final state: 0 and 130 (Ctrl-C to quit) are done, anything else failed. */
export const finalState = (code, presentation = false) => presentation
  ? (code === 0 ? 'exited' : code === 130 ? 'interrupted' : 'failed')
  : (code === 0 || code === 130 ? 'done' : 'failed');

/** Claude Code's registry record for one process -> working | waiting | idle | null. */
export function claudeStatus(text) {
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  return { busy: 'working', waiting: 'waiting', idle: 'idle' }[d?.status] ?? null;
}

/**
 * The end of a Codex rollout -> working | waiting | done | null. whole = the text is the entire
 * file; otherwise its first line may be cut. A long turn can push its task_started out of the
 * tail, so a tail with no turn event is still working; a whole file without one has had no turn.
 */
export function codexStatus(text, { whole, presentation = false }) {
  const lines = text.split('\n');
  if (!whole) lines.shift();
  let last = null;
  const asks = new Set();
  for (const line of lines) {
    if (!line.trim()) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    const p = d.payload ?? {};
    if (d.type === 'event_msg' && p.type === 'task_started') last = 'working';
    else if (d.type === 'event_msg' && p.type === 'task_complete') { last = endsOnQuestion(p.last_agent_message) ? 'asked' : 'done'; asks.clear(); }
    else if (d.type === 'event_msg' && p.type === 'turn_aborted') { last = presentation ? 'interrupted' : 'done'; asks.clear(); }
    else if (d.type === 'response_item' && p.type === 'function_call' && p.name === 'request_user_input') asks.add(p.call_id);
    else if (d.type === 'response_item' && p.type === 'function_call_output') asks.delete(p.call_id);
  }
  if (last === null && !whole) last = 'working';
  if (last === 'asked') return 'waiting';
  if (presentation && last === 'done') return 'idle';
  return last === 'working' && asks.size ? 'waiting' : last;
}

/** Every process's `pid ppid comm` row, from ps: findAgent's input. */
export function processTree() {
  // findAgent matches only ASCII names. In C, ps escapes other names' bytes, so a Unicode line separator in one
  // (which `.` in the row pattern does not match) cannot drop its row.
  return spawnSync('ps', ['-axo', 'pid=,ppid=,comm='], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } }).stdout ?? '';
}

/** The pid of the first descendant of shellPid whose command is tool, from `ps -axo pid=,ppid=,comm=`. */
export function findAgent(psText, shellPid, tool) {
  const kids = new Map();
  const comm = new Map();
  for (const line of psText.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
    if (!m) continue;
    const [pid, ppid] = [Number(m[1]), Number(m[2])];
    comm.set(pid, basename(m[3].trim()));
    kids.set(ppid, [...(kids.get(ppid) ?? []), pid]);
  }
  const queue = [...(kids.get(shellPid) ?? [])];
  for (let i = 0; i < queue.length && i < 500; i++) {
    if (comm.get(queue[i]) === tool) return queue[i];
    queue.push(...(kids.get(queue[i]) ?? []));
  }
  return null;
}

const pad = (n) => String(n).padStart(2, '0');
const dayDir = (t) => { const d = new Date(t); return join(String(d.getFullYear()), pad(d.getMonth() + 1), pad(d.getDate())); };

function readSlice(file, fromEnd) {
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size;
    const len = Math.min(size, fromEnd);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, size - len);
    return { text: buf.toString('utf8'), whole: len === size };
  } finally { closeSync(fd); }
}

function readHead(file, bytes) {
  const fd = openSync(file, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    return buf.toString('utf8', 0, readSync(fd, buf, 0, bytes, 0));
  } finally { closeSync(fd); }
}

const same = (a, b) => { if (a === b) return true; try { return realpathSync(a) === realpathSync(b); } catch { return false; } };

/** A rollout's session_meta: its cwd and whether it is a sub-agent thread; null until written. */
export function rolloutMeta(head) {
  const m = head.match(/"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (!m) return null;
  return { cwd: JSON.parse(`"${m[1]}"`), subagent: /"parent_thread_id"|"source"\s*:\s*\{\s*"subagent"/.test(head) };
}

/**
 * The session's root rollout, or null. open = rollout paths the codex process holds open (exact,
 * and covers a resumed session's older file); without them, the newest rollout under root written
 * since `since` (ms), or among `shared`, the ones the app-server daemon holds open (live threads of
 * every session it hosts, so any age: a resumed daemon session's older file). Either way only a
 * root thread in cwd counts: a Codex session's sub-agents write their own rollouts, with the same
 * cwd and their own turns.
 */
export function findCodexRollout({ root, cwd, since, now = Date.now(), cwdOf = new Map(), open = [], shared = [] }) {
  const live = new Set(open.length ? [] : shared.filter((f) => f.startsWith(`${root}/`)));   // never outside root
  const days = [...new Set([dayDir(since - 86_400_000), dayDir(since), dayDir(now)])];
  const files = open.length ? open : [...new Set([...days.flatMap((day) => {
    try { return readdirSync(join(root, day)).filter((n) => /^rollout-.*\.jsonl$/.test(n)).map((n) => join(root, day, n)); } catch { return []; }
  }), ...live])];
  let best = null;
  for (const file of files) {
    const st = statSync(file, { throwIfNoEntry: false });
    if (!st || (!open.length && !live.has(file) && st.mtimeMs < since - 2000) || (best && st.mtimeMs <= best.mtimeMs)) continue;
    if (!cwdOf.has(file)) {
      let meta = null;
      try { meta = rolloutMeta(readHead(file, 16_384)); } catch { /* gone */ }
      if (!meta) continue;   // session_meta not written yet: look again next poll
      cwdOf.set(file, meta);
    }
    const meta = cwdOf.get(file);
    if (!meta.subagent && same(meta.cwd, cwd)) best = { file, mtimeMs: st.mtimeMs };
  }
  return best?.file ?? null;
}

/** Rollout files a process holds open, from lsof (empty when there are none or lsof fails). */
export function openRollouts(pid) {
  // C escapes non-ASCII names; match the path's own bytes, including U+2028 within an LF-delimited row.
  const utf8 = process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8';
  const r = spawnSync('lsof', ['-p', String(pid), '-Fn'], { encoding: 'utf8', env: { ...process.env, LC_ALL: utf8 } });
  return (r.stdout ?? '').split('\n').filter((l) => /^n.*\/rollout-[^/]*\.jsonl$/s.test(l)).map((l) => l.slice(1));
}

/**
 * True for a process of the shared Codex app-server daemon (`codex app-server ...`, Codex 0.157+).
 * It hosts every daemon-backed session: it holds their rollouts open and runs their tools and MCP
 * servers, while the interactive `codex` process is only the terminal UI. It is not an agent itself.
 */
export function isCodexDaemon(args) {
  const [cmd, sub] = String(args ?? '').trim().split(/\s+/);
  return basename(cmd ?? '') === 'codex' && sub === 'app-server';
}

/** Rollouts the app-server daemon processes hold open, from `ps -axo pid=,args=` text (in C, as processTree) and lsof. */
export function daemonRollouts({ ps = () => spawnSync('ps', ['-axo', 'pid=,args='], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } }).stdout ?? '', lsof = openRollouts } = {}) {
  return ps().split('\n').flatMap((line) => {
    const m = line.trim().match(/^(\d+)\s+(.*)$/);
    return m && isCodexDaemon(m[2]) ? lsof(Number(m[1])) : [];
  });
}

/** The agent's raw state from its session source, or null when there is nothing to read yet. */
export function agentStatus({ tool, pid, cwd, since, sources, cwdOf, open, shared, presentation = false }) {
  try {
    if (tool === 'claude') return claudeStatus(readFileSync(join(sources.claude, `${pid}.json`), 'utf8'));
    const file = findCodexRollout({ root: sources.codex, cwd, since, cwdOf, open, shared });
    if (!file) return null;
    const { text, whole } = readSlice(file, 65_536);
    return codexStatus(text, { whole, presentation });
  } catch { return null; }
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readExit(file) {
  try {
    const text = readFileSync(file, 'utf8').trim();
    if (!/^\d+$/.test(text)) return null;
    try { unlinkSync(file); } catch { /* already gone */ }
    return Number(text);
  } catch { return null; }
}

const ghostty = {
  focusedTerminal() {
    const r = spawnSync('osascript', ['-e', 'tell application "Ghostty" to get id of focused terminal of selected tab of front window'], { encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() || null : null;
  },
  /** Ghostty's front-window focused terminal, read as focusedTerminal does. */
  focused() { return ghostty.focusedTerminal(); },
  setTitle(term, title) {
    spawnSync('osascript', ['-e', 'on run argv',
      '-e', 'tell application "Ghostty" to perform action ("set_tab_title:" & item 2 of argv) on terminal id (item 1 of argv)',
      '-e', 'end run', term, title], { stdio: 'ignore' });
  },
};

/**
 * Poll until the agent exits. Titles change only when the shown title changes; idle shows done
 * only once a turn has been seen (a fresh session waiting for its first prompt shows no state). In
 * a mint worktree, done is not landed until the task lands, and after the agent exits the watcher
 * keeps checking until it does (or the shell exits, or another agent starts in the tab).
 */
export async function watch(o, deps = {}) {
  let shared = false, observed = null, subscription = null, watchedPid = o.pid ?? null;
  const controller = new AbortController();
  // Injected test/provider boundaries keep their existing deterministic readers.
  if (!Object.keys(deps).length) {
    const { harnessSnapshot } = await import('../lib/backlog-state.mjs');
    await new Promise(resolve => {
      let first = true;
      subscription = harnessSnapshot(o.cwd, { signal: controller.signal, onSnapshot: value => {
        shared = true; observed = value;
        if (first) { first = false; resolve(); }
      } }).catch(error => {
        // Unsupported runtimes and an explicit opt-out retain bounded native reads.
        shared = !/monitoring unavailable/.test(error.message); observed = null; resolve();
      }).finally(resolve);
    });
  }
  const sharedProcesses = () => (observed?.state === 'fresh' ? observed.processes ?? [] : [])
    .map(p => `${p.pid} ${p.ppid} ${String(p.args).split(/\s+/)[0]}`).join('\n');
  const {

    setTitle = ghostty.setTitle, lsof = openRollouts, daemon = daemonRollouts, landing = mintLanding, pr = mintPr, ps = () => shared ? sharedProcesses() : processTree(),
    focused = ghostty.focused, speak = runSpeaker(o.speech?.speaker || 'say'), name = () => nameFor({ cwd: o.cwd, label: o.agentLabel, tool: o.tool }),
  } = deps;
  // Explicit role views belong to a known deck terminal, never a guessed focused tab.
  const term = o.term ?? (o.role ? null : ghostty.focusedTerminal());
  if (!term) { controller.abort(); return; }
  // Cues: one at a time, in order, without holding up the polling (a cue may wait for another tab's to end).
  const speech = o.speech ?? { on: false };
  let cues = Promise.resolve(), last = null, seenWorking = false, spoken;
  const cue = (state) => {
    const sentence = cueFor({ previous: last, next: state, seenWorking, name: spoken ??= name() });
    last = state;
    if (!sentence) return;
    if (shared) {
      const source = observed?.observations?.find(a => a.process?.pid === watchedPid && a.harness === o.tool);
      const key = source?.transitionId ? `${source.transitionId}:${state}` : null;
      cues = cues.then(async () => {
        if (!key) return;
        const { request } = await import('../lib/backlog-state.mjs');
        if (!(await request({ command: 'cue', key }, { timeout: 1000 })).claimed) return;
        ringBell(o.tty);
        if (speech.on && focused() !== term) await withSpeechLock(speech.lockDir ?? speechLockDir(), () => speak([...(speech.voice ? ['-v', speech.voice] : []), sentence]));
      }).catch(() => {});
      return;
    }
    ringBell(o.tty);
    if (!speech.on) return;
    cues = cues.then(async () => {
      if (focused() === term) return;   // the operator is looking at it
      await withSpeechLock(speech.lockDir ?? speechLockDir(), () => speak([...(speech.voice ? ['-v', speech.voice] : []), sentence]));
    }).catch(() => {});
  };
  try { return await follow(); } finally { controller.abort(); await subscription; await cues; }

  async function follow() {
    const cwdOf = new Map();
    let pid = o.pid ?? null;
    let shown = null;
    let seen = false;
    let open = [];
    let sharedRollouts = [];  // codex: and, when it holds none (a daemon-backed session), the daemon's
    let openAt = 0;   // which rollouts the process holds open, re-read every 15 s (a /new thread)
    let mint;         // undefined until first asked; then the last note (null = no mint, or landed)
    let mintAt = 0;
    let settled = false;   // no mint here, or its task has landed: nothing left to check
    let isMint = false;
    const landingEvery = o.landingMs ?? 30_000;
    // The mint note, re-checked at most every landingEvery ms (git each time, gh only while a task is unlanded).
    const notLanded = () => {
      if (o.role) return null;   // a persistent view is not the task in its current directory
      if (settled || (mint !== undefined && Date.now() - mintAt < landingEvery)) return mint ?? null;
      mintAt = Date.now();
      const l = landing(o.cwd);
      isMint = Boolean(l);
      mint = l && l.tasks.length ? landingNote(l, pr(o.cwd, l.branch)) : null;
      settled = mint === null;   // a landed task does not un-land, and a tab does not turn into a mint
      return mint;
    };
    const show = (state) => {
      if (!state) return;
      const eligible = ['done', 'idle', 'exited', 'interrupted'].includes(state);
      const note = eligible ? notLanded() : null;
      const final = note ? 'notlanded' : eligible && isMint ? 'done' : state;
      const title = titleFor({ badge: o.badge, label: o.label, state: final, note, role: o.role });
      if (title === shown) return;
      shown = title;
      setTitle(term, title);
    };
    // The sandbox is not the backlog worktree. Read the launcher's explicit address on every local poll,
    // including the handoff gap before the host writes its first record. Git/gh retain the slower cadence.
    const untilSeedlingLanded = async (state) => {
      if (o.role || !o.landingFile || !o.landingWorktree) return false;
      let checkedAt = 0, fallback, wasUnlanded = false, pull = null, branch, previousRecordState;
      for (;;) {
        let record = null;
        try {
          const value = JSON.parse(readFileSync(o.landingFile, 'utf8'));
          if (value?.worktree === o.landingWorktree && Date.parse(value.updatedAt) >= o.since && seedlingLandingTitle(value)) record = value;
        } catch { /* missing, unreadable or malformed: the NOT LANDED detector remains available */ }
        const query = record ? ['merge-queued', 'proposed'].includes(record.state) : true;
        if (query && (!checkedAt || Date.now() - checkedAt >= landingEvery)) {
          checkedAt = Date.now();
          if (record) {
            branch ??= (spawnSync('git', ['-C', o.landingWorktree, 'branch', '--show-current'], { encoding: 'utf8' }).stdout ?? '').trim();
            pull = branch ? pr(o.landingWorktree, branch) : null;
          } else {
            const l = landing(o.landingWorktree);
            pull = l?.tasks.length ? pr(o.landingWorktree, l.branch) : null;
            fallback = landingNote(l, pull);
            wasUnlanded ||= Boolean(fallback);
          }
        }
        const fields = record ? seedlingLandingTitle(record, pull)
          : fallback ? { state: 'notlanded', note: fallback } : { state: fallback === null && wasUnlanded ? 'done' : state };
        const title = titleFor({ badge: o.badge, label: o.label, ...fields });
        if (title !== shown) { shown = title; setTitle(term, title); }
        if (fields.state === 'done') { mergedCue(); return true; }
        if (record?.state === 'unchanged') { cue(state); return true; }
        // Even an empty fallback may precede the host's first record (for example, edits to existing tasks).
        // Keep the ordinary exit title while waiting; only an explicit unchanged record completes that handoff.
        if (!record && fallback === null) cue(state);
        // Do not announce "has finished" while the host still has work to do.
        if (record?.state !== previousRecordState) {
          if (record) cue(record.state);
          previousRecordState = record?.state;
        }
        await sleep(o.pollMs);
        if (!alive(o.shell)) return true;
        const next = findAgent(ps(), o.shell, o.tool);
        if (next && next !== pid) return true;
      }
    };
    // After the agent exits: hold a not-landed title until the task lands, then show done.
    const untilLanded = async (state) => {
      if (await untilSeedlingLanded(state)) return;
      cue(state);
      show(state);
      while (['done', 'idle', 'exited', 'interrupted'].includes(state) && mint) {
        await sleep(Math.min(landingEvery, 60_000));
        if (!alive(o.shell)) return;
        const next = findAgent(ps(), o.shell, o.tool);
        if (next && next !== pid) return;   // a new session in this tab has its own watcher
        show(state);
      }
      await untilMerged(state);
    };
    // The merged watch, for a tab that is no mint: only a branch with an upstream can have a pull request, so no
    // other tab ever asks gh. gh is asked at most every landingEvery ms.
    let upstream, prAt = 0, prOpen = false, merged = false;
    const pushedBranch = () => {
      if (upstream !== undefined) return upstream;
      const git = (...a) => spawnSync('git', ['-C', o.cwd, ...a], { encoding: 'utf8' });
      const branch = (git('branch', '--show-current').stdout ?? '').trim();
      upstream = branch && git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}').status === 0 ? branch : null;
      return upstream;
    };
    const prState = () => { prAt = Date.now(); const p = pr(o.cwd, upstream); if (p?.state === 'OPEN') prOpen = true; return p?.state ?? null; };
    const mergedCue = () => { merged = true; cue('merged'); };
    // While the agent sits idle: a pull request seen open that merges is cued then, once.
    const mergedWhileLive = () => {
      if (merged || isMint || mint === undefined || Date.now() - prAt < landingEvery || !pushedBranch()) return;
      if (prState() === 'MERGED' && prOpen) mergedCue();
    };
    // After the agent has exited (or a done/idle end): keep watching an open pull request until it merges, closes, the
    // tab's shell exits or another agent starts in the tab.
    const untilMerged = async (state) => {
      if (o.role || merged || isMint || !['done', 'idle', 'exited'].includes(state) || !pushedBranch()) return;
      const first = prState();
      if (first === 'MERGED' && prOpen) return mergedCue();
      if (first !== 'OPEN') return;
      for (;;) {
        await sleep(landingEvery);
        if (!alive(o.shell)) return;
        const next = findAgent(ps(), o.shell, o.tool);
        if (next && next !== pid) return;
        const now = prState();
        if (now === 'MERGED') return mergedCue();
        if (now !== 'OPEN') return;
      }
    };
    const findBy = Date.now() + 60_000;
    for (;;) {
      let code = readExit(o.exitFile);
      if (code === null && pid && !alive(pid)) {   // gone: give agents.zsh a moment to write the code
        for (let i = 0; i < 20 && code === null; i++) { await sleep(Math.min(o.pollMs, 150)); code = readExit(o.exitFile); }
        if (code === null) return;
      }
      if (code !== null) return untilLanded(finalState(code, true));
      if (!alive(o.shell)) return;
      // Stop looking after a minute (no live state then), but keep waiting for the exit code.
      if (!pid && Date.now() < findBy) pid = findAgent(ps(), o.shell, o.tool);
      if (!shared && o.tool === 'codex' && pid && Date.now() - openAt > 15_000) {
        open = lsof(pid);
        sharedRollouts = open.length ? [] : daemon();
        openAt = Date.now();
      }
      watchedPid = pid;
      const observation = observed?.state === 'fresh' && Date.now() - observed.observedAt <= 10000
        ? observed.observations?.find(a => a.harness === o.tool && a.process?.pid === pid) : null;
      const raw = shared ? observation?.presentationActivity || null : pid ? agentStatus({ ...o, pid, cwdOf, open, shared: sharedRollouts, presentation: true }) : null;
      if (['working', 'waiting', 'interrupted'].includes(raw) || (o.tool === 'codex' && raw === 'idle')) seen = true;
      const st = raw === 'idle' ? (seen || o.role ? 'idle' : null) : raw;
      if (st && st !== last) cue(st);
      if (raw === 'working') seenWorking = true;
      if (st === 'idle') mergedWhileLive();
      show(st);
      await sleep(o.pollMs);
    }
  }
}

export function sourcesFromEnv(env = process.env) {
  return {
    claude: env.OPS_CLAUDE_SESSIONS || join(homedir(), '.claude', 'sessions'),
    codex: env.OPS_CODEX_SESSIONS || join(homedir(), '.codex', 'sessions'),
  };
}

if (isMain(import.meta.url)) {
  const { positionals, values: v } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(['tool', 'shell', 'cwd', 'badge', 'label', 'exit-file', 'pid', 'term', 'tty', 'agent-label', 'role', 'state', 'landing-file', 'landing-worktree'].map((k) => [k, { type: 'string' }])),
  });
  if (v.role !== undefined && !Object.hasOwn(ROLE_TITLE, v.role)) {
    process.stderr.write('tab role must be claude, codex or ops\n');
    process.exit(2);
  }
  if (positionals[0] === 'title') {
    process.stdout.write(`${titleFor({ ...v })}\n`);
    process.exit(0);
  }
  if (positionals[0] !== 'watch' || !['claude', 'codex'].includes(v.tool) || !v.shell || !v.cwd || !v['exit-file']) {
    process.stderr.write('usage: tab_status.mjs watch --tool claude|codex --shell <pid> --cwd <dir> --exit-file <path> [--badge B] [--label L] [--pid N] [--term ID] [--role claude|codex|ops]\n       tab_status.mjs title [--role claude|codex|ops] [--state STATE]\n');
    process.exit(2);
  }
  await watch({
    tool: v.tool, shell: Number(v.shell), cwd: v.cwd, badge: v.badge ?? '', label: v.label ?? '', role: v.role,
    exitFile: v['exit-file'], pid: v.pid ? Number(v.pid) : undefined, term: v.term,
    landingFile: v['landing-file'], landingWorktree: v['landing-worktree'],
    since: Date.now(), pollMs: Number(process.env.OPS_TAB_POLL_MS) || 2000, sources: sourcesFromEnv(),
    landingMs: Number(process.env.OPS_TAB_LANDING_MS) || 30_000,
    tty: v.tty, agentLabel: v['agent-label'] ?? '',
    speech: { on: process.env.OPS_TAB_SPEAK !== 'off', speaker: process.env.OPS_TAB_SPEAKER || 'say', voice: process.env.OPS_TAB_VOICE || '', lockDir: speechLockDir() },
  });
}
