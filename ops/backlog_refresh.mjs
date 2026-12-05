#!/usr/bin/env node
// backlog_refresh.mjs: the refresh command for Orbit's built-in backlog (commands.refresh; docs/CONFIG.md), as
// backlog_mint.mjs is its mint command. Ops → REFRESH runs it in the project's main checkout:
//
//   node backlog_refresh.mjs --summary      the piles' counts and ids: REFRESH's pane text (commands.refreshSummary)
//   node backlog_refresh.mjs [--root <worktrees>] [--pick <id,id>] [--yes|--no] [--propose [--propose-model <m>]]
//
// The piles come from plain rules over the backlog CLI's rows (piles below): closable (IN_REVIEW, every
// criterion done), unblockable (BLOCKED, every dependency DONE, and a blocked_reason that is empty or names one of
// them) and unjudged (a row that may be stale but can't be judged, with its reasons; listed, never picked). Tasks
// held by an agent, worktree, live run or program are kept.
// The operator picks closable and unblockable rows (fzf, or
// --pick) and answers one confirmation (or --yes / --no). With no terminal and no --pick it prints the piles and
// changes nothing.
//
// Then it cuts chore/refresh-<YYYY-MM-DD> from fresh origin/<base> into <worktrees>/chore-refresh-<YYYY-MM-DD>
// (a second run the same day reuses that branch and worktree after fetching and fast-forwarding them to
// origin/<base>; it refuses, naming them, a worktree with uncommitted changes or a branch with a commit that is
// not on origin/<base>), re-scans the piles there and drops any picked row no longer in its pile, re-runs each
// closable row's criterion checks there and drops a row whose check fails, applies `<cli> done <id>` or
// `<cli> status <id> TODO`, runs `<cli> lint`, and commits only the task files it changed, by explicit path. Up to
// that commit the apply is all or nothing: a failure puts back every task file this run changed and says which
// rows and which step. On a yes it pushes, opens one pull request to the base branch and merges it once its checks
// pass; on a no it stops at the commit. A failure after the commit rolls nothing back and says what is left to do.
// The main checkout's branch is never touched.
//
// --propose adds the advisory proposal step (refresh_propose.mjs; docs/OPS-MENU.md, "The proposal step"): one model
// turn drafts summaries, first criteria and depends_on edges, code drops what could deadlock or lands on a closing row
// and scores the rest by checks it can run, and a second picker offers each as a card, nothing selected. The step
// writes nothing itself: an accepted proposal is written at apply, refused there when its row is also picked to close,
// re-judged against the fresh ledger and kept only if the backlog lint still passes. A failed model call is reported
// and REFRESH carries on with the plain piles.
import { reason } from '../lib/child-reason.mjs';
export { reason } from '../lib/child-reason.mjs';
import { paint, glyphs } from './style.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadProject } from '../plugin/lib/config.mjs';
import { cutDayWorktree, today } from './unblock.mjs';
import { agentPhrase, batchPhrase, inFlightTag, parseLive } from './backlog_view.mjs';
import { batchRunsDir, scanBatchClaims } from './batch_claims.mjs';
import { checkTimeoutErrors } from '../lib/check-timeout.mjs';
import { missingNodeTestFiles } from './acceptance_evidence.mjs';
import { hasValidExpectedExit } from './readiness.mjs';
import { checkFreezes, describeFreeze } from '../lib/freeze.mjs';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { resolvePath } from '../plugin/lib/installed.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { claudeDrafter, hasSummary, pathIn, pickerItems, propose, readOnlyRunner, refuseClosing, stillHolds, writeProposal } from './refresh_propose.mjs';

const OPS_DIR = fileURLToPath(new URL('.', import.meta.url));

export const REASON = {
  summary: 'no summary body',
  criteria: 'no acceptance criteria',
  check: 'a criterion with no check command',
  dependency: 'a dependency it cannot find',
  waitsElsewhere: 'a blocked reason that names none of its dependencies',
};

/** Whether a blocked reason names one of the row's dependency ids (as a whole id, not a longer id's prefix). */
const namesDependency = (reason, deps) => {
  const text = typeof reason === 'string' ? reason : '';
  return deps.some((id) => new RegExp(`(^|[^A-Z0-9-])${String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Z0-9-]|$)`).test(text));
};

/** BACKLOG's holder precedence and liveness rules; a branch alone holds no work in progress. */
function heldReason(id, live) {
  if (!live) return null;
  let tag = inFlightTag(id, live);
  // The day's reused refresh worktree carries ids from its own close-out messages, including dropped picks.
  // That association alone is ours; an agent there, another worktree or a run still holds the task.
  if (tag.kind === 'worktree' && live.refreshBranch && live.worktrees.some((w) => w.path === tag.worktree && w.branch === live.refreshBranch)) {
    tag = inFlightTag(id, { ...live, worktrees: live.worktrees.filter((w) => w.branch !== live.refreshBranch) });
  }
  if (tag.kind === 'agent') return `held by agent ${agentPhrase(tag)}`;
  if (tag.kind === 'worktree') return `held by worktree ${tag.worktree}`;
  if (tag.kind === 'batch') return `held by run ${tag.run} (${batchPhrase(tag)})`;
  return null;
}

/**
 * Sort a ledger's open rows (the shape backlog_view.mjs loadLedger reads: rows from list --json, blockers from
 * blockers --json) into { closable, unblockable, unjudged, kept }. Held rows go to kept with their holder.
 * A dependency counts as DONE when it is neither an
 * open row nor an unmet edge in blockers, which is how the CLI reports an archived DONE task; an edge in state
 * unknown is a task it cannot find. A row that may be stale but can't be judged goes to unjudged with its
 * reasons; a row plainly not stale (an IN_REVIEW row with a criterion not done, a BLOCKED row waiting on an
 * open or closed-unfinished task, or one held by no dependency at all, which only /unblock can answer) and
 * every other open row is in no pile. A BLOCKED row whose dependencies are all found is offered only when its
 * blocked_reason is empty or names one of them; a reason that waits on anything else is unjudged.
 */
export function piles(ledger, live = ledger?.live) {
  const out = { closable: [], unblockable: [], unjudged: [], kept: [] };
  const edges = new Map();   // row id -> its unmet dependency edges
  for (const b of ledger?.blockers ?? []) for (const r of b?.reasons ?? []) for (const e of r?.edges ?? []) edges.set(b.id, [...(edges.get(b.id) ?? []), e]);
  for (const r of ledger?.rows ?? []) {
    const entry = { id: r.id, title: r.title ?? '' };
    const held = heldReason(r.id, live);
    if (held) { out.kept.push({ ...entry, reasons: [held] }); continue; }
    const reasons = hasSummary(r) ? [] : [REASON.summary];
    if (r.status === 'IN_REVIEW') {
      const acs = Array.isArray(r.acceptance_criteria) ? r.acceptance_criteria : [];
      if (acs.some((a) => a?.done !== true)) continue;
      if (!acs.length) reasons.push(REASON.criteria);
      if (acs.some((a) => typeof a?.check?.command !== 'string' || !a.check.command.trim())) reasons.push(REASON.check);
      out[reasons.length ? 'unjudged' : 'closable'].push(reasons.length ? { ...entry, reasons } : entry);
    } else if (r.status === 'BLOCKED' && !Object.hasOwn(r, 'waits_for')) {
      const deps = Array.isArray(r.depends_on) ? r.depends_on : [];
      const unmet = edges.get(r.id) ?? [];
      if (!deps.length || unmet.some((e) => e.state !== 'unknown')) continue;
      if (unmet.length) reasons.push(`${REASON.dependency} (${unmet.map((e) => e.id).join(', ')})`);
      // Dependencies alone do not unblock a row: a reason that waits on anything else (a CI run, a decision) is
      // a judgement REFRESH cannot make, so the row is listed and never picked.
      else if (r.blocked_reason && !namesDependency(r.blocked_reason, deps)) reasons.push(REASON.waitsElsewhere);
      out[reasons.length ? 'unjudged' : 'unblockable'].push(reasons.length ? { ...entry, reasons } : entry);
    }
  }
  return out;
}

/** The piles as REFRESH's pane text: each pile's count and its ids (an unjudged id with its reasons). */
export function summaryText(p) {
  const line = (label, rows, what) => [`${label} · ${rows.length}${rows.length ? `  ${what}` : ''}`, ...rows.map((r) => `  ${r.id}  ${r.title}${r.reasons ? `\n      ${r.reasons.join('; ')}` : ''}`)];
  return [
    ...line('closable', p.closable, '(IN_REVIEW, every criterion done: done)'),
    ...line('unblockable', p.unblockable, '(BLOCKED, every dependency DONE: status TODO)'),
    ...line('unjudged', p.unjudged, '(never picked)'),
    ...line('kept', p.kept, '(held; never picked)'),
  ].join('\n');
}

// ── The command ──

const run = (cmd, args, cwd, opts = {}) => spawnSync(cmd, args, { cwd, encoding: 'utf8', ...opts });
/** A command on one line, for a failure's message: an argument of several lines (a commit or PR body) keeps its first. */
const shown = (...words) => words.map((w) => { const [first, ...rest] = String(w).split('\n'); return rest.length ? `${first}…` : first; }).join(' ');
const git = (cwd, ...args) => {
  const r = run('git', ['-C', cwd, ...args]);
  if (r.error || r.status !== 0) throw new Error(`${shown('git', ...args)}: ${reason(r)}`);
  return r.stdout.trim();
};
const say = (s) => process.stderr.write(`${s}\n`);
const phase = (n, label) => say(`\n${paint('1', `${glyphs.phase} ${n} of 4 · ${label}`)}`);
/** What the Ops completion toast names as the result (progress.sh's ops_result). */
const result = (text) => { if (process.env.OPS_RESULT_FILE) try { writeFileSync(process.env.OPS_RESULT_FILE, `${text}\n`); } catch { /* the toast is optional */ } };

/** Run the project's backlog CLI in a checkout; a --json command answers its data. */
function cli(checkout, backlog, ...args) {
  // A ledger can exceed spawnSync's stdout buffer. Let the child write its answer directly to a file.
  const dir = mkdtempSync(join(tmpdir(), 'orbit-refresh-cli-'));
  let r;
  try {
    const file = join(dir, 'answer');
    const fd = openSync(file, 'wx', 0o600);
    try { r = run(join(checkout, backlog.cli), args, checkout, { stdio: ['ignore', fd, 'pipe'] }); }
    finally { closeSync(fd); }
    r.stdout = readFileSync(file, 'utf8');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (r.error || r.status !== 0) throw new Error(`${shown(backlog.cli, ...args)}: ${reason(r)}`);
  if (!args.includes('--json')) return r.stdout;
  const j = JSON.parse(r.stdout);
  if (j?.ok === false) throw new Error(`${backlog.cli} ${args.join(' ')}: ${j.error ?? 'failed'}`);
  return j.data;
}

/** Read BACKLOG's raw gather and batch claims, without marks or stranded queries. */
function scanLive(main, refreshBranch) {
  const r = run('zsh', ['-f', '-c',
    'source "$1/agents.zsh" || exit; trap \'rm -rf -- "$_OPS_PR_CACHE"\' EXIT; _orbit_load "$2" || exit; _backlog_live_records',
    'refresh-live', OPS_DIR, main], main, { stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.error || r.status !== 0) throw new Error(`live backlog scan failed: ${reason(r)}`);
  const live = parseLive(r.stdout);
  live.refreshBranch = refreshBranch;
  const batch = scanBatchClaims(batchRunsDir(main), { root: main });
  // launch.lock is the shared launcher's directory sentinel, not an unreadable run.
  const batchErrors = Object.entries(batch.errors).filter(([id]) => id !== 'launch.lock');
  if (batchErrors.length) throw new Error(`batch holds unavailable: ${batchErrors.map(([id, why]) => `run ${id}: ${why}`).join('; ')}`);
  live.batch = batch.claims;
  return live;
}

/** The ledger of a checkout plus the main repository's live facts (also when checkout is REFRESH's worktree). */
export function scan(checkout, backlog, main = loadProject(checkout).main, refreshBranch = `chore/refresh-${today()}`) {
  const rows = cli(checkout, backlog, 'list', '--json');
  return { rows, blockers: cli(checkout, backlog, 'blockers', '--json'), live: scanLive(main, refreshBranch) };
}

/** How much of a check's output REFRESH keeps, and how many of its last lines a dropped row shows. */
const CHECK_TAIL_BYTES = 4096;
const CHECK_TAIL_LINES = 5;
/** How long an ended check's output may take to close before REFRESH stops reading it. */
const CHECK_DRAIN_MS = 2000;

// Install once, rather than once per check. Reject the active check so apply's catch can restore its task files;
// give those promise continuations one event-loop turn before retaining the conventional signal exit status.
const terminationStops = new Set();
let terminationInstalled = false, terminationCode = null;
function onTermination(stop) {
  if (!terminationInstalled) {
    terminationInstalled = true;
    for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
      process.on(signal, () => {
        if (terminationCode !== null) return;
        terminationCode = code;
        setImmediate(() => process.exit(code));
        for (const stop of terminationStops) stop(new Error(`interrupted by ${signal}`));
      });
    }
  }
  terminationStops.add(stop);
  return () => terminationStops.delete(stop);
}

/** The last CHECK_TAIL_BYTES of what a check wrote, as text, without the line that cut broke. */
const outputTail = (bytes) => (bytes.length > CHECK_TAIL_BYTES
  ? bytes.subarray(-CHECK_TAIL_BYTES).toString('utf8').replace(/^[^\n]*\n/, '')
  : bytes.toString('utf8'));

/**
 * why, followed by the last lines of a failed check's output tail, each on its own indented line, without colour
 * or control characters; why alone when the check wrote nothing.
 */
function withOutput(why, tail) {
  const lines = tail.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').split(/\r?\n|\r/)
    .map((l) => l.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').trimEnd()).filter((l) => l.trim());
  return lines.length ? `${why}; its output ended:\n${lines.slice(-CHECK_TAIL_LINES).map((l) => `      ${l}`).join('\n')}` : why;
}

/** Supervise a check in its own group, including shell-spawned descendants, with an optional deadline. */
function boundedCheck(command, cwd, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn('sh', ['-c', command], { cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); // safety-allow: selected task's criterion command, only during explicit REFRESH
    // The end of stdout and stderr, in the order they arrived: one byte past the tail, so outputTail sees a cut.
    let tail = Buffer.alloc(0);
    const keep = (chunk) => { tail = Buffer.concat([tail, chunk]).subarray(-(CHECK_TAIL_BYTES + 1)); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    let timedOut = false, killed = false;
    const kill = () => {
      if (killed || !child.pid) return;
      killed = true;
      try { process.kill(-child.pid, 'SIGKILL'); }
      catch (error) { if (error.code !== 'ESRCH') reject(error); }
    };
    const timer = timeoutMs === undefined ? undefined : setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    // The check is detached, so terminal signals must explicitly stop its group too.
    const offTermination = onTermination((error) => { cleanup(); reject(error); });
    process.once('exit', kill);
    const cleanup = () => {
      clearTimeout(timer);
      kill();
      process.removeListener('exit', kill);
      offTermination();
    };
    child.once('error', error => {
      cleanup();
      resolve({ status: null, error });
    });
    child.once('exit', (status, signal) => {
      // cleanup ends the group, so whatever the check started lets go of its output and 'close' follows the
      // last of it. A descendant that left the group could hold it open: stop reading after a short wait.
      clearTimeout(timer);
      kill();
      const drain = setTimeout(() => { child.stdout.destroy(); child.stderr.destroy(); }, CHECK_DRAIN_MS);
      child.once('close', () => {
        clearTimeout(drain);
        cleanup();
        resolve({ status, signal, timedOut, tail: outputTail(tail) });
      });
    });
  });
}

/** Run a closable row's criterion checks in the worktree: null when every one exits as expected, else why not. */
export async function failedCheck(row, cwd) {
  const errors = checkTimeoutErrors(row);
  for (const [i, a] of (row.acceptance_criteria ?? []).entries()) {
    if (a.check && !hasValidExpectedExit(a.check)) {
      errors.push(`${row.id} ${a.id ?? `#${i + 1}`}: expected_exit must be an integer from 0 to 255`);
    }
  }
  if (errors.length) return errors.join('; ');
  for (const a of row.acceptance_criteria ?? []) {
    const want = a.check.expected_exit ?? 0;
    say(`  ${row.id} ${a.id ?? ''}: ${a.check.command}`);
    // Omission keeps REFRESH's original unbounded execution policy.
    const r = await boundedCheck(a.check.command, cwd, a.check.timeout_s === undefined ? undefined : a.check.timeout_s * 1000);
    const tail = r.tail ?? '';
    if (r.timedOut) return withOutput(`${a.id ?? 'a criterion'}: \`${a.check.command}\` timed out after ${a.check.timeout_s} s`, tail);
    if (r.error) return `${a.id ?? 'a criterion'}: \`${a.check.command}\` failed: ${r.error.message}`;
    // Node can exit as expected after silently skipping a missing literal test operand.
    const missing = missingNodeTestFiles(a.check.command, cwd);
    if (missing.length) return `${a.id ?? 'a criterion'}: \`${a.check.command}\` node --test file operand does not exist: ${missing.join(', ')}`;
    if (r.status !== want) return withOutput(`${a.id ?? 'a criterion'}: \`${a.check.command}\` exited ${r.status ?? r.signal}, expected ${want}`, tail);
  }
  return null;
}

/** fzf's cancellation and no-match statuses mean no selection; every other failure is an error. */
function pickerOutput(r) {
  if (r.error) throw new Error(`fzf failed: ${r.error.message}`);
  if (r.status === 1 || r.status === 130) return '';
  if (r.status !== 0) throw new Error(`fzf exited ${r.status ?? r.signal}`);
  return r.stdout;
}

/**
 * The operator's pick from the closable and unblockable rows: fzf in multi mode through the shared Ops style
 * (fzf_style.sh's ops_fzf), every row selected to start with. null when fzf is missing; [] on esc.
 */
export function fzfPick(p) {
  if (spawnSync('sh', ['-c', 'command -v fzf'], { stdio: 'ignore' }).status !== 0) return null;
  const lines = [...p.closable.map((r) => `${r.id}\tclose\t${r.title}`), ...p.unblockable.map((r) => `${r.id}\tunblock\t${r.title}`)];
  const r = spawnSync('bash', ['-c', '. "$0" && ops_fzf "$@"', join(OPS_DIR, 'fzf_style.sh'),
    '--title', 'REFRESH', '--header', 'Every row starts selected: close (done) or unblock (status TODO). Unjudged and kept rows are not offered.',
    '--keys', 'enter apply the selected,esc cancel', '--mode', 'multi', '--', '--delimiter=\t', '--bind=load:select-all'],
  { input: `${lines.join('\n')}\n`, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] });
  return pickerOutput(r).split('\n').map((l) => l.split('\t')[0]).filter(Boolean);
}

/**
 * The operator's pick from the proposals: a second multi-select in which nothing starts selected, each line's card
 * (what the row is about, the change, its evidence, what accepting and rejecting do) in the preview. [] on esc.
 */
export function fzfProposals(items) {
  if (spawnSync('sh', ['-c', 'command -v fzf'], { stdio: 'ignore' }).status !== 0) return null;
  const dir = mkdtempSync(join(tmpdir(), 'orbit-refresh-cards-'));
  try {
    items.forEach((it, i) => writeFileSync(join(dir, String(i)), `${it.card}\n`));
    const r = spawnSync('bash', ['-c', '. "$0" && ops_fzf "$@"', join(OPS_DIR, 'fzf_style.sh'),
      '--title', 'REFRESH · proposals', '--header', 'Nothing starts selected: tab marks a proposal to accept. Best evidence first; each card says what it changes and what its checks found.',
      '--keys', 'enter accept the marked,esc accept none', '--mode', 'multi', '--size', 'wide', '--preview', `cat '${dir}'/{1}`,
      '--', '--delimiter=\t', '--with-nth=2..'],
    { input: `${items.map((it, i) => `${i}\t${it.line}`).join('\n')}\n`, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] });
    return pickerOutput(r).split('\n').filter(Boolean).map((l) => items[Number(l.split('\t')[0])]?.key).filter(Boolean);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Run the proposal step and say what it did; never throws, so REFRESH keeps its plain piles on any failure. */
async function draftProposals(p, ledger, first, model) {
  say(`proposal step: drafting with ${model ?? 'sonnet'} (advisory; it writes nothing)…`);
  const r = await propose({ ledger, piles: first, draft: claudeDrafter({ dir: p.main, ...(model ? { model } : {}) }), exists: pathIn(p.main), runCheck: readOnlyRunner(p.main) })
    .catch((e) => ({ ran: false, error: String(e?.message ?? e), proposals: [], dropped: [], over: [] }));
  if (r.error) say(`proposal step: ${r.error}; REFRESH carries on with the plain piles`);
  if (r.over.length) say(`proposal step: ${r.over.length} more row(s) not asked this run (cap reached): ${r.over.join(', ')}`);
  for (const d of r.dropped) say(`  proposal dropped ${d.key}: ${d.why}`);
  return r;
}

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try { return /^y(es)?$/i.test((await rl.question(question)).trim()); } finally { rl.close(); }
}

/** Run gh; throws on failure. */
function gh(cwd, ...args) {
  const r = run('gh', args, cwd);
  if (r.error || r.status !== 0) throw new Error(`${shown('gh', ...args)}: ${reason(r)}`);
  return r.stdout.trim();
}

/** Whether rel, a path relative to the checkout, sits under the backlog folder. */
const underBacklog = (rel, dir) => { const r = relative(dir, rel); return r !== '' && !r.startsWith('..') && !isAbsolute(r); };

/** The paths under dir that differ from HEAD in a checkout, staged or not, and the files git does not track there. */
function changedUnder(checkout, dir, untracked = 'all') {
  // Not git(): it trims, and a -z record can begin with the blank of an unstaged change.
  const r = run('git', ['-C', checkout, 'status', '--porcelain', '-z', `--untracked-files=${untracked}`, '--', dir]);
  if (r.error || r.status !== 0) throw new Error(`git status in ${checkout}: ${reason(r)}`);
  const tracked = [], created = [], fields = r.stdout.split('\0');
  for (let i = 0; i < fields.length; i++) {
    if (!fields[i]) continue;
    const xy = fields[i].slice(0, 2), path = fields[i].slice(3);
    if (xy === '??') { created.push(path); continue; }
    tracked.push(path);
    if (/[RC]/.test(xy)) tracked.push(fields[++i]);   // -z puts the path it was renamed from in the next field
  }
  return { tracked, created };
}
const listed = (paths) => `${paths.slice(0, 10).join(', ')}${paths.length > 10 ? ` and ${paths.length - 10} more` : ''}`;

/**
 * Undo this run's changes under the backlog folder of the day's worktree, before its commit: restore each tracked
 * path that differs from HEAD, staged or not, and remove the files this run created. The paths come from git, not
 * from the rows whose command returned, so a mutation that wrote its file and then failed is undone too. apply
 * proved the folder clean before its first change, so nothing here was written before this run.
 */
function rollBack(worktree, dir) {
  const { tracked, created } = changedUnder(worktree, dir);
  if (tracked.length) git(worktree, 'restore', '--source=HEAD', '--staged', '--worktree', '--', ...tracked);
  for (const f of created) rmSync(join(worktree, f), { force: true });
  // A staged file that HEAD does not have is one this run created too: the restore removed it.
  const gone = tracked.filter((f) => !existsSync(join(worktree, f)));
  return { restored: tracked.filter((f) => !gone.includes(f)), removed: [...gone, ...created] };
}

/**
 * The refresh itself, after the pick: cut the day's worktree or bring a reused one to fresh origin/<base>, re-scan,
 * re-check, apply, lint, commit, and on consent land it. picked is [{ id, pile }], each from the first scan's
 * closable or unblockable pile. proposals are the accepted proposals (refresh_propose.mjs): one on a row also picked
 * to close is refused, one the fresh ledger no longer supports or the backlog lint refuses is dropped, and the rest are
 * written into their task files. Up to the commit it is all or nothing: a failure rolls the task files back
 * (rollBack) and names the rows and the step. After the commit nothing is rolled back: a failure names the branch,
 * the commit, the pull request if one exists and what is left to do.
 * Returns { branch, worktree, applied: [{ id, to, files }], dropped: [{ id, why }], pr }.
 */
export async function apply({ project: p, root, picked, proposals = [], land, date = today() }) {
  const { main, base, backlog } = p;
  const { branch, worktree } = cutDayWorktree({ main, root, base, branch: `chore/refresh-${date}`, freshen: true });
  say(`worktree ${worktree} (${branch})`);
  // Git names what sits under an internal backlog symlink by its target, and will not stage through the alias, so
  // every path handed to Git is the canonical one, relative to the worktree; containedPath refuses an escaping link.
  const top = resolvePath(worktree);
  const inGit = (path) => relative(top, resolvePath(containedPath(worktree, path))).split(sep).join('/');
  const dir = inGit(backlog.dir);
  if (!dir) throw new Error(`${backlog.dir} resolves to the worktree itself, not a backlog folder in it: nothing applied`);
  // The clean record the rollback is measured against: after it, what differs under the backlog folder is this run's.
  const before = changedUnder(worktree, dir);
  if (before.tracked.length || before.created.length) throw new Error(`${worktree} has uncommitted changes under ${backlog.dir} (${listed([...before.tracked, ...before.created])}): nothing applied`);
  const dropped = [], applied = [];
  let step = `the re-scan in ${worktree}`, mutating = null, title, body;
  const rollbackFailure = (e) => {
    const attempted = [...applied, ...(mutating ? [mutating] : [])];
    let undone, left;
    try {
      undone = rollBack(worktree, dir);
      left = changedUnder(worktree, '.', 'normal');
    } catch (failed) {
      return new Error(`stopped at ${step}: ${e.message}\nThe rollback failed too (${failed.message}): ${attempted.length ? `${attempted.map((a) => a.id).join(', ')} may be applied but not committed` : 'task files may be changed'} in ${worktree}; look with git -C ${worktree} status`, { cause: e });
    }
    const touched = new Set([...undone.restored, ...undone.removed]);
    const rows = attempted.filter((a) => a.files.some((f) => touched.has(f))).map((a) => a.id);
    const did = [undone.restored.length ? `restored ${listed(undone.restored)}` : '', undone.removed.length ? `removed ${listed(undone.removed)}` : ''].filter(Boolean).join('; ');
    const what = touched.size ? `rolled back ${rows.length ? rows.join(', ') : 'the changed task files'} in ${worktree} (${did}), nothing committed` : `no task file had changed in ${worktree}`;
    const rest = [...left.tracked, ...left.created];
    const still = rest.length ? `; still uncommitted there, outside this rollback: ${listed(rest)}` : '';
    return new Error(`stopped at ${step}; ${what}${still}: ${e.message}`, { cause: e });
  };
  let interrupted = null;
  const offTermination = onTermination((error) => { interrupted = error; });
  // A bounded check rejects into the catch below. Keep a synchronous fallback until the commit in case a
  // signal arrives while another pre-commit operation owns the event loop.
  const rollbackOnExit = () => { if (interrupted) say(rollbackFailure(interrupted).message); };
  process.once('exit', rollbackOnExit);
  try {
    const ledger = scan(worktree, backlog, main, branch);
    const fresh = piles(ledger);
    const rowsById = new Map(ledger.rows.map((r) => [r.id, r]));
    const todo = [];
    for (const { id, pile } of picked) {
      if (fresh[pile].some((r) => r.id === id)) todo.push({ id, to: pile === 'closable' ? 'DONE' : 'TODO' });
      else dropped.push({ id, why: fresh.kept.find((r) => r.id === id)?.reasons.join('; ') ?? `no longer ${pile} on origin/${base}` });
    }
    const closing = todo.filter((t) => t.to === 'DONE');
    // Picked to close, whether or not the close then applies: its row gains no proposal in this run.
    const { keep, refused } = refuseClosing(proposals, picked.filter((x) => x.pile === 'closable').map((x) => x.id));
    dropped.push(...refused);
    if (closing.length && existsSync(join(worktree, 'package-lock.json'))) {
      say('npm ci (the checks need the dependencies)…');
      const r = run('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], worktree, { stdio: ['ignore', 'ignore', 'inherit'] });
      if (r.status !== 0) say('npm ci failed: the checks run without it');
    }
    let liveNow = ledger.live;
    let liveScannedAt = Date.now();
    const freshLive = (force = false) => {
      if (force || Date.now() - liveScannedAt > 5_000) {
        liveNow = scanLive(main, branch);
        liveScannedAt = Date.now();
      }
      return liveNow;
    };
    for (const t of todo) {
      const row = rowsById.get(t.id);
      let ranCheck = false;
      if (t.to === 'DONE') {
        step = `${t.id}'s criterion checks`;
        const why = await failedCheck(row, worktree);
        ranCheck = true;
        if (why) { dropped.push({ id: t.id, why }); continue; }
      }
      // Checks can take time: re-scan live holds after a check ran (or when >5s elapsed).
      step = `the live re-scan before ${t.id}`;
      const held = heldReason(t.id, freshLive(ranCheck));
      if (held) { dropped.push({ id: t.id, why: held }); continue; }
      const args = t.to === 'DONE' ? ['done', t.id] : ['status', t.id, 'TODO'];
      step = `${backlog.cli} ${args.join(' ')}`;
      mutating = { ...t, files: [row.file].filter(Boolean).map(inGit) };
      const r = cli(worktree, backlog, ...args, '--json');
      applied.push({ ...t, files: [row.file, r.file].filter(Boolean).map(inGit) });
      mutating = null;
    }
    // The rows as this run leaves them, so two accepted edges cannot close a cycle between them.
    const rowsNow = ledger.rows.map((r) => ({ ...r, depends_on: [...(r.depends_on ?? [])] }));
    for (const pr of keep) {
      step = `the proposal ${pr.key}`;
      const now = rowsNow.find((r) => r.id === pr.row);
      const stale = stillHolds(pr, rowsNow);
      if (stale) { dropped.push({ id: pr.key, why: stale }); continue; }
      const held = heldReason(pr.row, freshLive(false));
      if (held) { dropped.push({ id: pr.key, why: held }); continue; }
      const file = join(worktree, now.file);
      const was = readFileSync(file, 'utf8');
      let text;
      try { text = writeProposal(was, pr); } catch (e) { dropped.push({ id: pr.key, why: e.message }); continue; }
      const written = [inGit(now.file)];
      mutating = { id: pr.key, files: written };
      writeFileSync(file, text);
      try { cli(worktree, backlog, 'lint'); } catch (e) {
        writeFileSync(file, was);
        mutating = null;
        dropped.push({ id: pr.key, why: `the backlog lint refused it: ${e.message.split('\n').slice(0, 2).join(' ')}` });
        continue;
      }
      mutating = null;
      if (pr.kind === 'edge') now.depends_on.push(pr.depends_on);
      if (pr.kind === 'summary') now.summary = pr.text;
      if (pr.kind === 'criteria') now.acceptance_criteria = pr.criteria;
      applied.push({ id: pr.key, to: 'proposal', proposal: pr, files: written });
    }
    for (const d of dropped) say(`  dropped ${d.id}: ${d.why}`);
    if (!applied.length) return { branch, worktree, applied, dropped, pr: null };

    step = `${backlog.cli} lint`;
    cli(worktree, backlog, 'lint');
    const files = [...new Set(applied.flatMap((a) => a.files))];
    step = 'the check that every changed file is a task file';
    for (const f of files) if (!underBacklog(f, dir)) throw new Error(`${f} is outside ${backlog.dir}: nothing committed`);
    step = 'git add';
    git(worktree, 'add', '-A', '--', ...files);
    const closed = applied.filter((a) => a.to === 'DONE').map((a) => a.id);
    const unblocked = applied.filter((a) => a.to === 'TODO').map((a) => a.id);
    const accepted = applied.filter((a) => a.to === 'proposal').map((a) => a.proposal);
    title = `Refresh the backlog: ${[closed.length ? `close ${closed.join(', ')}` : '', unblocked.length ? `unblock ${unblocked.join(', ')}` : '',
      accepted.length ? `accept ${accepted.length} proposal${accepted.length === 1 ? '' : 's'}` : ''].filter(Boolean).join('; ')}`;
    body = [
      ...closed.map((id) => `- ${id}: IN_REVIEW with every criterion done and its checks passing on origin/${base}: done`),
      ...unblocked.map((id) => `- ${id}: BLOCKED with every dependency DONE: status TODO`),
      ...accepted.map((pr) => `- ${pr.row}: accepted proposal: ${pr.kind === 'edge' ? `depends on ${pr.depends_on}` : pr.kind === 'summary' ? 'a summary' : `${pr.criteria.length} criteria (kind ${pr.kindName})`} (${pr.confidence.label})`),
      // The first line only: a failed check's output can name other tasks. A commit of task files alone claims only
      // the ids of the files it changes (_wt_tasks, BacklogIndex.associate), but its body is kept short all the same.
      ...dropped.map((d) => `- ${d.id} not applied: ${d.why.split('\n')[0]}`),
    ].join('\n');
    step = 'git commit';
    git(worktree, 'commit', '-q', '-m', `${title}\n\n${body}`, '--', ...files);
  } catch (e) {
    throw rollbackFailure(e);
  } finally {
    offTermination();
    process.removeListener('exit', rollbackOnExit);
  }
  if (!land) return { branch, worktree, applied, dropped, pr: null };

  // From the commit on there is no rollback: say where the commit is and what is left.
  const commit = git(worktree, 'rev-parse', '--short', 'HEAD');
  const lander = p.landing?.authority === 'lander';
  const landingHint = (pr) => lander ? `the lander lands ${pr} once its checks pass` : `merge ${pr} (gh pr merge ${pr} --merge)`;
  const afterOpen = lander ? 'the lander lands it once its checks pass' : 'merge it once its checks pass';
  let pr = null, todo;
  try {
    step = 'git push';
    todo = `push ${branch} (git -C ${worktree} push -u origin ${branch}), open a pull request to ${base}; ${afterOpen}`;
    git(worktree, 'push', '-q', '-u', 'origin', branch);
    step = 'gh pr create';
    todo = `open a pull request from ${branch}, which is pushed, to ${base}; ${afterOpen}`;
    const url = gh(worktree, 'pr', 'create', '--base', base, '--head', branch, '--title', title, '--body', `${body}\n\nA backlog-only close-out from Ops → REFRESH (ops/backlog_refresh.mjs).`);
    pr = url.split('\n').pop().trim();
    say(`opened ${pr}; waiting for its checks…`);
    step = 'gh pr checks';
    todo = `see why the checks of ${pr} failed; ${landingHint(pr)}`;
    // Once a minute, not gh's 10-second default: every session on the account draws on one GitHub API pool.
    gh(worktree, 'pr', 'checks', pr, '--watch', '--interval', '60', '--fail-fast');
    step = 'gh pr merge';
    todo = landingHint(pr);
    gh(worktree, 'pr', 'merge', pr, '--merge');
  } catch (e) {
    throw new Error(`${step} failed after the commit, so nothing was rolled back: ${commit} ("${title}") is on ${branch} in ${worktree}${pr ? `, pull request ${pr}` : ''}. ` +
      `Left to do: ${todo}. A same-day REFRESH refuses to reuse ${branch} until that commit is on origin/${base} or discarded. Cause: ${e.message}`, { cause: e });
  }
  return { branch, worktree, applied, dropped, pr };
}

async function main() {
  const { values: o } = parseArgs({ options: { automatic: { type: 'boolean' }, summary: { type: 'boolean' }, root: { type: 'string' }, pick: { type: 'string' }, yes: { type: 'boolean' }, no: { type: 'boolean' }, propose: { type: 'boolean' }, 'propose-model': { type: 'string' } } });
  const frozen = checkFreezes({ scope: 'refresh', project: mainCheckout(process.cwd()), mode: o.automatic ? 'automatic' : 'press' });
  if (!o.summary && frozen.blocked) throw new Error([...frozen.blocks.map(describeFreeze), ...frozen.notices].join('; '));
  const p = loadProject(process.cwd());
  if (!p.backlog?.cli) throw new Error("the project's Orbit config has no backlog (docs/CONFIG.md)");
  if (o.summary) { process.stdout.write(`${summaryText(piles(scan(p.main, p.backlog)))}\n`); return; }

  phase(1, 'scanning the backlog');
  const ledger = scan(p.main, p.backlog);
  const first = piles(ledger);
  const auditDir = join(git(p.main, 'rev-parse', '--path-format=absolute', '--git-common-dir'), 'orbit');
  mkdirSync(auditDir, { recursive: true });
  const audit = join(auditDir, 'refresh-audit.jsonl');
  const findings = Object.fromEntries(Object.entries(first).map(([name, rows]) => [name, { count: rows.length, ids: rows.map(r => r.id) }]));
  appendFileSync(audit, JSON.stringify({ at: new Date().toISOString(), piles: findings }) + '\n', { mode: 0o600 });
  say(`audit recorded in ${audit}`);
  process.stdout.write(`${summaryText(first)}\n`);
  const drafted = o.propose ? await draftProposals(p, ledger, first, o['propose-model']) : null;
  const items = pickerItems(ledger, first, drafted, { branch: `chore/refresh-${today()}` });
  const judgement = items.filter((i) => i.group === 'judgement');
  if (o.propose) process.stdout.write(`proposals · ${judgement.length}${judgement.length ? '  (needs your judgement; none applied unless picked)' : ''}\n${judgement.map((i) => `\n${i.card}\n`).join('')}`);
  const offered = new Map(items.map((i) => [i.key.toUpperCase(), i]));
  if (!offered.size) { result('nothing to refresh'); return; }

  phase(2, 'picking rows');
  const tty = process.stdin.isTTY && process.stderr.isTTY;
  let picked;
  if (o.pick != null) picked = o.pick.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  else if (!tty) { say('no terminal to pick on: nothing changed'); result('nothing changed (no terminal)'); return; }
  else {
    // The mechanical group first, every row selected (one keypress accepts them all); then the proposals, none selected.
    picked = first.closable.length || first.unblockable.length ? fzfPick(first) : [];
    const accepted = picked != null && judgement.length ? fzfProposals(judgement) : [];
    picked = picked == null || accepted == null ? null : [...picked, ...accepted].map((k) => k.toUpperCase());
  }
  if (picked == null) throw new Error('fzf is not installed: pick with --pick <id,id>');
  const stray = picked.filter((id) => !offered.has(id));
  if (stray.length) say(`not closable or unblockable${o.propose ? ' or a proposal' : ''}, so not picked: ${stray.join(', ')}`);
  picked = picked.filter((id) => offered.has(id));
  if (!picked.length) { say('nothing picked: nothing changed'); result('nothing picked'); return; }
  const pickedItems = picked.map((k) => offered.get(k));
  const rows = pickedItems.filter((i) => i.group === 'mechanical').map((i) => ({ id: i.key, pile: i.action === 'close' ? 'closable' : 'unblockable' }));
  const proposals = pickedItems.filter((i) => i.group === 'judgement').map((i) => i.proposal);

  phase(3, 'confirming');
  if (first.kept.length) say(['kept (never applied):', ...first.kept.map((r) => `  ${r.id}: ${r.reasons.join('; ')}`)].join('\n'));
  let land;
  if (o.yes || o.no) land = !!o.yes && !o.no;
  else if (!tty) { say('no terminal to confirm on (pass --yes or --no): nothing changed'); result('nothing changed (no terminal)'); return; }
  else {
    say(`picked: ${pickedItems.map((i) => i.key).join(', ')}`);
    land = await ask(`They are applied and committed on chore/refresh-${today()}. Then push, open a backlog-only PR to ${p.base} and merge it once its checks pass? (no: stop at the commit; ctrl-c: change nothing) [y/N] `);
  }

  phase(4, 'applying');
  const r = await apply({ project: p, root: resolve(o.root ?? p.worktrees), picked: rows, proposals, land });
  const did = `${r.applied.length} applied, ${r.dropped.length} dropped`;
  if (!r.applied.length) { say('nothing applied: nothing committed'); result(`nothing applied (${r.dropped.length} dropped)`); return; }
  if (r.pr) { say(`merged ${r.pr}`); result(`${did} · merged ${r.pr}`); }
  else { say(`committed on ${r.branch} in ${r.worktree}; not pushed. A second REFRESH today is refused until that commit is on origin/${p.base} or discarded`); result(`${did} · committed on ${r.branch}, not pushed`); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    const message = String(e?.message || e);
    process.stderr.write(`refresh: ${message}\n`);
    // The toast takes one line, and reads a tab in it as `outcome<TAB>result` (ops_menu.zsh _ops_run).
    const line = message.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).find(Boolean);
    result(`failed: ${line ?? 'no reason given'}`);
    if (terminationCode === null) process.exit(1);
  });
}
