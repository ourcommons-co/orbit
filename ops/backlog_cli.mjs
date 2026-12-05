#!/usr/bin/env node
// backlog_cli.mjs: Orbit's built-in backlog, one Markdown file per task (docs/CONFIG.md, "The built-in backlog").
//
// A project with no backlog system of its own names this as its backlog CLI (backlog.cli; a project whose
// CLI must live in its own tree points a two-line shim at $ORBIT_OPS/backlog_cli.mjs). It answers the
// backlog CLI contract the Ops layer reads (list, blockers, unblockers, show), and adds the writes an agent
// or the mint command makes (new, status, type, kind, ac, route, done, lint), and the blocker map (map; backlog_map.mjs).
// Everything else in a task, its summary, criteria and dependencies, is edited in the file itself.
//
// A task is <backlog dir>/<type>-<12 lower-case letters or digits>.md, and stays at that path for life: `status` is
// the lifecycle, and a close (DONE, WONTFIX) sets it without moving the file. <backlog dir>/archive/ is frozen
// history, the closed tasks that older closes moved there; nothing is added to it, and reopening one moves it out
// (docs/superpowers/specs/2026-11-lifecycle-as-a-field.md). Its id starts with a work type code from TYPES (AR architecture, DB data or schema,
// BF bug fix or remediation, NF new feature, EN enhancement, CH chore, tooling or CI, DO docs, RS research,
// decision or spike, T untyped, which every older id is). An id never changes, so the optional `type` field holds
// the code too and can be corrected later; the field wins. YAML front matter holds the fields, the body below it
// is the summary:
//
//   ---
//   id: BF-MG3K9Z2A7QXD
//   title: Short imperative title
//   type: BF                # optional: one of the TYPES codes; absent, the id's prefix
//   status: TODO            # TODO IN_PROGRESS IN_REVIEW BLOCKED DEFERRED | DONE WONTFIX
//   owner: agent            # agent, either, or the operator (backlog.operator)
//   stream: implement       # implement, plan, needs_operator, ... (the BACKLOG view's lenses)
//   points: 2
//   depends_on: []          # task ids that must be DONE first (initiative-closure also accepts WONTFIX)
//   blocked_reason: null
//   kind: bugfix            # the task's kind: templates/kinds/<kind>.md (docs/TEMPLATES.md); required once it has
//                           # criteria, and its required tags must each be covered by a criterion with a check
//   route: { class: ops, detail: "access: CI billing is off" }   # optional: why it waits on the operator, and
//                           # who can answer: product, ops or irreversible (ROUTE_CLASSES); `route` sets it
//   unblock: { kind: decision, effort: hard }   # optional: what clearing it takes, when others wait on it
//                           # kind decision, signoff, pick_option, build or external; effort easy or hard; either
//                           # half left out is inferred (backlog_map.mjs)
//   spec:                   # required for dispatch under backlog.requireSpec: the typed spec (task-spec.mjs; docs/TEMPLATES.md, "The typed spec block")
//     inputs: [{ kind: path, ref: ops/x.mjs }, { kind: interface, ref: "orbit y", from: T-MW4MLL4CUE1K }]   # kind path,
//                           # interface, fixture or doc; from: the task in depends_on that produces it
//     outputs: [{ kind: path, ref: ops/z.mjs, ac: [AC1], contract: docs/Z.md#check }]   # ac: the criteria that prove it
//     effects: { writes: [ops/z*.mjs], changes: [cli-surface] }   # changes: surfaces in templates/capabilities.yaml
//     capabilities: { required: [node-tests], tier_hint: standard }   # required: ids in templates/capabilities.yaml;
//                           # tier_hint: cheap, standard or frontier, a hint and never a decision
//     consequence: low      # the router's scale, low or high (lib/router/eligibility.mjs)
//   created: 2026-10-05
//   origin: { by: agent, program: 2026-10-11-2, run: 2026-10-11-2-tooling-0-1, unit: 4 }   # who minted it, stamped
//                           # by new and the mint command: { by: operator }, or an agent in a batch run (originOf)
//                           # seedling mint: { by: operator, via: seedling, note: <path>, session?: <recorded id> }
//                           # a drain's agent (ORBIT_DRAIN_ID, drain.mjs): { by: agent, via: drain, drain: <drain id> }
//   actuals: { run: 2026-10-11-2-tooling-0-1, unit: 3, model: claude-opus-5-5, harness: claude, pr: 168, cost_usd: 3.1,
//              cycle_minutes: 41, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }   # optional, one
//                           # line: what the unit that closed it cost, took and came to, written by done from the run
//                           # and program logs (actualsOf); a field they cannot give is left out (absent means unknown)
//                           # Ops/headless instead: { session: <uuid, or Mirror's 32-hex id>, harness: claude|codex|mirror, model?, cost_usd?,
//                           # usage?: { input?, cache_creation?, cache_read?, output? } }, a snapshot at done
//   acceptance_criteria:
//     - id: AC1
//       text: What is true when it is done
//       covers: regression-test   # the kind's required tag(s) this criterion proves: one, or a list
//       check: { command: node --test tests/x.test.mjs, expected_exit: 0, timeout_s: 600 }
//       done: true                # optional: the criterion holds (ac <id> AC1 sets it, in the agent's worktree, so
//                                 # the mark travels on the task's branch; BACKLOG reads it there while in flight)
//   ---
//
//   What is wrong or wanted, and why.
//
// It works on the checkout it is run in (the main checkout for the Ops views, a worktree for an agent).
//
//   backlog_cli.mjs list [--actionable] [--type BF,NF] [--origin via:einstein] [--json]   open tasks (actionable: TODO, every dependency
//                                                    DONE; --type: of those type codes)
//   backlog_cli.mjs blockers --json                  open tasks held by status BLOCKED or unmet dependencies
//   backlog_cli.mjs unblockers --json                open tasks other open tasks wait on, direct and transitive
//   backlog_cli.mjs map [--json|--mermaid] [--width n]   the blocker map: those tasks by impact (the points waiting
//                                                    on them) and effort: the cycle banners, the quadrant table and
//                                                    the top-down flow at n columns (else the terminal's, else 80);
//                                                    --json the facts { blockers, edges, cycles }; --mermaid the
//                                                    same as a Mermaid flowchart (backlog_map_render.mjs)
//   backlog_cli.mjs show <id> [--json]               one task, open or archived
//   backlog_cli.mjs delivery-map <id> [--json]       an initiative's delivery map (delivery_map.mjs): the tasks its
//                                                    EN- file depends on or links to, each with id, title, status,
//                                                    points and depends_on from its own file in backlog/ or
//                                                    backlog/archive/, rendered on demand so no document holds a
//                                                    status snapshot; exit 2 for an unknown initiative, and a member
//                                                    found in neither folder is named as missing
//   backlog_cli.mjs new <title> [--type CODE] [--owner o] [--stream s] [--points n] [--depends-on A,B] [--summary text] [--json]
//   backlog_cli.mjs status <id> <STATUS> [--reason text]   a closed status also archives it
//   backlog_cli.mjs type <id> <CODE>                 set the type field (the id keeps its prefix)
//   backlog_cli.mjs kind <id> <kind>                 set the kind and append the template's required criteria
//                                                    no criterion covers yet (its defaults, to sharpen by hand)
//   backlog_cli.mjs kind --untagged [--json]         open tasks that fail the kind lint, and what each misses
//   backlog_cli.mjs ac <id> <AC-id> [--undo]         mark one criterion done (--undo: not yet), the rest of the file as it was
//   backlog_cli.mjs route <id> <class> --detail "<why>"   route it to the operator: the route field, owner the
//                                                    operator and stream needs_operator, in one write; --undo
//                                                    clears the field and leaves owner and stream as they are
//   backlog_cli.mjs done <id> [--run <run-id> --unit <n>]   status DONE, the file where it is; in a batch run's agent, or for
//                                                    the run and unit named (the program's unit acceptance), with
//                                                    the unit's actuals from the run log
//   backlog_cli.mjs actuals [--kind kind] [--origin agent|operator|program:<id>|run:<id>|unit:<n>|via:einstein] [--json]
//                                                    closed tasks: committed mint versus final scope and actuals
//   backlog_cli.mjs ledger [--json] [--ci] [--since YYYY-MM-DD]   the routing ledger: one row per closed task with actuals,
//                                                    joined to its mint points, origin and this machine's run log
//                                                    (usage, throttled; null off the machine), grouped by harness and
//                                                    model; derived, never written (backlog_ledger.mjs)
//   backlog_cli.mjs ledger --gate <harness>/<model> [--incumbent <harness>/<model>] [--ci] [--json]
//                                                    the evaluation gate over the ledger: the candidate against the
//                                                    incumbent on the same kinds, each rate with its sample, and the
//                                                    verdict insufficient, pass or fail (docs/research/routing-evidence.md)
//   backlog_cli.mjs lint [--json] [--run-checks [<id>]] [--strict]
//                                                    well formed; opt-in check strength warnings (strict: exit 1)
import { RESEARCH_PANEL_TEXT, RESEARCH_PANEL_CHECK } from './socrates_research.mjs';
import { reason } from '../lib/child-reason.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { Document, parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { chainSession } from '../chain/codex.mjs';
import { CONFIG_FILE, loadProject, mainCheckout, topLevel } from '../plugin/lib/config.mjs';
import { createTextScanner } from '../plugin/lib/generality.mjs';
import { operatorHelp } from '../lib/operator-help.mjs';
import { decisionLines, DECISION_ROLLOUT, DECISION_SINCE } from '../plugin/lib/yolo-decisions.mjs';

import { writeAtomic, withLock } from '../plugin/lib/state.mjs';
import { containedPath, runPath, validRunId } from '../plugin/lib/paths.mjs';
import { resolvePath } from '../plugin/lib/installed.mjs';
import { blockClaimErrors } from '../lib/task-claims.mjs';
import { checkTimeoutErrors } from '../lib/check-timeout.mjs';
import { blockerMap, EFFORTS, KINDS as UNBLOCK_KINDS } from './backlog_map.mjs';
import { mapText, mermaid } from './backlog_map_render.mjs';
import { deliveryMap, deliveryMapText } from './delivery_map.mjs';
import { KINDS, TEMPLATES } from './templates.mjs';
import { checked, coversOf, kindGaps } from './kind-gaps.mjs';
import { applyOutcomes, applyReviews, defectErrors, gateReport, gateText, ledgerRows, ledgerText, unitUsage } from './backlog_ledger.mjs';
import { ledgerCi } from './backlog_ledger_ci.mjs';
export { kindGaps } from './kind-gaps.mjs';
import { hasValidExpectedExit, readiness } from './readiness.mjs';
import { specErrors, specVerdict, SPEC_LINT_ROLLOUT, SPEC_KINDS, STARTER, STARTER_LINES } from './task-spec.mjs';
import { missingNodeTestFiles, terminateCheckTree, tokenize } from './acceptance_evidence.mjs';
import { dispatchedActuals, sessionGrowth, HARNESS_SESSION_ID, SESSION_HARNESSES, sessionStarts, USAGE_FIELDS } from './task_actuals.mjs';

import { githubWaitFacts } from '../lib/backlog-wait-facts.mjs';
import { validWait } from './hand_out.mjs';
import { parseTask, rowOf, actionable, blockers, unblockers, waitLedger } from '../lib/backlog-source.mjs';
export { parseTask, rowOf, actionable, blockers, unblockers } from '../lib/backlog-source.mjs';

export const OPEN = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'DEFERRED'];
export const CLOSED = ['DONE', 'WONTFIX'];
export const ARCHIVE = 'archive';

// Extensionless directories and a .md payload fit the seedling's unchanged Markdown-only sandbox rules.
const writeTask = (file, text, options = {}) => writeAtomic(file, text, { ...options, tempPrefix: 'orbit-write-' });
const LOCK_CUTOVER = 'moved-to-orbit-status-lock';
function retiredTaskLock(legacy) {
  try {
    if (!lstatSync(legacy).isDirectory()) return false;
    const entries = readdirSync(legacy);
    const marker = join(legacy, LOCK_CUTOVER);
    return entries.length === 1 && entries[0] === LOCK_CUTOVER
      && lstatSync(marker).isDirectory() && readdirSync(marker).length === 0;
  } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}

/** Reserve the old lock atomically so older CLIs cannot race the new lock. The host does this before sandboxing. */
export function prepareTaskLock(b) {
  const legacy = join(b.dir, '.status.lock');
  if (retiredTaskLock(legacy)) return;
  mkdirSync(b.dir, { recursive: true });
  try { mkdirSync(legacy, { mode: 0o700 }); }
  catch (e) {
    if (e.code !== 'EEXIST') throw e;
    if (retiredTaskLock(legacy)) return;
    throw new Error(`state lock busy: ${legacy}; inspect the writer before removing an abandoned lock`);
  }
  // Empty directories stay out of git. An interrupted cutover without its marker remains a busy legacy lock.
  mkdirSync(join(legacy, LOCK_CUTOVER), { mode: 0o700 });
}

function withTaskLock(b, fn) {
  prepareTaskLock(b);
  return withLock(join(b.dir, 'orbit-status-lock'), fn);
}
/**
 * Who can answer a task routed to the operator (`route.class`): product, the answer changes what is built (a spec
 * gap, a behaviour choice, a scope change); ops, the environment, tooling, CI, credentials or an outage; irreversible,
 * a step that cannot be undone and is outside every grant. A reader treats a route with no class as product.
 */
export const ROUTE_CLASSES = Object.freeze(['product', 'ops', 'irreversible']);
/** The work types, by the code a task id starts with: the one table for the whole repository. */
export const TYPES = Object.freeze({
  AR: 'architecture',
  DB: 'data or schema',
  BF: 'bug fix or remediation',
  NF: 'new feature (greenfield)',
  EN: 'enhancement to an existing feature',
  CH: 'chore, tooling or CI',
  DO: 'docs',
  RS: 'research, decision or spike',
  T: 'untyped',
});
// The one id pattern: a code, -, and 12 letters or digits. Every place that matches an id imports these (the
// zsh layer mirrors TYPES in agents.zsh's _task_codes, which a test pins).
export const TASK_FILE = /^[a-z]{1,3}-[0-9a-z]{12}\.md$/;
export const TASK_ID = /^[A-Z]{1,3}-[0-9A-Z]{12}$/;
const FRONT = /^---\n([\s\S]*?)\n---(?:\n|$)/;


/** The task ids in a branch, folder name or commit message, upper-cased: a TYPES code, never inside a longer word. */
export function taskIdsIn(text) {
  const re = new RegExp(`(?<![0-9a-z])(${Object.keys(TYPES).join('|')})-([0-9a-z]{12})(?![0-9a-z])`, 'gi');
  return [...new Set([...String(text ?? '').matchAll(re)].map((m) => `${m[1]}-${m[2]}`.toUpperCase()))];
}

/** The type code an id starts with. */
export const prefixOf = (id) => String(id).split('-')[0];

/** A new task id: the type code (T, untyped, by default), - and 12 upper-case letters or digits, time first so ids sort roughly by creation. */
export function newId(now = Date.now(), rand = randomBytes(8), type = 'T') {
  if (!Object.hasOwn(TYPES, type)) throw new Error(`type must be one of ${Object.keys(TYPES).join(', ')}`);
  const time = now.toString(36).toUpperCase().padStart(8, '0').slice(-8);
  const tail = [...rand].map((b) => (b % 36).toString(36)).join('').toUpperCase().slice(0, 4);
  return `${type}-${time}${tail}`;
}

export const fileOf = (id) => `${id.toLowerCase()}.md`;

/** Find a task in a repository's backlog, preferring its current non-archive location. */
export function taskPath(id, root) {
  if (!TASK_ID.test(String(id).toUpperCase())) return null;
  const file = fileOf(String(id));
  for (const sub of ['', ARCHIVE]) {
    const path = join(root, 'backlog', sub, file);
    if (existsSync(path) && statSync(path).isFile()) return path;
  }
  return null;
}

/** The backlog of one checkout: { root, dir, rel, cli, operator }. Use the shell's ORBIT_* facts unless they name another repository, else the checkout's config. */
export function backlogOf(cwd = process.cwd(), env = process.env) {
  const root = topLevel(cwd);
  if (!root) throw new Error(`${cwd} is not inside a git repository`);
  // A dispatched agent's shell snapshot can carry another project's exports. Git identity also covers
  // linked worktrees outside the main checkout's directory; keep unscoped exports for existing callers.
  const facts = env.ORBIT_MAIN && mainCheckout(env.ORBIT_MAIN) !== mainCheckout(root) ? {} : env;
  let dir = facts.ORBIT_BACKLOG_DIR;
  let cli = facts.ORBIT_BACKLOG_CLI;
  let operator = facts.ORBIT_BACKLOG_OPERATOR;
  if (!dir) {
    const p = loadProject(cwd, { fromMain: false });
    if (!p.backlog) throw new Error("the project's Orbit config has no backlog (docs/CONFIG.md)");
    dir = p.backlog.dir;
    cli ||= p.backlog.cli;
    operator ||= p.backlog.operator;
  }
  return { root, dir: containedPath(root, dir), rel: dir, cli: cli || null, operator: operator || 'operator' };
}

// Bound retained backlogs in processes that inspect multiple checkouts. Entries disappear on
// the next scan after deletion; each hand-out clones the parsed data so writers cannot poison it.
const taskCaches = new Map();
// YAML normally uses arrays, plain mappings and scalar values. Copy containers while retaining
// immutable strings, including long criterion commands and summaries; preserve YAML aliases.
function copyTask(value, seen = new Map()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Map || value instanceof Set) {
    const copy = value instanceof Map ? new Map() : new Set();
    seen.set(value, copy);
    for (const entry of value) {
      if (value instanceof Map) copy.set(copyTask(entry[0], seen), copyTask(entry[1], seen));
      else copy.add(copyTask(entry, seen));
    }
    return copy;
  }
  if (Buffer.isBuffer(value)) {
    const copy = Buffer.from(value);
    seen.set(value, copy);
    return copy;
  }
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    const copy = structuredClone(value); // Explicit YAML tags can produce binary or date values.
    seen.set(value, copy);
    return copy;
  }
  const copy = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
  seen.set(value, copy);
  for (const key of Object.keys(value)) Object.defineProperty(copy, key, {
    value: copyTask(value[key], seen), writable: true, enumerable: true, configurable: true,
  });
  return copy;
}
const taskStamp = s => `${s.dev}:${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`;
function taskCache(dir) {
  const cache = taskCaches.get(dir) ?? new Map();
  taskCaches.delete(dir);
  taskCaches.set(dir, cache);
  if (taskCaches.size > 8) taskCaches.delete(taskCaches.keys().next().value);
  return cache;
}
function cachedTask(path, cache) {
  const before = statSync(path, { bigint: true }), stamp = taskStamp(before);
  let entry = cache.get(path), text;
  // Whole-second timestamps cannot distinguish same-length edits on coarse filesystems.
  if (before.mtimeNs % 1000000000n === 0n) text = readFileSync(path, 'utf8');
  if (!entry || entry.stamp !== stamp || (text !== undefined && text !== entry.text)) {
    text ??= readFileSync(path, 'utf8');
    entry = { stamp, text, parsed: parseTask(text) };
    if (taskStamp(statSync(path, { bigint: true })) === stamp) cache.set(path, entry);
    else cache.delete(path); // A concurrent write is read again next time.
  }
  return copyTask(entry.parsed);
}

/** Every task file under dir and dir/archive: [{ path, rel, archived, fm, body, error }]. */
export function readTasks(b) {
  const out = [], cache = taskCache(resolve(b.dir)), seen = new Set();
  // archive/ may hold its tasks directly or one folder down (a project that files them by month, say).
  let folders;
  try { folders = readdirSync(containedPath(b.dir, ARCHIVE), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort(); } catch (e) { if (e.code !== 'ENOENT') throw e; folders = []; }
  for (const [sub, archived] of [['', false], [ARCHIVE, true], ...folders.map((f) => [join(ARCHIVE, f), true])]) {
    const d = sub ? containedPath(b.dir, sub) : b.dir;
    let names;
    try { names = readdirSync(d, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    for (const entry of names.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const n = entry.name;
      if (!TASK_FILE.test(n)) continue;
      // d was checked above, and TASK_FILE permits no traversal. Recheck symlink
      // targets each scan, without resolving every regular file's ancestors again.
      const path = entry.isSymbolicLink() ? containedPath(b.dir, join(sub, n)) : join(d, n);
      seen.add(path);
      out.push({ path, rel: relative(b.root, path), name: n, archived, ...cachedTask(path, cache) });
    }
  }
  for (const path of cache.keys()) if (!seen.has(path)) cache.delete(path);
  return out;
}

/** The ledger: { rows (open), all (every row, archived too), statusOf }. */
export function ledger(b) {
  const all = readTasks(b).filter((t) => t.fm?.id).map((t) => ({ ...rowOf(t.fm, t.body, t.rel, b.cli), archived: t.archived }));
  return waitLedger(all, githubWaitFacts(all, b.root));
}

// Recognize an empty reason, a list of the row's dependency IDs, or ordinary dependency-only wording.
// Preserve a free-text reason naming an additional event, even if it mentions one of the dependencies.
function onlyDependencies({ depends_on, blocked_reason }) {
  if (!Array.isArray(depends_on) || !depends_on.length) return false;
  const words = String(blocked_reason ?? '').toLowerCase().match(/[a-z0-9]+(?:[-_][a-z0-9]+)*/g) ?? [];
  const edges = new Set(depends_on.map(id => String(id).toLowerCase()));
  return words.every(w => edges.has(w) || /^(?:a|all|and|are|as|await(?:s|ing)?|be|before|blocked|by|complete[ds]?|completion|dependencies|dependency|depends(?:_on)?|done|finish(?:ed)?|for|is|it[s]?|land(?:s|ed|ing)?|merge[ds]?|of|on|pending|prerequisites?|tasks?|the|them|to|until|wait(?:s|ing)?)$/.test(w));
}

/** Every problem with the task files, as "<file>: <what is wrong>" strings. */
export function lint(b, warnings = []) {
  const errs = [];
  const tasks = readTasks(b);
  // Library callers and legacy environment-only backlogs need not have adopted Orbit.
  const project = existsSync(join(b.root, CONFIG_FILE)) ? loadProject(b.root, { fromMain: false }) : null;
  if (project?.backlog?.generalityScan === true) {
    const git = args => spawnSync('git', args, { cwd: b.root, encoding: 'utf8' });
    // Compare the working tree directly with the base: includes committed, staged and unstaged edits.
    // Disable rename detection so an unchanged archive move still selects its destination.
    const diff = git(['diff', '--name-only', '-z', '--no-renames', `origin/${project.base}`, '--', b.rel]);
    const untracked = git(['ls-files', '--others', '-z', '--', b.rel]);
    // Missing history or a failed/truncated selection must never silently skip a task.
    const changed = diff.status === 0 && !diff.error && untracked.status === 0 && !untracked.error
      ? new Set([...diff.stdout.split('\0'), ...untracked.stdout.split('\0')]) : null;
    const scan = createTextScanner();
    for (const t of tasks) {
      if (changed && !changed.has(t.rel)) continue;
      for (const hit of scan(readFileSync(t.path, 'utf8'))) errs.push(`${t.rel}:${hit.line}: ${hit.kind}`);
    }
  }
  const thin = tasks.flatMap((t) => decisionLines(t.body).filter((d) => d.thin && d.date >= DECISION_SINCE).map((d) => ({ ...d, file: t.rel })));
  // Read the pre-rollout tree once, across the backlog: an archive move must not revoke an old line's exemption.
  // Missing history fails closed. CI uses full history for backlog-only PRs as it already does for the suite.
  const legacy = new Map();
  const decisionKey = (file, raw) => JSON.stringify([file.split('/').at(-1), raw]);
  if (thin.length) {
    const base = spawnSync('git', ['rev-list', '-1', `--before=${DECISION_ROLLOUT}`, 'HEAD'], { cwd: b.root, encoding: 'utf8' });
    if (base.status === 0 && /^[0-9a-f]{40,64}$/.test(base.stdout.trim())) {
      const prior = spawnSync('git', ['grep', '--no-color', '--no-column', '--no-heading', '--no-break', '--full-name', '-n', '-z', '-F', '-f', '-', base.stdout.trim(), '--', b.rel], { cwd: b.root, encoding: 'utf8', input: thin.map((d) => d.raw).join('\n') + '\n' });
      if (prior.status === 0) for (const match of prior.stdout.split('\n')) {
        const [file, line, raw] = match.split('\0');
        if (!line || raw === undefined) continue;
        const key = decisionKey(file, raw);
        legacy.set(key, (legacy.get(key) ?? 0) + 1);
      }
    }
  }
  for (const d of thin) {
    const key = decisionKey(d.file, d.raw), remaining = legacy.get(key) ?? 0;
    if (remaining) legacy.set(key, remaining - 1);
    else errs.push(`${d.file}: Agent decision (${d.date}): at least two distinct alternatives with reasons are required: Alternatives: <option> (rejected: <reason>); <option> (rejected: <reason>)`);
  }
  const ids = new Map();
  for (const t of tasks) {
    const err = (m) => errs.push(`${t.rel}: ${m}`);
    if (!t.fm) { err(t.error); continue; }
    const fm = t.fm;
    if (!TASK_ID.test(String(fm.id ?? ''))) { err('id: a type code, -, and 12 upper-case letters or digits'); continue; }
    if (!Object.hasOwn(TYPES, prefixOf(fm.id))) err(`id prefix ${prefixOf(fm.id)} is not a type code (${Object.keys(TYPES).join(', ')})`);
    if (fm.type != null && !Object.hasOwn(TYPES, fm.type)) err(`type: one of ${Object.keys(TYPES).join(', ')}`);
    if (fileOf(String(fm.id)) !== t.name) err(`id ${fm.id} does not match the file name`);
    if (ids.has(fm.id)) err(`id ${fm.id} is also in ${ids.get(fm.id)}`);
    ids.set(fm.id, t.rel);
    if (typeof fm.title !== 'string' || !fm.title.trim()) err('title: required');
    if (![...OPEN, ...CLOSED].includes(fm.status)) err(`status: one of ${[...OPEN, ...CLOSED].join(', ')}`);
    // status is the lifecycle: a closed task sits in either folder; archive/ is frozen history and holds only closed ones.
    else if (t.archived && !CLOSED.includes(fm.status)) err(`status ${fm.status} is open: ${ARCHIVE}/ is frozen history and holds only closed tasks; move it out (backlog_cli.mjs status ${fm.id} ${fm.status} does)`);
    if (fm.waits_for !== undefined && !(Array.isArray(fm.waits_for) && fm.waits_for.every(validWait))) {
      err('waits_for: expected a list of { kind, ref } waits (pr and ci-run may also name repo)');
    }
    if (fm.status === 'BLOCKED' && !fm.waits_for?.length) {
      if (onlyDependencies(fm)) {
        const message = 'dependency-only BLOCKED: keep the row TODO and use depends_on';
        if (typeof fm.created === 'string' && fm.created < '2026-12-02') warnings.push(`${t.rel}: ${message}`);
        else err(message);
      } else if (!fm.blocked_reason && !Array.isArray(fm.waits_for)) err('blocked_reason: required while BLOCKED');
    }
    if (fm.depends_on !== undefined && !(Array.isArray(fm.depends_on) && fm.depends_on.every((d) => TASK_ID.test(String(d))))) err('depends_on: a list of task ids');
    if (fm.points != null && !(Number.isInteger(fm.points) && fm.points > 0)) err('points: a whole number above 0');
    if (fm.unblock != null) {
      if (typeof fm.unblock !== 'object' || Array.isArray(fm.unblock)) err('unblock: { kind?, effort? }');
      else {
        if (fm.unblock.kind !== undefined && !UNBLOCK_KINDS.includes(fm.unblock.kind)) err(`unblock.kind: one of ${UNBLOCK_KINDS.join(', ')}`);
        if (fm.unblock.effort !== undefined && !EFFORTS.includes(fm.unblock.effort)) err('unblock.effort: easy or hard');
      }
    }
    if (fm.route != null) {
      if (typeof fm.route !== 'object' || Array.isArray(fm.route)) err('route: { class, detail }');
      else {
        if (!ROUTE_CLASSES.includes(fm.route.class)) err(`route.class: one of ${ROUTE_CLASSES.join(', ')}`);
        if (typeof fm.route.detail !== 'string' || !fm.route.detail.trim()) err('route.detail: why it needs the operator, required');
      }
    }
    if (fm.origin != null) for (const m of originErrors(fm.origin)) err(m);
    if (fm.actuals != null) for (const m of actualsErrors(fm.actuals)) err(m);
    if (fm.defects !== undefined) for (const m of defectErrors(fm.defects)) err(m);
    if (fm.acceptance_criteria !== undefined) {
      if (!Array.isArray(fm.acceptance_criteria)) err('acceptance_criteria: a list');
      else fm.acceptance_criteria.forEach((a, i) => {
        if (!a || typeof a !== 'object' || typeof a.text !== 'string' || !a.text.trim()) err(`acceptance_criteria[${i}]: { id, text, check?, done? }`);
        else {
          if (a.check !== undefined && (typeof a.check !== 'object' || typeof a.check?.command !== 'string')) err(`acceptance_criteria[${i}].check: { command, expected_exit?, timeout_s? }`);
          else if (a.check && !hasValidExpectedExit(a.check)) err(`${fm.id} ${a.id ?? `acceptance_criteria[${i}]`}: expected_exit must be an integer from 0 to 255`);
          if (a.done !== undefined && typeof a.done !== 'boolean') err(`acceptance_criteria[${i}].done: true or false`);
        }
      });
    }
    for (const error of checkTimeoutErrors(fm)) err(error);
    for (const m of specErrors(fm, { open: OPEN.includes(fm.status) })) err(m);
    // Older tasks keep their dispatch-only hold. Ask the same judge rather than duplicating its kind policy.
    if (project?.backlog?.requireSpec === true && typeof fm.created === 'string' && fm.created >= SPEC_LINT_ROLLOUT) {
      for (const reason of specVerdict(fm, { requireSpec: true }).reasons) {
        if (reason.code === 'spec_missing') err(`${reason.code}: ${reason.detail}`);
      }
    }
    // The kind templates (templates.mjs): an open task with criteria names its kind, and covers its required tags.
    const kinds = `one of ${KINDS.join(', ')}`;
    if (fm.kind != null && !Object.hasOwn(TEMPLATES, fm.kind)) err(`kind: ${fm.kind} is not a kind (${kinds})`);
    else if (OPEN.includes(fm.status)) {
      const g = kindGaps(fm);
      if (g.kindMissing) err(`kind: required once the task has acceptance criteria (${kinds}); fix: backlog_cli.mjs kind ${fm.id} <kind>`);
      for (const { index, tag } of g.foreign) err(`acceptance_criteria[${index}].covers: ${tag} is not a tag of kind ${fm.kind} (${TEMPLATES[fm.kind].required.map((r) => r.tag).join(', ')})`);
      for (const tag of g.uncovered) {
        err(`acceptance_criteria: no criterion with a check covers ${tag} (${fm.kind} requires it: templates/kinds/${fm.kind}.md); fix: backlog_cli.mjs kind ${fm.id} ${fm.kind}`);
      }
    }
  }
  for (const t of tasks) for (const d of Array.isArray(t.fm?.depends_on) ? t.fm.depends_on : []) {
    if (TASK_ID.test(String(d)) && !ids.has(d)) errs.push(`${t.rel}: depends_on ${d}, which no task file has`);
    if (d === t.fm.id) errs.push(`${t.rel}: depends on itself`);
  }
  const claimRows = new Map(tasks.filter(t => t.fm?.id).map(t => [t.fm.id, t.fm]));
  for (const t of tasks) if (t.fm) for (const error of blockClaimErrors(t.fm, claimRows)) errs.push(`${t.rel}: ${error}`);
  // a dependency cycle never becomes actionable
  const deps = new Map(tasks.filter((t) => t.fm?.id).map((t) => [t.fm.id, Array.isArray(t.fm.depends_on) ? t.fm.depends_on : []]));
  const state = new Map();
  const visit = (id, path) => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'open') { errs.push(`dependency cycle: ${[...path.slice(path.indexOf(id)), id].join(' -> ')}`); return; }
    state.set(id, 'open');
    for (const d of deps.get(id) ?? []) if (d !== id) visit(d, [...path, id]);
    state.set(id, 'done');
  };
  for (const id of deps.keys()) visit(id, []);
  return errs;
}

const activeChecks = new Set();

/** Run one opt-in criterion check, bounding the shell and its descendants together. */
function criterionExit(command, cwd, timeoutMs) {
  return new Promise(resolve => {
    const owner = randomUUID();
    const child = spawn('/bin/sh', ['-c', command], { cwd, env: { ...process.env, ACCEPTANCE_CHECK_OWNER: owner }, detached: true, stdio: 'ignore' }); // safety-allow: task-authored check, only with explicit lint --run-checks
    let timedOut = false, killed = false;
    const kill = () => {
      if (killed) return;
      killed = true;
      // Contain live descendants before losing ancestry, including setsid children.
      try { terminateCheckTree(child.pid, { owner }); }
      finally { child.kill('SIGKILL'); } // Retain direct-child cleanup even if inspection fails; surface the error.
    };
    activeChecks.add(kill);
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    child.once('error', () => { clearTimeout(timer); activeChecks.delete(kill); resolve({ exit: null, timedOut }); });
    child.once('exit', (exit, signal) => {
      clearTimeout(timer);
      // Once sh is reaped, its PID/group is no longer proof of ownership.
      activeChecks.delete(kill);
      resolve({ exit: signal ? null : exit, timedOut });
    });
  });
}

async function checkStrength(b, id) {
  const tasks = readTasks(b).filter(t => OPEN.includes(t.fm?.status) && (!id || t.fm.id === id));
  if (id && !tasks.length) throw new Error(`no open task ${id} under ${b.rel}`);
  const warnings = [];
  for (const { fm } of tasks) for (const ac of fm.acceptance_criteria ?? []) {
    if (!checked(ac) || coversOf(ac).includes('suite-green')) continue;
    // Reuse the audit's shell words: a quoted docs mention is one argument, not a suite invocation.
    const commands = tokenize(ac.check.command)?.commands ?? [];
    if (commands.some(words => words.some((word, i) => ['npm', 'orbit'].includes(basename(word))
      && words.slice(i + 1).includes('test')))) continue;
    const result = await criterionExit(ac.check.command, b.root, (ac.check.timeout_s ?? 10) * 1000);
    if (result.timedOut) warnings.push(`check timed out: ${fm.id} ${ac.id}`);
    // Node can exit successfully after silently skipping a missing literal test operand.
    else if (result.exit !== null && result.exit === (ac.check.expected_exit ?? 0)
      && !missingNodeTestFiles(ac.check.command, b.root).length) warnings.push(`check already passes: ${fm.id} ${ac.id}`);
  }
  return warnings;
}

const ORIGIN_SHAPE = 'origin: { by: agent, program?, run, unit } or { by: operator } or { by: operator, via: seedling, note, session? } or { by: agent, via: einstein, note, run } or { by: agent, via: drain, drain } or { by: agent, via: morse, session, proposal }';
/** A Morse id (a session or a question): what lib/morse/contracts.mjs's token allows in an origin. */
const morseId = (x) => typeof x === 'string' && /^[A-Za-z0-9][\w.:-]{0,159}$/.test(x);

/** A drain's id (ops/drain.mjs): its initiative's id in lower case, so it is safe as a folder name and in an origin. */
export const validDrainId = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);

/** What is wrong with an origin field, as lint words it: [] when it is well formed. */
export function originErrors(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return [ORIGIN_SHAPE];
  if (!['agent', 'operator'].includes(o.by)) return ['origin.by: agent or operator'];
  const einstein = o.by === 'agent' && o.via === 'einstein';
  // A drain's agent (ORBIT_DRAIN_ID, ops/drain.mjs) runs in no batch run: its origin names the drain and nothing else.
  const drain = o.by === 'agent' && o.via === 'drain';
  // A task an enrolled session proposed through Morse and the operator minted in MINT's interview (ops/morse_mint.mjs).
  const morse = o.by === 'agent' && o.via === 'morse';
  const keys = einstein ? ['by', 'via', 'note', 'run'] : drain ? ['by', 'via', 'drain'] : morse ? ['by', 'via', 'session', 'proposal'] : o.by === 'agent' ? ['by', 'program', 'run', 'unit'] : ['by', 'via', ...(o.via === 'seedling' ? ['note', 'session'] : [])];
  const errs = Object.keys(o).filter((k) => !keys.includes(k)).map((k) => `origin: ${k} is not a field of an ${o.by}'s origin`);
  if (drain) {
    if (!validDrainId(o.drain)) errs.push('origin.drain: the drain id, required for a drain');
    return errs;
  }
  if (morse) {
    if (!morseId(o.session)) errs.push('origin.session: the proposing Morse session, required for a Morse proposal');
    if (!morseId(o.proposal)) errs.push('origin.proposal: the Morse proposal id, required for a Morse proposal');
    return errs;
  }
  if (o.by === 'agent') {
    if (!validRunId(o.run)) errs.push('origin.run: the run id, required for an agent');
    if (!einstein && !(Number.isInteger(o.unit) && o.unit > 0)) errs.push('origin.unit: a whole number above 0, required for an agent');
    if (o.program !== undefined && !(typeof o.program === 'string' && o.program.trim())) errs.push('origin.program: the program id, when there is one');
  }
  if (einstein && !(typeof o.note === 'string' && o.note.trim())) errs.push('origin.note: the proposal note path, required for Einstein');
  if (o.by === 'operator') {
    if (o.via !== undefined && o.via !== 'seedling') errs.push('origin.via: seedling, when present');
    if (o.via === 'seedling') {
      if (!(typeof o.note === 'string' && o.note.trim())) errs.push('origin.note: the idea note path, required for a seedling');
      if (o.session !== undefined && !(typeof o.session === 'string' && o.session.trim() && o.session.trim() !== 'pending')) {
        errs.push('origin.session: the recorded session id, when available; omit missing or pending ids');
      }
    }
  }
  return errs;
}

/**
 * Who is minting, for a new task's origin: inside a batch run's agent (the launcher exports CHAIN_RUN_ID and
 * CHAIN_UNIT) { by: agent, program, run, unit }, else { by: operator }. The unit is the one the agent's session last
 * logged unit-start for, since an agent that continued is past the unit it was launched for (chain/run.mjs);
 * CHAIN_UNIT until it logs one. program only when the run belongs to one (its run.json). The run folder is
 * CHAIN_RUNS_DIR, else <main checkout>/.orbit/chain, as run.mjs finds it; a run with no folder there gives the
 * launch unit and no program. Outside a batch run, an agent a drain dispatched (ops/drain.mjs exports ORBIT_DRAIN_ID
 * to it) mints { by: agent, via: drain, drain }: that stamp is what folds the task into the drain's scope.
 */
export function originOf(env = process.env, cwd = process.cwd()) {
  // MINT's interview opened on a Morse mint proposal (ops/morse_mint.mjs) passes the proposal's origin in
  // ORBIT_MINT_ORIGIN: { by: agent, via: morse, session, proposal }, refused unless it is that shape exactly.
  if (env.ORBIT_MINT_ORIGIN) {
    let o; try { o = JSON.parse(env.ORBIT_MINT_ORIGIN); } catch { throw new Error('ORBIT_MINT_ORIGIN is not JSON'); }
    if (o?.via !== 'morse' || originErrors(o).length) throw new Error(`ORBIT_MINT_ORIGIN is not a Morse proposal's origin: ${originErrors(o ?? {}).join('; ') || 'via must be morse'}`);
    return { by: 'agent', via: 'morse', session: o.session, proposal: o.proposal };
  }
  const at = chainUnit(env, cwd);
  if (!at && env.ORBIT_DRAIN_ID) {
    if (!validDrainId(env.ORBIT_DRAIN_ID)) throw new Error(`ORBIT_DRAIN_ID ${JSON.stringify(env.ORBIT_DRAIN_ID)} is not a drain id`);
    return { by: 'agent', via: 'drain', drain: env.ORBIT_DRAIN_ID };
  }
  if (!at) return { by: 'operator' };
  const p = readJson(at.dir, 'run.json')?.program;
  return { by: 'agent', ...(typeof p === 'string' && p ? { program: p } : {}), run: at.run, unit: at.unit };
}

// The run and program folders, as run.mjs and program-paths.mjs find them: CHAIN_RUNS_DIR (CHAIN_PROGRAMS_DIR), else
// under the main checkout's .orbit/ (null outside git). A folder or file that is not there, or not readable, reads as
// nothing: a close never fails for want of a log.
const orbitDir = (env, key, cwd, name) => { if (env[key]) return resolve(env[key]); const main = mainCheckout(cwd); return main && join(main, '.orbit', name); };
const runsDirOf = (env, cwd) => orbitDir(env, 'CHAIN_RUNS_DIR', cwd, 'chain');
const programsDirOf = (env, cwd) => orbitDir(env, 'CHAIN_PROGRAMS_DIR', cwd, 'programs');
const readJson = (dir, name) => { try { return JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch { return null; } };
// a log is append-only JSON lines; a torn last line (an append in progress) is skipped, as run.mjs does
const readLines = (dir) => { try { return readFileSync(join(dir, 'log.jsonl'), 'utf8').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); } catch { return []; } };
const positive = (n) => Number.isInteger(n) && n > 0;

/**
 * The batch-run unit this process runs in, or null outside one: { run, unit, dir }. The launcher exports CHAIN_RUN_ID
 * and CHAIN_UNIT; the unit is the one the agent's session last logged unit-start for, since an agent that continued is
 * past the unit it was launched for (chain/run.mjs), and CHAIN_UNIT until it logs one.
 */
export function chainUnit(env = process.env, cwd = process.cwd()) {
  if (!env.CHAIN_RUN_ID || !env.CHAIN_UNIT) return null;
  const run = env.CHAIN_RUN_ID, launched = Number(env.CHAIN_UNIT);
  if (!validRunId(run)) throw new Error(`CHAIN_RUN_ID ${JSON.stringify(run)} is not a run id`);
  if (!positive(launched)) throw new Error(`CHAIN_UNIT ${JSON.stringify(env.CHAIN_UNIT)} is not a unit number`);
  const runs = runsDirOf(env, cwd), dir = runs && runPath(runs, run);
  const session = chainSession(env);
  const started = session ? readLines(dir).findLast((e) => e?.event === 'unit-start' && e.session_id === session && positive(e.unit)) : null;
  return { run, unit: started?.unit ?? launched, dir };
}

export const ACTUALS_FIELDS = Object.freeze(['run', 'unit', 'model', 'harness', 'reason', 'pr', 'cost_usd', 'cycle_minutes', 'ci_attempts', 'first_pass', 'outcome', 'refusals', 'intake_rejections', 'session', 'usage', 'context_pct', 'cost_attribution', 'failure_class']);
export const ACTUALS_OUTCOMES = Object.freeze(['accepted', 'executed', 'skipped', 'routed']);
export const COST_ATTRIBUTIONS = Object.freeze(['exclusive', 'shared-session', 'subscription']);
export const FAILURE_CLASSES = Object.freeze(['none', 'code-fix', 'flake', 'conflict', 'billing-halt', 'infra']);

/**
 * What one unit of a batch run cost and took, from its run log (and its program's, for a member run): the `actuals` a
 * task gets when it closes. Every field the logs cannot give is left out (absent means unknown, never zero):
 * model, the agent's launch model, else the plan's; pr, the unit-end's, else the last pr-opened; cost_usd, the unit's
 * own, the session's cumulative unit-end figure less its previous unit-end's (the program forecast's rule); cycle_minutes,
 * unit-start to unit-end, or to now before the unit has ended; ci_attempts, the unit-end's else the program acceptance's; first_pass, false when a CI
 * round failed (ci_attempts above 1, or the program logged a test-failure for this run at this unit), true when
 * the first round landed (ci_attempts 1, or the program's unit-accepted says ci success).
 * The routing fields (docs/research/routing-evidence.md, "Routing ledger"): harness, the launch line's provider
 * (a Codex launch logs one; a Claude launch does not), else the plan snapshot's engine.provider; reason, the plan
 * snapshot's engine.reason, the planner's recorded routing reason, when the plan carries one (no plan schema has it
 * yet: it stays absent until one does); outcome, what the unit came to: skipped (the program's unit-skipped),
 * accepted (the program's unit-accepted, or a unit-end naming its merge commit), routed (the unit-end handed a task
 * to the operator, or the program routed the run's ending at this unit), else executed when the unit ended; refusals,
 * the program's coordinator-refused health lines at this unit plus its intake rejections of the tasks the unit minted,
 * a count whenever the program's log is on this machine (0 is a fact there), absent otherwise.
 */
export function actualsOf({ runs, programs = null, run, unit, now = Date.now() }) {
  if (!validRunId(run)) throw new Error(`${JSON.stringify(run)} is not a run id`);
  if (!positive(unit)) throw new Error(`${JSON.stringify(unit)} is not a unit number`);
  const dir = runs && runPath(runs, run);
  const log = readLines(dir), meta = readJson(dir, 'run.json');
  const start = log.findLast((e) => e?.event === 'unit-start' && e.unit === unit);
  const endAt = log.findLastIndex((e) => e?.event === 'unit-end' && e.unit === unit), end = log[endAt];
  const session = (end ?? start)?.session_id;
  const a = { run, unit };
  const text = (v) => (typeof v === 'string' && v.trim() ? v : null);
  const launched = log.findLast((e) => e?.event === 'agent-launched' && session && e.session_id === session), engine = meta?.plan_snapshot?.engine;
  const model = text(launched?.model) ?? text(engine?.model);
  if (model) a.model = model;
  const harness = text(launched?.provider) ?? text(engine?.provider);
  if (harness) a.harness = harness;
  const reason = text(engine?.reason);
  if (reason) a.reason = reason;
  const pr = end?.pr ?? log.findLast((e) => e?.event === 'pr-opened' && e.unit === unit)?.pr;
  if (positive(pr)) a.pr = pr;
  if (end) {
    const before = log.slice(0, endAt).findLast((e) => e?.event === 'unit-end' && e.session_id === end.session_id);
    const from = before ? before.cost_usd : 0;
    const cost = typeof end.cost_usd === 'number' && typeof from === 'number' ? end.cost_usd - from : NaN;
    if (Number.isFinite(cost) && cost >= 0 && from >= 0) a.cost_usd = Math.round(cost * 100) / 100;
  }
  const minutes = start ? (Date.parse(end?.ts ?? new Date(now).toISOString()) - Date.parse(start.ts)) / 60_000 : NaN;
  if (Number.isFinite(minutes) && minutes >= 0) a.cycle_minutes = Math.round(minutes);
  if (positive(end?.ci_attempts)) a.ci_attempts = end.ci_attempts;
  // Programs are retired; historical program logs are no longer queried.
  const program = [];
  const programKnown = false;
  // the program's health lines for this run concern the unit open at its ending: the one the health line names as
  // the lane's restart unit, or the last unit the run started
  const lastStarted = log.findLast((e) => e?.event === 'unit-start' && positive(e.unit))?.unit;
  const atUnit = (e) => e?.event === 'health' && e.run_id === run && (e.first_unit === unit || lastStarted === unit);
  const failed = program.some((e) => atUnit(e) && e.code === 'test-failure');
  const accepted = program.findLast((e) => e?.event === 'unit-accepted' && e.run_id === run && e.unit === unit);
  if (!positive(a.ci_attempts) && positive(accepted?.ci_attempts)) a.ci_attempts = accepted.ci_attempts;
  const ci = accepted?.ci;
  if (failed || a.ci_attempts > 1) a.first_pass = false;
  else if (a.ci_attempts === 1 || ci === 'success') a.first_pass = true;
  const skipped = program.some((e) => e?.event === 'unit-skipped' && e.run_id === run && e.unit === unit);
  const routed = (Array.isArray(end?.routed) && end.routed.length > 0) || program.some((e) => atUnit(e) && e.response === 'route');
  if (skipped) a.outcome = 'skipped';
  else if (accepted || text(end?.merge_sha)) a.outcome = 'accepted';
  else if (routed) a.outcome = 'routed';
  else if (end) a.outcome = 'executed';
  if (programKnown) {
    const minted = new Set([...log.filter((e) => e?.event === 'task-minted' && e.unit === unit).map((e) => e.task), ...(Array.isArray(end?.minted) ? end.minted : [])]);
    a.refusals = program.filter((e) => atUnit(e) && (e.source_code ?? e.code) === 'coordinator-refused').length;
    a.intake_rejections = program.filter((e) => e?.event === 'intake-decision' && e.outcome === 'rejected' && minted.has(e.task)).length;
  }
  return a;
}

/**
 * The actuals a close writes: an explicit or inherited BATCH unit takes precedence; otherwise read the
 * dispatched session. Missing telemetry never prevents closure and never borrows a neighbouring session.
 */
export function closeActuals(env = process.env, cwd = process.cwd(), { run = null, unit = null, task = null } = {}) {
  if ((run == null) !== (unit == null)) throw new Error('--run and --unit go together');
  if (unit != null && !positive(Number(unit))) throw new Error(`--unit ${JSON.stringify(unit)} is not a unit number`);
  const at = run != null ? { run, unit: Number(unit) } : chainUnit(env, cwd);
  if (!at) {
    const actuals = dispatchedActuals({ env, cwd, task });
    if (!actuals) return null;
    const previous = readTasks(backlogOf(cwd, env))
      .filter(t => t.fm?.id !== task && t.fm?.actuals?.session === actuals.session
        && t.fm.actuals.harness === actuals.harness)
      .map(t => t.fm.actuals);
    return sessionGrowth(actuals, previous);
  }
  return actualsOf({ runs: runsDirOf(env, cwd), programs: programsDirOf(env, cwd), run: at.run, unit: at.unit });
}

// Dispatched and drain closes may carry post-exit reconciled outcome fields; only BATCH seat counters stay run-only.
const RUN_ONLY_FIELDS = Object.freeze(['reason', 'refusals', 'intake_rejections']);
const ACTUALS_SHAPE = 'actuals: { run, unit, model?, harness?, reason?, pr?, cost_usd?, cycle_minutes?, ci_attempts?, first_pass?, outcome?, refusals?, intake_rejections?, cost_attribution?, failure_class? } or { session, harness, model?, cost_usd?, usage?, context_pct?, pr?, cycle_minutes?, ci_attempts?, first_pass?, outcome?, cost_attribution?, failure_class? }';

/** What is wrong with an actuals block, as lint words it: [] when it is well formed. */
export function actualsErrors(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return [ACTUALS_SHAPE];
  const errs = Object.keys(a).filter((k) => !ACTUALS_FIELDS.includes(k)).map((k) => `actuals: ${k} is not an actuals field`);
  const bad = (k, ok, what) => { if (k in a && !ok(a[k])) errs.push(`actuals.${k}: ${what}`); };
  if ('session' in a) {
    // Claude and Codex sessions are UUIDs; a Mirror conversation is 32 hex digits (ops/task_actuals.mjs).
    const known = SESSION_HARNESSES.includes(a.harness);
    if (!known) errs.push(`actuals.harness: ${SESSION_HARNESSES.join(', ')}, required for a session`);
    if (typeof a.session !== 'string' || !(known ? HARNESS_SESSION_ID[a.harness] : HARNESS_SESSION_ID.claude).test(a.session)) errs.push(a.harness === 'mirror' ? 'actuals.session: a Mirror conversation id (32 hex digits), required' : 'actuals.session: a session UUID, required');
    if ('run' in a || 'unit' in a) errs.push('actuals: session and run/unit identities cannot be combined');
    // No seat observes a dispatched session, so its block never carries run outcomes (docs/research/dispatched-refusal-evidence.md).
    for (const k of RUN_ONLY_FIELDS) if (k in a) errs.push(`actuals: ${k} is a run field, not allowed on a session block`);
  } else {
    if (!validRunId(a.run)) errs.push('actuals.run: the run id, required');
    if (!positive(a.unit)) errs.push('actuals.unit: a whole number above 0, required');
  }
  if ('usage' in a) {
    if (!a.usage || typeof a.usage !== 'object' || Array.isArray(a.usage)) errs.push('actuals.usage: an object of known token counts');
    else for (const [key, value] of Object.entries(a.usage)) {
      if (!USAGE_FIELDS.includes(key)) errs.push(`actuals.usage: ${key} is not a token field`);
      else if (!Number.isSafeInteger(value) || value < 0) errs.push(`actuals.usage.${key}: a whole number, 0 or more`);
    }
  }
  bad('model', (v) => typeof v === 'string' && v.trim() !== '', 'the model name');
  bad('harness', (v) => typeof v === 'string' && v.trim() !== '', 'the harness name');
  bad('reason', (v) => typeof v === 'string' && v.trim() !== '', 'the recorded routing reason');
  bad('outcome', (v) => ACTUALS_OUTCOMES.includes(v), ACTUALS_OUTCOMES.join(', ').replace(/, (\w+)$/, ' or $1'));
  bad('refusals', (v) => Number.isInteger(v) && v >= 0, 'a whole number, 0 or more');
  bad('intake_rejections', (v) => Number.isInteger(v) && v >= 0, 'a whole number, 0 or more');
  bad('pr', positive, 'a pull request number');
  bad('cost_usd', (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0, 'a number of dollars, 0 or more');
  bad('context_pct', (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0, 'a context percentage, 0 or more');
  bad('cycle_minutes', (v) => Number.isInteger(v) && v >= 0, 'a whole number, 0 or more');
  bad('ci_attempts', positive, 'a whole number above 0');
  bad('first_pass', (v) => typeof v === 'boolean', 'true or false');
  bad('cost_attribution', (v) => COST_ATTRIBUTIONS.includes(v), COST_ATTRIBUTIONS.join(', ').replace(/, ([^,]+)$/, ' or $1'));
  bad('failure_class', (v) => FAILURE_CLASSES.includes(v), FAILURE_CLASSES.join(', ').replace(/, ([^,]+)$/, ' or $1'));
  return errs;
}

/** Write a new task file, stamped with its origin (null: none); returns { id, file }. */
export function create(b, { title, reservedId = null, type = null, owner = 'agent', stream = 'implement', points = null, dependsOn = [], summary = '', origin = { by: 'operator' }, now = new Date() }) {
  if (!title || !String(title).trim()) throw new Error('a task needs a title');
  const code = type == null ? 'T' : String(type).toUpperCase();
  let id = reservedId;
  if (reservedId === null) {
    do id = newId(now.getTime(), undefined, code); while (existsSync(join(b.dir, fileOf(id))) || existsSync(join(b.dir, ARCHIVE, fileOf(id))));
  } else if (!TASK_ID.test(id) || !id.startsWith(code + '-') || readTasks(b).some(t => t.fm?.id === id)) {
    throw new Error('Invalid or already allocated reserved task ID.');
  }
  const fm = { id, title: String(title).trim(), ...(type == null ? {} : { type: code }), status: 'TODO', owner, stream, points, depends_on: dependsOn, blocked_reason: null, created: now.toISOString().slice(0, 10), ...(origin == null ? {} : { origin }), acceptance_criteria: [] };
  const doc = new Document(fm);
  if (origin != null) doc.get('origin', true).flow = true;   // one line, as route is written
  mkdirSync(b.dir, { recursive: true });
  const path = containedPath(b.dir, fileOf(id));
  writeTask(path, `---\n${doc.toString({ lineWidth: 0 }).trimEnd()}\n---\n\n${String(summary).trim() || '(What is wrong or wanted, and why. The acceptance criteria above say what done looks like.)'}\n`, { exclusive: true });
  return { id, file: relative(b.root, path) };
}

/**
 * Set a task's status (and blocked_reason); a close keeps the file in place; reopening an archived task moves it out. actuals
 * (closeActuals) are written as one `actuals:` line: merged into the task's own when they are of the same run and
 * unit, so a later pass that cannot see a field keeps it, else in their place.
 */
export function setStatus(b, id, status, reason = null, { actuals = null } = {}) {
  return withTaskLock(b, () => setStatusUnlocked(b, id, status, reason, actuals));
}

function setStatusUnlocked(b, id, status, reason, actuals) {
  if (![...OPEN, ...CLOSED].includes(status)) throw new Error(`status must be one of ${[...OPEN, ...CLOSED].join(', ')}`);
  const t = readTasks(b).find((x) => String(x.fm?.id) === id);
  if (!t) throw new Error(`no task ${id} under ${b.rel}`);
  const hasTypedReason = Array.isArray(t.fm.waits_for) && t.fm.waits_for.length && t.fm.waits_for.every(validWait);
  if (status === 'BLOCKED' && !reason && !t.fm.blocked_reason && !hasTypedReason) throw new Error('BLOCKED needs --reason');
  const text = readFileSync(t.path, 'utf8');
  const m = FRONT.exec(text); // safety-allow: regular-expression match, no child process
  // Edit the two lines in place, so the rest of the front matter keeps its hand-written layout.
  let front = m[1];
  const put = (key, value) => {
    const line = `${key}: ${value}`;
    front = new RegExp(`^${key}:.*$`, 'm').test(front) ? front.replace(new RegExp(`^${key}:.*$`, 'm'), line) : `${front}\n${line}`;
  };
  put('status', status);
  if (status === 'BLOCKED') { if (reason) put('blocked_reason', JSON.stringify(reason)); }
  else if (t.fm.blocked_reason != null) put('blocked_reason', 'null');
  let want = null;
  if (actuals) {
    const own = t.fm.actuals;
    // Session measurements are a fresh allocation: a newly unpriced model must clear old cost.
    // BATCH acceptance still fills in a unit's partial close record, preserving already known fields.
    const same = own && typeof own === 'object' && !actuals.session && !own.session
      && own.run === actuals.run && own.unit === actuals.unit;
    want = Object.fromEntries(ACTUALS_FIELDS.filter((k) => k in actuals || (same && k in own)).map((k) => [k, k in actuals ? actuals[k] : own[k]]));
    // drop the key and any lines indented under it (a block mapping written by hand), then add it as one line
    const lines = front.split('\n'), at = lines.findIndex((l) => /^actuals:/.test(l));
    if (at >= 0) { let end = at + 1; while (end < lines.length && /^\s/.test(lines[end])) end++; lines.splice(at, end - at); }
    const doc = new Document({ actuals: want });
    doc.get('actuals', true).flow = true;
    front = `${lines.join('\n')}\n${doc.toString({ lineWidth: 0 }).trimEnd()}`;
  }
  const out = `---\n${front}\n---${text.slice(m[0].length) ? `\n${text.slice(m[0].length)}` : '\n'}`;
  // A line edit can produce invalid YAML or a different scalar value; prove status and reason before publishing.
  const parsed = parseTask(out);
  const wantReason = status === 'BLOCKED' ? reason || t.fm.blocked_reason : null;
  if (!parsed.fm || parsed.fm.status !== status || !isDeepStrictEqual(parsed.fm.blocked_reason ?? null, wantReason)) {
    throw new Error(`${t.rel}: its front matter has a layout this command cannot edit safely; rewrite it as a block mapping with single-line status and blocked_reason fields by hand and retry`);
  }
  if (want && !isDeepStrictEqual(parsed.fm.actuals, want)) throw new Error(`${t.rel}: its front matter has a layout this command cannot edit safely; set actuals by hand`);
  // The file stays where it is: status is the lifecycle, so a close in place is a one-line change that merges beside
  // any other. The one move left is out of archive/ (frozen history, closed files only) when such a task reopens.
  const dest = t.archived && !CLOSED.includes(status) ? containedPath(b.dir, t.name) : t.path;
  if (dest !== t.path && existsSync(dest)) throw new Error(`cannot reopen ${id}: ${relative(b.root, dest)} already exists beside its ${ARCHIVE}/ copy`);
  writeTask(t.path, out);
  if (dest !== t.path) renameSync(t.path, dest);
  return { id, status, file: relative(b.root, dest) };
}

/** Set a task's type field, open or archived; the id keeps its prefix. */
export function setType(b, id, type) {
  const code = String(type ?? '').toUpperCase();
  if (!Object.hasOwn(TYPES, code)) throw new Error(`type must be one of ${Object.keys(TYPES).join(', ')}`);
  return withTaskLock(b, () => {
    const t = readTasks(b).find((x) => String(x.fm?.id) === id);
    if (!t) throw new Error(`no task ${id} under ${b.rel}`);
    const text = readFileSync(t.path, 'utf8');
    const m = FRONT.exec(text); // safety-allow: regular-expression match, no child process
    // one line, in place, as setStatus edits its two
    const front = /^type:.*$/m.test(m[1]) ? m[1].replace(/^type:.*$/m, `type: ${code}`) : m[1].replace(/^(title:.*)$/m, `$1\ntype: ${code}`);
    const out = `---\n${front}\n---${text.slice(m[0].length) ? `\n${text.slice(m[0].length)}` : '\n'}`;
    // A line match may miss the field or edit a nested key; prove only the requested type changed.
    const parsed = parseTask(out);
    if (!parsed.fm || !isDeepStrictEqual(parsed.fm, { ...t.fm, type: code })) throw new Error(`${t.rel}: its front matter has a layout this command cannot edit safely; rewrite it as a block mapping with a single-line type field by hand and retry`);
    writeTask(t.path, out);
    return { id, type: code, file: t.rel };
  });
}

/**
 * Retrofit an open task to a kind: set `kind:` and, for each tag the kind requires that no criterion with a check
 * covers, append the template's criterion ({ id: AC<n>, covers, text, check: { command: check_hint, expected_exit: 0 } }),
 * numbered on from the task's last AC<n>. The appended text and check are the template's defaults, to be sharpened
 * by hand. Every other line keeps its hand-written layout. Returns { id, kind, added: [{ id, covers }], file }.
 */
/** The project's backlog.specBlock, read only where a kind is set; an unreadable config is the default, optional. */
function specBlockOf(b) {
  try { return loadProject(b.root, { fromMain: false, warn: () => {} }).backlog?.specBlock ?? 'optional'; } catch { return 'optional'; }
}

export function setKind(b, id, kind, { specBlock = specBlockOf(b) } = {}) {
  if (!Object.hasOwn(TEMPLATES, kind)) throw new Error(`kind must be one of ${KINDS.join(', ')}`);
  return withTaskLock(b, () => {
    const t = readTasks(b).find((x) => String(x.fm?.id) === id);
    if (!t) throw new Error(`no task ${id} under ${b.rel}`);
    if (!OPEN.includes(t.fm.status)) throw new Error(`${id} is ${t.fm.status ?? 'not open'}: only an open task takes a kind`);
    const acs = t.fm.acceptance_criteria ?? [];
    if (!Array.isArray(acs)) throw new Error(`${t.rel}: acceptance_criteria is not a list; fix it by hand first`);
    let n = Math.max(0, ...acs.map((a) => Number(/^AC(\d+)$/.exec(String(a?.id ?? ''))?.[1] ?? 0))); // safety-allow: regular-expression match, no child process
    const added = TEMPLATES[kind].required
      .filter(({ tag }) => !acs.some((a) => coversOf(a).includes(tag) && checked(a)))
      .map(({ tag, text, check_hint }) => ({ id: `AC${++n}`, covers: tag, text, check: { command: check_hint, expected_exit: 0 } }));

    let researchPanel = true;
    try { researchPanel = loadProject(b.root, { fromMain: false, warn: () => {} }).socrates.researchPanel; } catch { /* unadopted: default */ }
    if (kind === 'docs' && t.fm.type === 'RS' && researchPanel !== false && !acs.some(a => /panel check|adversarial.review/i.test(`${a.text} ${a.check?.command}`))) {
      added.push({ id: `AC${++n}`, covers: 'docs-accurate', text: RESEARCH_PANEL_TEXT, check: { command: RESEARCH_PANEL_CHECK, expected_exit: 0 } });
    }

    const text = readFileSync(t.path, 'utf8');
    const m = FRONT.exec(text); // safety-allow: regular-expression match, no child process
    const lines = m[1].split('\n');
    const items = (indent) => stringifyYaml(added, { lineWidth: 0 }).trimEnd().split('\n').map((l) => indent + l);
    const at = lines.findIndex((l) => /^acceptance_criteria:/.test(l));
    if (added.length && at < 0) lines.push('acceptance_criteria:', ...items('  '));
    else if (added.length) {
      const rest = lines[at].slice('acceptance_criteria:'.length).trim();
      if (rest && !rest.startsWith('#')) {
        // a flow list on the key's own line ([] or [ ... ]): rewrite it as a block list
        if (!rest.startsWith('[') || !rest.endsWith(']')) throw new Error(`${t.rel}: acceptance_criteria is not a list this command can extend; fix it by hand`);
        lines.splice(at, 1, 'acceptance_criteria:', ...stringifyYaml([...acs, ...added], { lineWidth: 0 }).trimEnd().split('\n').map((l) => `  ${l}`));
      } else {
        // a block list: it runs on while lines are indented, list items, comments or blank
        let end = at;
        for (let i = at + 1; i < lines.length && /^(\s|- |-$|#|$)/.test(lines[i]); i++) if (lines[i].trim()) end = i;
        const indent = /^(\s*)- /.exec(lines.slice(at + 1, end + 1).find((l) => /^\s*- /.test(l)) ?? '')?.[1] ?? '  '; // safety-allow: regular-expression match, no child process
        lines.splice(end + 1, 0, ...items(indent));
      }
    }
    const k = lines.findIndex((l) => /^kind:/.test(l));
    if (k >= 0) lines[k] = `kind: ${kind}`;
    else {
      const after = ['stream', 'type', 'title'].map((key) => lines.findIndex((l) => l.startsWith(`${key}:`))).find((i) => i >= 0);
      lines.splice(after == null ? lines.length : after + 1, 0, `kind: ${kind}`);
    }
    // backlog.specBlock: starter gives a spec kind with no block one to fill; lint names its placeholders until then
    const starter = specBlock === 'starter' && SPEC_KINDS.includes(kind) && t.fm.spec === undefined;
    if (starter) lines.push(...STARTER_LINES);
    const next = `---\n${lines.join('\n')}\n---${text.slice(m[0].length) ? `\n${text.slice(m[0].length)}` : '\n'}`;
    // the edit is by line, so prove it before writing: the same task, this kind, the criteria it had and the new ones
    const p = parseTask(next);
    const others = (fm) => ({ ...fm, kind: null, acceptance_criteria: null, ...(starter ? { spec: null } : {}) });
    const same = p.fm && p.fm.kind === kind && isDeepStrictEqual(p.fm.acceptance_criteria ?? [], [...acs, ...added]) && isDeepStrictEqual(others(p.fm), others(t.fm))
      && (!starter || isDeepStrictEqual(p.fm.spec, STARTER));
    if (!same) throw new Error(`${t.rel}: its front matter has a layout this command cannot edit safely; set kind: ${kind} and its criteria by hand`);
    writeTask(t.path, next);
    return { id, kind, added: added.map((a) => ({ id: a.id, covers: a.covers })), starter, file: t.rel };
  });
}

/**
 * Mark one criterion done (or, with done false, not yet): `done: true` on that criterion alone, every other line as
 * it was. The agent runs it in its own worktree as each criterion comes to hold, so the marks travel on the task's
 * branch and land in the pull request that closes it; BACKLOG reads them from the worktree meanwhile. Edits by line,
 * like setKind: a block item gets `done:` under its first line (or its own `done:` line changed), a one-line flow
 * item gets it before its closing brace. Returns { id, ac, done, file }.
 */
export function setDone(b, id, acId, done = true) {
  if (!acId) throw new Error('usage: backlog_cli.mjs ac <id> <AC-id> [--undo]');
  return withTaskLock(b, () => {
    const t = readTasks(b).find((x) => String(x.fm?.id) === id);
    if (!t) throw new Error(`no task ${id} under ${b.rel}`);
    const acs = Array.isArray(t.fm.acceptance_criteria) ? t.fm.acceptance_criteria : [];
    const n = acs.findIndex((a) => String(a?.id ?? '').toUpperCase() === String(acId).toUpperCase());
    if (n < 0) throw new Error(`${id} has no criterion ${acId} (${acs.map((a) => a?.id).filter(Boolean).join(', ') || 'none yet'})`);
    const ac = String(acs[n].id);
    const want = acs.map((a, i) => (i !== n ? a : done ? { ...a, done: true } : Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'done'))));
    const result = { id, ac, done, file: t.rel };
    if (isDeepStrictEqual(want, acs)) return result;   // already as asked: nothing to write

    const text = readFileSync(t.path, 'utf8');
    const m = FRONT.exec(text); // safety-allow: regular-expression match, no child process
    const lines = m[1].split('\n');
    const at = lines.findIndex((l) => /^acceptance_criteria:/.test(l));
    // the list's items: each starts a line at the list's own indent with "- "; the n-th is the one to edit
    const first = lines.slice(at + 1).find((l) => /^\s*- /.test(l));
    const indent = first == null ? null : /^(\s*)- /.exec(first)[1]; // safety-allow: regular-expression match, no child process
    const starts = [];
    // Like setKind, include column-zero list items and comments until the next top-level key.
    const inList = (l) => /^(\s|- |-$|#|$)/.test(l);
    if (indent != null) for (let i = at + 1; i < lines.length && inList(lines[i]); i++) if (lines[i].startsWith(`${indent}- `) || lines[i] === `${indent}-`) starts.push(i);
    const cannot = () => new Error(`${t.rel}: its acceptance_criteria have a layout this command cannot edit safely; set done: ${done} on ${ac} by hand`);
    if (at < 0 || starts.length !== acs.length) throw cannot();
    const start = starts[n];
    let end = starts[n + 1] ?? lines.findIndex((l, i) => i > start && !inList(l));   // the next item, or the next top-level key
    if (end < 0) end = lines.length;
    const item = lines.slice(start, end);
    const flow = /^\s*- \{.*\}\s*$/.test(item.join(' '));
    let next;
    if (flow) {
      // one flow mapping: change its done, drop it, or add it before the closing brace
      let one = item.join('\n');
      if (/\bdone:\s*(true|false)\b/.test(one)) one = done ? one.replace(/\bdone:\s*(true|false)\b/, 'done: true') : one.replace(/,\s*done:\s*(true|false)\b|\bdone:\s*(true|false)\s*,\s*/, '');
      else if (done) one = one.replace(/\s*\}\s*$/, ', done: true }');
      next = one.split('\n');
    } else {
      const keyIndent = `${indent}  `;
      // its own done: line (under the first line; one on the "- " line itself is left to the check below) changed or
      // dropped, else added under the first line
      const d = item.findIndex((l, i) => i > 0 && l.startsWith(`${keyIndent}done:`));
      next = [...item];
      if (d >= 0 && done) next[d] = `${keyIndent}done: true`;
      else if (d >= 0) next.splice(d, 1);
      else if (done) next.splice(1, 0, `${keyIndent}done: true`);
    }
    lines.splice(start, item.length, ...next);
    const out = `---\n${lines.join('\n')}\n---${text.slice(m[0].length) ? `\n${text.slice(m[0].length)}` : '\n'}`;
    // the edit is by line, so prove it before writing: the same task, this one mark changed and nothing else
    const p = parseTask(out);
    const others = (fm) => ({ ...fm, acceptance_criteria: null });
    if (!p.fm || !isDeepStrictEqual(p.fm.acceptance_criteria, want) || !isDeepStrictEqual(others(p.fm), others(t.fm))) throw cannot();
    writeTask(t.path, out);
    return result;
  });
}

/**
 * Route a task to the operator: its `route` field, owner the operator and stream needs_operator, in one locked write,
 * so no task is half-routed. undo clears the field and leaves owner and stream as they are. The lines are edited in
 * place, and the result is proved before it is written: the same task with only those fields changed.
 */
export function setRoute(b, id, cls, detail, { undo = false } = {}) {
  if (!undo && !ROUTE_CLASSES.includes(cls)) throw new Error(`class must be one of ${ROUTE_CLASSES.join(', ')}`);
  if (!undo && !(typeof detail === 'string' && detail.trim())) throw new Error('route needs --detail "<why it needs the operator>"');
  return withTaskLock(b, () => {
    const t = readTasks(b).find((x) => String(x.fm?.id) === id);
    if (!t) throw new Error(`no task ${id} under ${b.rel}`);
    const text = readFileSync(t.path, 'utf8');
    const m = FRONT.exec(text); // safety-allow: regular-expression match, no child process
    const lines = m[1].split('\n');
    // drop the route key and any lines indented under it (a block mapping written by hand)
    const at = lines.findIndex((l) => /^route:/.test(l));
    if (at >= 0) { let end = at + 1; while (end < lines.length && /^\s/.test(lines[end])) end++; lines.splice(at, end - at); }
    let front = lines.join('\n');
    const want = { ...t.fm };
    delete want.route;
    if (!undo) {
      const put = (key, value) => {
        const line = `${key}: ${value}`;
        front = new RegExp(`^${key}:.*$`, 'm').test(front) ? front.replace(new RegExp(`^${key}:.*$`, 'm'), line) : `${front}\n${line}`;
      };
      put('owner', b.operator);
      put('stream', 'needs_operator');
      front = `${front}\nroute: { class: ${cls}, detail: ${JSON.stringify(detail.trim())} }`;
      Object.assign(want, { owner: b.operator, stream: 'needs_operator', route: { class: cls, detail: detail.trim() } });
    }
    const out = `---\n${front}\n---${text.slice(m[0].length) ? `\n${text.slice(m[0].length)}` : '\n'}`;
    const p = parseTask(out);
    if (!p.fm || !isDeepStrictEqual(p.fm, want)) throw new Error(`${t.rel}: its front matter has a layout this command cannot edit safely; set route by hand`);
    writeTask(t.path, out);
    return { id, route: p.fm.route ?? null, owner: p.fm.owner ?? 'agent', stream: p.fm.stream ?? 'implement', file: t.rel };
  });
}

/** Open tasks that fail the kind lint: [{ id, file, kind, missing: ['kind'] | [<tag>, ...] }]. */
export function untagged(b) {
  return readTasks(b).filter((t) => t.fm?.id && !t.archived && OPEN.includes(t.fm.status)).flatMap((t) => {
    const g = kindGaps(t.fm);
    if (t.fm.kind != null && !Object.hasOwn(TEMPLATES, t.fm.kind)) return [{ id: String(t.fm.id), file: t.rel, kind: String(t.fm.kind), missing: ['kind'] }];
    if (g.kindMissing) return [{ id: String(t.fm.id), file: t.rel, kind: null, missing: ['kind'] }];
    return g.uncovered.length ? [{ id: String(t.fm.id), file: t.rel, kind: t.fm.kind, missing: g.uncovered }] : [];
  });
}

/** A row as text: `show` (BACKLOG draws its own preview from the list rows; this is its fallback for other CLIs). */
export function showText(r) {
  const acs = r.acceptance_criteria.map((a) => `  ${a.done ? '✓' : '·'} ${a.id ?? ''} ${a.text}${a.check?.command ? `\n      check: ${a.check.command}` : ''}`).join('\n');
  return [
    `${r.id}  ${r.title}`,
    `status ${r.status}${r.blocked_reason ? ` (${r.blocked_reason})` : ''} · owner ${r.owner} · stream ${r.stream}${r.points != null ? ` · ${r.points} pt` : ''}${r.archived ? ' · archived' : ''}`,
    r.depends_on.length ? `depends on ${r.depends_on.join(', ')}` : null,
    `file ${r.file}`,
    '',
    r.summary,
    '',
    'Acceptance criteria:',
    acs || '  (none yet)',
  ].filter((l) => l !== null).join('\n');
}

const table = (rows) => rows.map((r) => `${r.id}  ${String(r.type ?? '').padEnd(2)}  ${String(r.status).padEnd(11)} ${String(r.owner).padEnd(8)} ${String(r.points ?? '-').padStart(2)}  ${r.title}`).join('\n') || '(no open tasks)';

/**
 * The backlog folder as Git names it, '/'-separated. A committed symlink to a folder inside the checkout is a single
 * entry in Git's trees, and every task is recorded under its target, so a history read names the target (the rule
 * BF-MWYVSJLQ6701 set for REFRESH); containedPath refuses a link that escapes the checkout. `named(path)` puts a
 * path Git reports back under the configured folder, as readTasks names a task file.
 */
function gitFolder(b) {
  const dir = relative(resolvePath(b.root), resolvePath(containedPath(b.root, b.rel))).split(sep).join('/');
  const alias = relative(b.root, b.dir).split(sep).join('/');
  const named = (path) => (dir !== alias && path.startsWith(`${dir}/`) ? `${alias}${path.slice(dir.length)}` : path);
  return { dir, named };
}

/** Literal history paths, matching the archive depth readTasks supports. Enumerate folders once per report. */
function taskHistoryPaths(b, ids) {
  const { dir } = gitFolder(b);
  let folders;
  try {
    folders = readdirSync(containedPath(b.dir, ARCHIVE), { withFileTypes: true })
      .filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch (e) { if (e.code !== 'ENOENT') throw e; folders = []; }
  const dirs = [join(dir, ARCHIVE), dir, ...folders.map((folder) => join(dir, ARCHIVE, folder))];
  return new Map(ids.map((id) => [id, dirs.map((path) => join(path, fileOf(id)))]));
}

/** Committed task revisions on HEAD, from live and archive paths; moves need no rename heuristic. */
function taskHistory(b, id) {
  const git = (args, options = {}) => spawnSync('git', ['-C', b.root, ...args], {
    encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, env: { ...process.env, GIT_LITERAL_PATHSPECS: '1' },
    ...options,
  });
  const paths = taskHistoryPaths(b, [id]).get(id);
  if (git(['rev-parse', '--verify', '--quiet', 'HEAD']).status === 1) return { history: [], lifecycle: [], final: null };
  const revisions = (extra) => {
    const log = git(['log', '--reverse', '--topo-order', ...extra, '--format=%H%x09%ct', '--', ...paths]);
    if (log.status !== 0) throw new Error(`cannot read task history: ${reason(log)}`);
    return log.stdout.trim().split('\n').filter(Boolean).map((line) => {
      const [commit, seconds] = line.split('\t');
      return { commit, seconds: Number(seconds) };
    });
  };
  const history = revisions([]), lifecycle = revisions(['--first-parent']);
  const commits = [...new Set([...history, ...lifecycle].map((r) => r.commit)), 'HEAD'];
  const queries = commits.flatMap((commit) => paths.map((path) => ({ commit, object: `${commit}:${path}` })));
  // One blob reader per task, rather than a git process for each revision (including absent archive paths).
  const batch = git(['cat-file', '--batch'], { input: queries.map((q) => q.object).join('\n') + '\n', encoding: null });
  if (batch.status !== 0) throw new Error(`cannot read task revisions: ${reason({ ...batch, stderr: batch.stderr?.toString(), stdout: '' })}`);
  const snapshots = new Map();
  let offset = 0;
  for (const { commit } of queries) {
    const end = batch.stdout.indexOf(10, offset);
    const header = batch.stdout.subarray(offset, end).toString();
    offset = end + 1;
    if (header.endsWith(' missing')) continue;
    const [, type, bytes] = header.split(' '), size = Number(bytes);
    if (end < 0 || type !== 'blob' || !Number.isInteger(size) || size < 0 || offset + size >= batch.stdout.length) {
      throw new Error('cannot read task revisions: invalid git blob response');
    }
    const { fm } = parseTask(batch.stdout.subarray(offset, offset + size).toString('utf8'));
    offset += size + 1;
    if (fm?.id === id && !snapshots.has(commit)) snapshots.set(commit, fm);
  }
  const withTask = (rows) => rows.filter((r) => snapshots.has(r.commit)).map((r) => ({ ...r, fm: snapshots.get(r.commit) }));
  return { history: withTask(history), lifecycle: withTask(lifecycle), final: snapshots.get('HEAD') ?? null };
}

/** Report-local shared reads; each task still gets Git's path-specific history simplification. */
function reportHistories(b, ids) {
  const git = (args, options = {}) => {
    const r = spawnSync('git', ['-C', b.root, ...args], {
      encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GIT_LITERAL_PATHSPECS: '1' }, ...options,
    });
    if (r.status !== 0) throw new Error(`cannot read task history: ${reason({ ...r, stderr: r.stderr?.toString() })}`);
    return r.stdout;
  };
  const empty = () => ({ history: [], lifecycle: [], final: null });
  const head = spawnSync('git', ['-C', b.root, 'rev-parse', '--verify', '--quiet', 'HEAD'], { encoding: 'utf8' });
  if (head.status === 1 || !ids.length) return new Map(ids.map((id) => [id, empty()]));
  if (head.status !== 0) throw new Error(`cannot read task history: ${reason(head)}`);
  const tip = head.stdout.trim(), { dir } = gitFolder(b);
  const paths = taskHistoryPaths(b, ids);
  const wanted = new Set([...paths.values()].flat());
  // No path simplification here: a task may follow a different parent from its neighbour at the same merge.
  const revisions = git(['log', '--reverse', '--topo-order', '--format=%H %ct %P', tip]).trim().split('\n').map((line) => {
    const [commit, seconds, ...parents] = line.trim().split(/ +/);
    return { commit, seconds: Number(seconds), parents, edges: [] };
  });
  const byCommit = new Map(revisions.map((r) => [r.commit, r]));
  const edges = [];
  for (const r of revisions) {
    for (const parent of r.parents.length ? r.parents : [null]) {
      const edge = { commit: r.commit, parent, changes: new Map() };
      r.edges.push(edge);
      edges.push(edge);
    }
  }
  // Explicit parent pairs give every merge comparison, including the empty (TREESAME) ones. diff-tree
  // echoes our non-revision marker lines, so an empty comparison still has an unambiguous owner.
  const input = edges.map((e, i) => `pair ${i}\n${e.commit}${e.parent ? ` ${e.parent}` : ''}\n`).join('');
  const diff = git(['diff-tree', '--stdin', '--root', '-r', '-z', '--no-abbrev', '--no-renames', '--no-commit-id', '--', dir || '.'], { input });
  const tokens = diff.split('\0');
  let edge;
  for (let i = 0; i < tokens.length; i++) {
    let token = tokens[i];
    while (token.startsWith('pair ')) {
      const end = token.indexOf('\n');
      edge = edges[Number(token.slice(5, end))];
      token = token.slice(end + 1);
    }
    if (!token) continue;
    const [, , , object] = token.split(' '), path = tokens[++i];
    if (!edge || !token.startsWith(':') || !path || !object) throw new Error('cannot read task history: invalid git diff response');
    if (wanted.has(path)) edge.changes.set(path, /^0+$/.test(object) ? null : object);
  }
  const changed = (e, taskPaths) => taskPaths.some((path) => e.changes.has(path));
  const objectAt = (commit, path) => {
    for (let r = byCommit.get(commit); r; r = byCommit.get(r.parents[0])) {
      if (r.edges[0].changes.has(path)) return r.edges[0].changes.get(path);
    }
    return null;
  };
  const lineage = new Set();
  for (let r = byCommit.get(tip); r; r = byCommit.get(r.parents[0])) lineage.add(r.commit);
  const selected = new Map(), objects = new Set();
  for (const [id, taskPaths] of paths) {
    const visited = new Set(), included = new Set(), pending = [tip], parents = new Map();
    while (pending.length) {
      const commit = pending.pop();
      if (visited.has(commit)) continue;
      visited.add(commit);
      const r = byCommit.get(commit);
      if (!r) continue;
      const same = r.edges.find((e) => !changed(e, taskPaths));
      if (!same) included.add(commit);
      // Default git log follows only the first TREESAME parent; otherwise it walks every parent.
      const retained = same ? (same.parent ? [same.parent] : []) : r.parents;
      parents.set(commit, retained);
      pending.push(...retained);
    }
    // Git's graph-order topo walk uses a stack of ready commits, pushing parents in their original
    // order. Sort after task-specific pruning: an excluded branch must not delay a mint revision.
    const children = new Map([...parents.keys()].map((commit) => [commit, 0]));
    for (const retained of parents.values()) for (const parent of retained) children.set(parent, children.get(parent) + 1);
    const ready = [tip], history = [];
    while (ready.length) {
      const commit = ready.pop();
      if (included.has(commit)) history.push(byCommit.get(commit));
      for (const parent of parents.get(commit) ?? []) {
        const remaining = children.get(parent) - 1;
        children.set(parent, remaining);
        if (!remaining) ready.push(parent);
      }
    }
    history.reverse();
    const lifecycle = revisions.filter((r) => lineage.has(r.commit) && changed(r.edges[0], taskPaths));
    const snapshots = new Map();
    for (const commit of new Set([...history, ...lifecycle].map((r) => r.commit).concat(tip))) {
      const blobs = taskPaths.map((path) => objectAt(commit, path));
      snapshots.set(commit, blobs);
      for (const blob of blobs) if (blob) objects.add(blob);
    }
    selected.set(id, { history, lifecycle, snapshots });
  }
  const blobs = new Map();
  if (objects.size) {
    const batch = git(['cat-file', '--batch'], { input: [...objects].join('\n') + '\n', encoding: null });
    let offset = 0;
    for (const object of objects) {
      const end = batch.indexOf(10, offset), header = batch.subarray(offset, end).toString();
      const [, type, bytes] = header.split(' '), size = Number(bytes);
      offset = end + 1;
      if (end < 0 || type !== 'blob' || !Number.isInteger(size) || size < 0 || offset + size >= batch.length) {
        throw new Error('cannot read task revisions: invalid git blob response');
      }
      blobs.set(object, parseTask(batch.subarray(offset, offset + size).toString('utf8')).fm);
      offset += size + 1;
    }
  }
  return new Map([...selected].map(([id, { history, lifecycle, snapshots }]) => {
    const snapshot = (commit) => snapshots.get(commit)?.map((object) => blobs.get(object)).find((fm) => fm?.id === id) ?? null;
    const withTask = (rows) => rows.flatMap(({ commit, seconds }) => {
      const fm = snapshot(commit);
      return fm ? [{ commit, seconds, fm }] : [];
    });
    return [id, { history: withTask(history), lifecycle: withTask(lifecycle), final: snapshot(tip) }];
  }));
}

const criterionTexts = (fm) => (fm.acceptance_criteria ?? []).map(({ id, text }) => ({ id, text }));
function scopeChanges(mint, final) {
  const before = criterionTexts(mint), after = criterionTexts(final);
  const byId = new Map(before.map((a) => [a.id, a]));
  const ids = new Set(after.map((a) => a.id));
  const depsBefore = new Set(mint.depends_on ?? []), depsAfter = new Set(final.depends_on ?? []);
  return {
    criteria: {
      added: after.filter((a) => !byId.has(a.id)), removed: before.filter((a) => !ids.has(a.id)),
      reworded: after.filter((a) => byId.has(a.id) && byId.get(a.id).text !== a.text)
        .map((a) => ({ id: a.id, before: byId.get(a.id).text, after: a.text })),
    },
    depends_on: { added: [...depsAfter].filter((d) => !depsBefore.has(d)), removed: [...depsBefore].filter((d) => !depsAfter.has(d)) },
  };
}

/** The same provenance filter for open rows and historical actuals. */
export function originMatcher(origin) {
  let field = 'by', value = origin;
  if (origin?.includes(':')) [field, value] = [origin.slice(0, origin.indexOf(':')), origin.slice(origin.indexOf(':') + 1)];
  if (origin && (!['by', 'program', 'run', 'unit', 'via', 'drain'].includes(field) || !value ||
      (field === 'by' && !['agent', 'operator'].includes(value)) || (field === 'via' && !['seedling', 'einstein', 'drain'].includes(value)))) {
    throw new Error('origin filter: agent, operator, program:<id>, run:<id>, unit:<n>, drain:<id> or via:seedling|einstein|drain');
  }
  return row => !origin || (row.origin && String(row.origin[field]) === value);
}

/** Read-only estimates against actuals. Missing or shallow history remains unknown, never a zero estimate. */
export function actualsReport(b, { kind = null, origin = null } = {}) {
  const matches = originMatcher(origin);
  const shallow = spawnSync('git', ['-C', b.root, 'rev-parse', '--is-shallow-repository'], { encoding: 'utf8' });
  if (shallow.status !== 0) throw new Error(`cannot read repository history: ${reason(shallow)}`);
  const rows = ledger(b).all.filter((r) => CLOSED.includes(r.status) && (!kind || r.kind === kind) && matches(r));
  const histories = reportHistories(b, rows.map((r) => r.id));
  return rows.map((r) => {
    const { history, lifecycle, final: head } = histories.get(r.id);
    const complete = shallow.stdout.trim() === 'false' && history.length > 0;
    const mint = complete ? history[0] : null;
    const final = CLOSED.includes(head?.status) ? head : null;
    let close = null, reopen = 0, previous = null;
    for (const revision of lifecycle) {
      const closed = CLOSED.includes(revision.fm.status);
      if (closed && !CLOSED.includes(previous)) close = revision;
      if (OPEN.includes(revision.fm.status) && CLOSED.includes(previous)) reopen++;
      previous = revision.fm.status;
    }
    if (!final || !complete) close = null;
    return {
      id: r.id, title: r.title, status: r.status, kind: r.kind, origin: r.origin, actuals: r.actuals,
      history_complete: complete, mint_commit: mint?.commit ?? null, close_commit: close?.commit ?? null,
      minted_at: mint ? new Date(mint.seconds * 1000).toISOString() : null,
      closed_at: close ? new Date(close.seconds * 1000).toISOString() : null,
      points_mint: mint?.fm.points ?? null, points_close: final?.points ?? null,
      ...(mint && final ? scopeChanges(mint.fm, final) : { criteria: null, depends_on: null }),
      days_open: mint && close ? Math.round((close.seconds - mint.seconds) / 864) / 100 : null,
      reopen_count: complete ? reopen : null,
    };
  });
}

/**
 * The frozen archive's own reading, kept as the reference the equivalence test (tests/backlog-landings.test.mjs)
 * holds statusLandings to; nothing else reads it. When each task file under archive/ landed on the current branch:
 * { <path>: { at: epoch ms, pr: number|null } } from the newest first-parent commit that added it, a merge or squash
 * commit for a task closed in its own pull request. One git call for the whole archive; a move not yet committed
 * has no entry, and a task closed where it sits has none either.
 */
export function archiveLandings(b) {
  const { dir, named } = gitFolder(b);
  const r = spawnSync('git', ['-C', b.root, 'log', '--first-parent', '--no-renames', '--diff-filter=AD', '--name-status', '--format=%x00%cI%n%s', '--',
    join(dir, ARCHIVE)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const landed = new Map();
  if (r.status !== 0) return landed;
  for (const entry of r.stdout.split('\0').slice(1)) {
    const [date, subject, ...files] = entry.split('\n').filter(Boolean);
    const pr = prOf(subject);
    for (const change of files) {
      const [status, path] = change.split('\t'), file = named(path);
      // A committed reopen removes the old landing: an uncommitted re-close cannot inherit its PR.
      if (!landed.has(file)) landed.set(file, status === 'A' ? { at: Date.parse(date), pr } : null);
    }
  }
  return landed;
}

/** The pull request a first-parent commit landed: a merge commit's subject, or a squash's trailing "(#n)". */
function prOf(subject) {
  const match = /^Merge pull request #(\d+) from /.exec(subject) ?? /\(#(\d+)\)$/.exec(subject); // safety-allow: regular-expression matches, no child process
  return match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) > 0 ? Number(match[1]) : null;
}

const CLOSED_STATUS_LINE = `^status: (${CLOSED.join('|')})`;

/**
 * When each task file closed on the current branch, read from status rather than location: { <path>: { at, pr } }
 * from the newest first-parent commit whose patch set a closed status on the file (an older close's move into
 * archive/ set it on the file at its new path; a close in place sets it where the file is). A commit that removed
 * the closed status (a reopen, or the old copy of a moved file) clears it, so the two readings agree over the frozen
 * archive (tests/backlog-landings.test.mjs) and this one also sees a task closed where it sits. One git call, patch
 * text limited to the status lines by the pickaxe: the `status: DONE` line the CLI writes, so a close hand-written
 * as a flow mapping (which the CLI's own close refuses to edit) has no landing. A close not yet committed has none.
 */
export function statusLandings(b) {
  const { dir, named } = gitFolder(b);
  const r = spawnSync('git', ['-C', b.root, 'log', '--first-parent', '--no-renames', '-p', `-G${CLOSED_STATUS_LINE}`, '--format=%x00%cI%n%s', '--',
    dir || '.'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const landed = new Map();
  if (r.status !== 0) return landed;
  const closed = new RegExp(`^([-+])status: (?:${CLOSED.join('|')})\\s*$`);
  for (const entry of r.stdout.split('\0').slice(1)) {
    const lines = entry.split('\n');
    const [date, subject] = lines;
    const pr = prOf(subject);
    let file = null, set = false, removed = false;
    const settle = () => {
      if (file && !landed.has(file) && (set || removed)) landed.set(file, set ? { at: Date.parse(date), pr } : null);
      set = removed = false;
    };
    for (const line of lines.slice(2)) {
      const header = /^diff --git a\/(.+) b\/(.+)$/.exec(line); // safety-allow: regular-expression match on git's own patch header
      if (header) { settle(); file = named(header[2]); continue; }
      const m = closed.exec(line); // safety-allow: regular-expression match on a patch line, no child process
      if (m) { if (m[1] === '+') set = true; else removed = true; }
    }
    settle();
  }
  return landed;
}

/**
 * The routing ledger (backlog_ledger.mjs) over this backlog's closed tasks: points at mint from the task's committed
 * history (null in a shallow clone), usage and throttled from the run folder under this checkout's runs dir when it
 * is here, and a dispatched session's cycle from its transcript on this machine to the commit that landed its close
 * (statusLandings). Reads only; writes nothing.
 */
export function routingLedger(b, { since = null, ci = false, env = process.env } = {}) {
  const shallow = spawnSync('git', ['-C', b.root, 'rev-parse', '--is-shallow-repository'], { encoding: 'utf8' });
  const complete = shallow.status === 0 && shallow.stdout.trim() === 'false';
  const runs = runsDirOf(env, b.root);
  let landings = null;
  const rows = ledgerRows(ledger(b).all, {
    since,
    mintPoints: (id) => (complete ? taskHistory(b, id).history[0]?.fm.points ?? null : null),
    unitEnd: (run, unit) => (runs && validRunId(run) && positive(unit) ? unitUsage(readLines(runPath(runs, run)), unit) : null),
    sessionStart: sessionStarts({ main: mainCheckout(b.root), cwd: b.root, env }),
    landing: (r) => (CLOSED.includes(r.status) ? (landings ??= statusLandings(b)).get(r.file) ?? null : null),
  });
  const dir = env.ORBIT_STATE_DIR ? join(env.ORBIT_STATE_DIR, 'dispatch') : join(mainCheckout(b.root), '.orbit', 'dispatch');
  const all = ledger(b).all, reviews = reviewLines(dir);
  const reviewed = applyReviews(rows, { reviewsFor: (pr) => reviews.filter((l) => l.pr === pr), sessionOf: (id) => all.find((r) => r.id === id)?.actuals?.session ?? null });
  const file = join(dir, 'outcomes.jsonl');
  // Unlike optional review annotations, a torn outcome log must not expose an older green snapshot.
  const records = !existsSync(file) ? [] : readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).map((line, i) => {
    try {
      const record = JSON.parse(line);
      if (!record || typeof record !== 'object' || Array.isArray(record) || !TASK_ID.test(record.task)
        || !positive(record.pr)) throw new Error('missing task/PR identity');
      return record;
    } catch { throw new Error(`outcomes.jsonl line ${i + 1}: invalid objective outcome record`); }
  });
  return applyOutcomes(ci ? ledgerCi(reviewed, { cwd: b.root, env }) : reviewed, { records, tasks: all });
}

/** The review log's lines; a missing log is none and a malformed line is left out. */
function reviewLines(dir) {
  const file = join(dir, 'reviews.jsonl');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').flatMap((line) => {
    try { const l = JSON.parse(line); return l && typeof l === 'object' ? [l] : []; } catch { return []; }
  });
}

function actualsText(rows) {
  if (!rows.length) return '(no closed tasks)';
  const ids = (items) => items.map((a) => a.id ?? a).join(',') || '-';
  const cells = rows.map((r) => [
    r.id, r.status, r.kind ?? '?', r.origin ? Object.entries(r.origin).map(([k, v]) => `${k}=${v}`).join(',') : '?',
    `${r.points_mint ?? '?'} → ${r.points_close ?? '?'}`,
    r.criteria ? `+${ids(r.criteria.added)} -${ids(r.criteria.removed)} ~${ids(r.criteria.reworded)}` : '?',
    r.depends_on ? `+${ids(r.depends_on.added)} -${ids(r.depends_on.removed)}` : '?',
    String(r.days_open ?? '?'), String(r.reopen_count ?? '?'),
    r.actuals ? Object.entries(r.actuals).map(([k, v]) => `${k}=${v}`).join(',') : '?',
  ]);
  const header = ['ID', 'STATUS', 'KIND', 'ORIGIN', 'POINTS MINT → CLOSE', 'CRITERIA +ADDED -REMOVED ~REWORDED', 'DEPENDS +ADDED -REMOVED', 'DAYS', 'REOPENS', 'ACTUALS'];
  const widths = header.map((h, i) => Math.max(h.length, ...cells.map((c) => c[i].length)));
  return [header, ...cells].map((c) => c.map((v, i) => v.padEnd(widths[i])).join('  ').trimEnd()).join('\n');
}

async function main(argv) {
  if (argv.some(a => ['--help', '-h'].includes(a)) || argv[0] === 'help') return operatorHelp('backlog');
  const [cmd, ...rest] = argv;
  const { values: o, positionals: pos } = parseArgs({
    args: rest, allowPositionals: true,
    options: { detail: { type: 'string' }, ci: { type: 'boolean' }, json: { type: 'boolean' }, actionable: { type: 'boolean' }, type: { type: 'string' }, owner: { type: 'string' }, stream: { type: 'string' }, points: { type: 'string' }, 'depends-on': { type: 'string' }, summary: { type: 'string' }, reason: { type: 'string' }, untagged: { type: 'boolean' }, undo: { type: 'boolean' }, run: { type: 'string' }, unit: { type: 'string' }, mermaid: { type: 'boolean' }, width: { type: 'string' }, kind: { type: 'string' }, origin: { type: 'string' }, since: { type: 'string' }, gate: { type: 'string' }, incumbent: { type: 'string' }, 'run-checks': { type: 'boolean' }, strict: { type: 'boolean' }, last: { type: 'string' }, 'dry-run': { type: 'boolean' } },
  });
  const b = backlogOf();
  const out = (data, text) => (o.json ? JSON.stringify({ ok: true, data }) : text);
  switch (cmd) {
    case 'list': {
      const l = ledger(b);
      const types = o.type ? o.type.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean) : null;
      const matches = originMatcher(o.origin);
      const rows = (o.actionable ? actionable(l) : l.rows).filter((r) => (!types || types.includes(r.type)) && matches(r));
      return out(rows, table(rows));
    }
    case 'blockers': { const d = blockers(ledger(b)); return out(d, d.map((x) => `${x.id}  ${x.reasons.map((r) => r.detail ?? `waits on ${r.edges.map((e) => e.id).join(', ')}`).join('; ')}`).join('\n')); }
    case 'unblockers': { const d = unblockers(ledger(b)); return out(d, d.map((x) => `${x.id}  unblocks ${x.direct.length} directly, ${x.transitive.length} more after`).join('\n')); }
    case 'map': {
      const { rows, statusOf } = ledger(b);
      const d = blockerMap(rows, { operator: b.operator, statusOf });
      if (o.mermaid) return mermaid(d, rows).join('\n');
      return out(d, mapText(d, rows, Number(o.width) || process.stdout.columns || 80));
    }
    case 'show': {
      const id = String(pos[0] ?? '').toUpperCase();
      const r = ledger(b).all.find((x) => x.id === id);
      if (!r) throw new Error(`no task ${pos[0] ?? '(no id given)'} under ${b.rel}`);
      return out(r, showText(r));
    }
    case 'delivery-map': {
      const id = String(pos[0] ?? '').toUpperCase();
      const map = deliveryMap(id, ledger(b).all);
      if (!map) throw Object.assign(new Error(`no task ${pos[0] ?? '(no id given)'} under ${b.rel} or ${b.rel}/${ARCHIVE}`), { exitCode: 2 });
      return out(map, deliveryMapText(map));
    }
    case 'ready': {
      const id = String(pos[0] ?? '').toUpperCase();
      const r = ledger(b).all.find((x) => x.id === id);
      if (!r) throw new Error(`no task ${pos[0] ?? '(no id given)'} under ${b.rel}`);
      const verdict = CLOSED.includes(r.status)
        ? { ready: false, unknown: false, reasons: [{ code: 'closed', detail: `status ${r.status}` }] }
        : readiness(r, { requireSpec: loadProject(b.root, { fromMain: false }).backlog?.requireSpec === true });
      if (!verdict.ready) process.exitCode = 1;
      if (!o.json) for (const w of verdict.warnings ?? []) process.stderr.write(`${id}: warning: ${w.code}: ${w.detail}\n`);
      return out(verdict, verdict.ready ? `${id}: ready to dispatch` : `${id}: not ready to dispatch: ${verdict.reasons.map(r => `${r.code}${r.criterion ? ` (${r.criterion})` : ''}: ${r.detail}`).join('; ')}`);
    }
    case 'new': {
      const r = create(b, {
        title: pos.join(' '), type: o.type, owner: o.owner, stream: o.stream, summary: o.summary,
        points: o.points == null ? null : Number(o.points),
        dependsOn: o['depends-on'] ? o['depends-on'].split(',').map((s) => s.trim().toUpperCase()).filter(Boolean) : [],
        origin: originOf(process.env, b.root),
      });
      return out(r, `${r.id}\t${r.file}`);
    }
    case 'status': { const r = setStatus(b, String(pos[0] ?? '').toUpperCase(), String(pos[1] ?? '').toUpperCase(), o.reason ?? null); return out(r, `${r.id} ${r.status} (${r.file})`); }
    case 'type': { const r = setType(b, String(pos[0] ?? '').toUpperCase(), pos[1]); return out(r, `${r.id} type ${r.type} (${r.file})`); }
    case 'kind': {
      if (o.untagged) {
        const d = untagged(b);
        return out(d, d.map((x) => `${x.id}  ${x.missing[0] === 'kind' ? (x.kind ? `kind ${x.kind} is not a kind` : 'no kind') : `${x.kind}: uncovered ${x.missing.join(', ')}`}`).join('\n') || '(every open task covers its kind)');
      }
      const r = setKind(b, String(pos[0] ?? '').toUpperCase(), String(pos[1] ?? ''));
      return out(r, `${r.id} kind ${r.kind} (${r.file})${r.added.length ? `: added ${r.added.map((a) => `${a.id} (${a.covers})`).join(', ')}, the template's defaults: sharpen their text and check` : ''}${r.starter ? '; added a starter spec block: fill effects.writes, consequence and complexity before lint passes' : ''}`);
    }
    case 'ac': {
      const r = setDone(b, String(pos[0] ?? '').toUpperCase(), pos[1] == null ? '' : String(pos[1]), !o.undo);
      return out(r, `${r.id} ${r.ac} ${r.done ? 'done' : 'not yet'} (${r.file})`);
    }
    case 'route': {
      const r = setRoute(b, String(pos[0] ?? '').toUpperCase(), pos[1] == null ? '' : String(pos[1]), o.detail ?? '', { undo: Boolean(o.undo) });
      return out(r, r.route ? `${r.id} routed ${r.route.class} to ${r.owner} (${r.file})` : `${r.id} route cleared (${r.file})`);
    }
    case 'done': {
      const actuals = closeActuals(process.env, b.root, { run: o.run ?? null, unit: o.unit ?? null, task: String(pos[0] ?? '').toUpperCase() });
      const r = setStatus(b, String(pos[0] ?? '').toUpperCase(), 'DONE', null, { actuals });
      return out(r, `${r.id} DONE (${r.file})`);
    }
    case 'actuals': {
      const rows = actualsReport(b, { kind: o.kind, origin: o.origin });
      return out(rows, actualsText(rows));
    }
    case 'reconcile': {
      const { reconcileBacklog, reconcileText } = await import('./reconcile_actuals.mjs');
      const last = o.last == null ? 40 : Number(o.last);
      if (!Number.isInteger(last) || last < 1) throw new Error('--last must be a positive integer');
      const report = reconcileBacklog(b, { last, dryRun: Boolean(o['dry-run']), ids: pos.map((x) => x.toUpperCase()) });
      return out(report, reconcileText(report));
    }
    case 'ledger': {
      const rows = routingLedger(b, { since: o.since ?? null, ci: o.ci ?? false });
      if (o.gate !== undefined) { const g = gateReport(rows, o.gate, { incumbent: o.incumbent ?? null }); return out(g, gateText(g)); }
      if (o.incumbent !== undefined) throw new Error('--incumbent goes with --gate');
      return out(rows, ledgerText(rows));
    }
    case 'lint': {
      const warnings = [];
      const errs = lint(b, warnings);
      if (!o.json && (errs.length || !o['run-checks'])) for (const message of warnings) process.stderr.write(`warning: ${message}\n`);
      if (errs.length) { process.exitCode = 1; return o.json ? JSON.stringify({ ok: false, errors: errs, ...(warnings.length ? { warnings } : {}) }) : errs.join('\n'); }
      if (o['run-checks']) {
        if (pos.length > 1) throw new Error('usage: backlog_cli.mjs lint --run-checks [<id>] [--strict] [--json]');
        warnings.push(...await checkStrength(b, pos[0]?.toUpperCase()));
        const rejected = Boolean(o.strict && warnings.some(w => w.startsWith('check already passes:')));
        if (rejected) process.exitCode = 1;
        return o.json ? JSON.stringify({ ok: !rejected, data: warnings })
          : [...warnings, `ok: ${readTasks(b).length} task file(s) under ${b.rel}`].join('\n');
      }
      return out(warnings, `ok: ${readTasks(b).length} task file(s) under ${b.rel}`);
    }
    default:
      throw new Error('usage: backlog_cli.mjs list [--actionable] [--json] | blockers --json | unblockers --json | map [--json|--mermaid] [--width n] | show <id> [--json] | delivery-map <id> [--json] | ready <id> [--json] | new <title> [--type CODE] | status <id> <STATUS> | type <id> <CODE> | kind <id> <kind> | kind --untagged [--json] | ac <id> <AC-id> [--undo] | route <id> <class> --detail <why> | route <id> --undo | done <id> [--run <run-id> --unit <n>] | actuals [--kind kind] [--origin origin] [--json] | ledger [--json] [--ci] [--since YYYY-MM-DD] | ledger --gate <harness>/<model> [--incumbent <harness>/<model>] [--json] | lint');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Finish synchronous task writes and release the active lock before exiting; the legacy reservation stays.
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(signal, () => {
    // One failed census must not skip other checks or replace the signal's exit status.
    for (const kill of activeChecks) {
      try { kill(); }
      catch (e) { process.stderr.write(`backlog: ${signal} cleanup: ${e.message}\n`); }
    }
    process.exit(code);
  });
  try {
    const text = await main(process.argv.slice(2));
    if (text) process.stdout.write(`${text}\n`);
    if (['new', 'status', 'type', 'kind', 'ac', 'route', 'done'].includes(process.argv[2]) && !process.exitCode) {
      const { notifyMutation } = await import('../lib/backlog-state.mjs');
      await notifyMutation(backlogOf().root);
    }
  } catch (e) {
    if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify({ ok: false, error: e.message })}\n`);
    process.stderr.write(`backlog: ${e.message}\n`);
    process.exit(e.exitCode ?? 1);
  }
  // Deliver signals queued during the synchronous command before the process would otherwise exit naturally.
  await new Promise(resolve => setImmediate(resolve));
}
