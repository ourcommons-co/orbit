#!/usr/bin/env node
// router.mjs: the `orbit router` families. `request` builds the production route input (docs/ROUTER.md, "The route
// input"), reading the project's live sources through lib/router/request.mjs's readers: the project's backlog CLI for
// rows and the routing ledger (Orbit's launch records when the CLI has no `ledger`), the hold scan and live batch
// claims for competing work, .orbit/router/ in the main checkout for the operator's grants, and the account windows for
// availability. It writes the one file it is told to and nothing else: no selection, no launch, no plan.
// `report` reads the shared launch log and cached ledger rows (lib/router/report.mjs); --fresh waits for a walk.
// `gate record|except|show` keeps the operator's gate records (lib/router/gates.mjs; docs/ROUTER.md, "Operator modes").
// A record is the operator's statement that a gate's evidence passed or did not, and an exception that G2, G3 or G4 goes
// without it, so both refuse inside an agent session, as orbit review does. Showing is read-only and open to anyone.
// `grant <kind>|show|withdraw` keeps the records the Router decides from, on the same rule (lib/router/grants.mjs;
// docs/ROUTER.md, "Operator grants").
// `severity <base> <head>` prints a change's severity tier with every reason (ops/router_severity.mjs; docs/ROUTER.md,
// "Severity tiers"). It reads two commits and writes nothing, so it is open to anyone.
import { offlineSmallTask } from '../lib/router/characterization.mjs';
import { spawnSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { HARNESSES } from '../chain/harnesses.mjs';
import { isMain } from '../lib/is-main.mjs';
import { boundedText, plainData } from '../lib/durable-plan.mjs';
import { readBoundedJson } from '../lib/durable-plan-store.mjs';
import { DECLARED } from '../lib/router/eligibility.mjs';
import { appendGateRecord, gateException, gateRecord, gateView } from '../lib/router/gates.mjs';
import { KINDS, grantView, readStore, recordGrant, withdrawGrant } from '../lib/router/grants.mjs';
import { AUTOMATIC_GATES } from '../lib/router/modes.mjs';
import { requalify } from '../lib/router/requalify.mjs';
import { routerReport, reportText } from '../lib/router/report.mjs';
import { routeInput } from '../lib/router/request.mjs';
import { launchContext } from '../lib/router/launch-log.mjs';
import { ledgerForReport, readLedger } from '../lib/router/report-cache.mjs';
import { loadProject, mainCheckout, pmAuthority, readConfig } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { operatorSession } from '../plugin/lib/worktree-owner.mjs';
import { agentAncestors, collect } from './agent_holds.mjs';
import { batchRunsDir, scanBatchClaims } from './batch_claims.mjs';
import { carriesToken, holdBinds, taskToken } from './backlog_view.mjs';
import { agentSession } from './dispatch_review.mjs';
import { planCacheFile } from './plan-limits.mjs';
import { claudePlan, codexLimits, paths } from './tokens.mjs';
import { practicalInput } from '../lib/router/practical.mjs';
import { DEEPSEEK_RETIRED, POLICY_VERSION, practicalPolicy } from '../lib/router/profiles.mjs';
import { activationPreview, writeActivation, readActivation } from '../lib/router/activation.mjs';
import { requireProjectGuards } from '../lib/router/project-guards.mjs';
import { prepareGoogleHome, prepareGoogleSubHome, prepareOpenaiHome } from '../lib/router/provider-home.mjs';
import { readBudget, budgetSummary, reconcilePaid } from '../lib/router/budget.mjs';
import { childRequest, childRouteInput, childTemplate, findSessionParent } from '../lib/router/children.mjs';

/**
 * The parent grant a child command acts under: the launch's ORBIT_ROUTER_PARENT, else, in a background session whose
 * process has none of the launch's environment, the parent its job owns (Claude Code's own CLAUDE_CODE_SESSION_ID).
 */
const childParent = (env, cwd) => env.ORBIT_ROUTER_PARENT
  || findSessionParent(mainCheckout(cwd), env.CLAUDE_CODE_SESSION_ID, { env });
import { runManagedChild, managedChildText } from '../lib/router/managed-child.mjs';
import { existsSync, readFileSync, lstatSync } from 'node:fs';
import { severityText } from '../lib/router/severity.mjs';
import { severity } from './router_severity.mjs';
import { integrationReviewText, redactSeatResult, runSeat, runSeatRange, seatText } from '../lib/router/seat.mjs';
import { pollSeat, pollText, watchSeat } from '../lib/router/seat-trigger.mjs';

const USAGE = `usage: orbit router request <task-id> --role <role> --out <file> [--ledger-cached] [--harness <h>] [--boundary manual|headless|batch-plan|child] [--input <child-contract.json>] [--session <id>] [--declare <field>=<value>]... [--tool <name>]... [--permission <name>]... [--dispatch <file.json>]
       orbit router activate --policy orbit-best-guess-v2 [--settings <file.json>] [--days <n>] [--check] [--json]
       orbit router provider-home --provider openai|google|google-sub [--home <dedicated-dir>] [--check]
       orbit router child request --input <child-contract.json> [--json]
       orbit router child run --input <child-contract.json> [--json] [--reconcile <codex-thread-id>]
       orbit router child template [--mechanism managed|native]
       orbit router usage show|settle [--id <reservation>] [--usd <amount>] [--reference <provider-evidence>]
       orbit router requalify --settings <file> [--check] [--harness claude|codex]
       orbit router guard-check --provider openai|mirror [--dir <worktree>]
       orbit router report [--since <days>] [--fresh] [--json]
       orbit router severity <base> <head> [--task <id>]... [--json]
       orbit router seat run <pr> [--task <id>]... [--author <harness>] [--reviewer <harness>] [--no-load-slot] [--json]
       orbit router seat run --range <base>..<head> [--commit <sha>]... [--author <harness>]... [--member <json>]... [--drain <id>] [--initiative <id>] [--out <file>] [--reviewer <harness>] [--no-load-slot] [--json]
       orbit router seat poll [--no-load-slot] [--json]
       orbit router seat watch [--once] [--interval <seconds>] [--no-load-slot] [--json]
       orbit router gate record <G1..G7> pass|fail|inconclusive --evidence <ref> --expires <date> [--surface <s>]
       orbit router gate except <G2|G3|G4> --reference <ref> --expires <date> --surface <s>
       orbit router gate show [--surface <s>] [--json]
       orbit router grant qualification --harness <h> --model <m> [--effort <e>] --role <r>... --consequence low|high --tool <t>... --permission <p>... --authority evidence|operator-exception --reference <ref> --expires <date> [--policy-version <v>] [--pin-build <v>] [--pin-alias-target <m>] [--pin-effort-semantics <v>] [--pin-permission <p>]...
       orbit router grant incumbent --harness <h> --model <m> --reference <ref>
       orbit router grant exception --harness <h> --model <m> --role <r>... --reference <ref>
       orbit router grant bound --harness <h> --reference <ref>
       orbit router grant fallback --harness <h> --model <m> [--effort <e>] --role <r>... --consequence low|high --reference <ref> --expires <date>
       orbit router grant boundary --harness <h> --mechanism native|managed --build <v> --reference <probes section>
       orbit router grant bugbash --initiative <EN> --max-attempts <n> --ladder <profile>... --reference <decision> --expires <date>
       orbit router grant show [--json]
       orbit router grant withdraw <kind> <id> --reference <why>`;
const REQUEST_BOUNDARIES = ['manual', 'headless', 'batch-plan', 'child'];
const DISPATCH_FIELDS = ['writer', 'refs', 'fallbacks', 'reason', 'snapshot'];
const BACKLOG_TIMEOUT = 5 * 60_000;   // the ledger walks every closed task's history
const lastLine = (s) => String(s ?? '').trim().split('\n').at(-1);

function parse(argv) {
  const [taskId, ...rest] = argv;
  if (!taskId || taskId.startsWith('--')) throw new Error(USAGE);
  const o = { taskId, declared: {}, tools: [], permissions: [] };
  while (rest.length) {
    const flag = rest.shift();
    if (flag === '--offline-workspace') { o.offlineWorkspace = true; continue; }
    if (flag === '--ledger-cached') { o.ledgerCached = true; continue; }
    const value = rest.shift();
    if (value === undefined || value.startsWith('--')) throw new Error(USAGE);
    if (flag === '--tool') o.tools.push(value);
    else if (flag === '--permission') o.permissions.push(value);
    else if (flag === '--declare') {
      const [field, v] = value.split('=');
      if (!DECLARED[field]?.values.includes(v)) throw new Error(`--declare ${value}: declare ${Object.entries(DECLARED).map(([f, s]) => `${f}=${s.values.join('|')}`).join(', ')}`);
      o.declared[field] = v;
    } else if (['--role', '--out', '--boundary', '--session', '--dispatch', '--harness', '--input'].includes(flag)) o[flag.slice(2)] = value;
    else throw new Error(USAGE);
  }
  if (!o.role || !o.out) throw new Error(USAGE);
  if (o.harness && !Object.hasOwn(HARNESSES, o.harness)) throw new Error(`unknown harness: ${o.harness}`);
  if (o.boundary && !REQUEST_BOUNDARIES.includes(o.boundary)) throw new Error(`--boundary ${o.boundary}: this command builds a root or BATCH request (${REQUEST_BOUNDARIES.join(' or ')})`);
  return o;
}

/** The dispatch's own fields `orbit plan route` takes beside the request and context: copied, never derived here. */
function dispatchFields(file) {
  if (!file) return {};
  try { lstatSync(file); } catch (e) { if (e.code === 'ENOENT') throw new Error(`--dispatch: missing file ${file}`); throw e; }
  const input = readBoundedJson(file);
  const extra = Object.keys(input).filter((k) => !DISPATCH_FIELDS.includes(k));
  if (extra.length) throw new Error(`--dispatch ${file}: ${extra.join(', ')} is not one of ${DISPATCH_FIELDS.join(', ')}`);
  return plainData(input);
}

function childContract(file) {
  // lstat keeps dangling symlinks subject to the bounded reader's trust refusal.
  try { lstatSync(file); } catch (e) { if (e.code === 'ENOENT') throw new Error(`--input: missing file ${file}`); throw e; }
  return readBoundedJson(file);
}

/** One answer from the project's backlog CLI: `{ ok, data }` on stdout, or a throw that says what went wrong. */
function backlogAnswer(cli, root, env, args) {
  const what = `${basename(cli)} ${args.join(' ')}`;
  const r = spawnSync(cli, args, { cwd: root, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: BACKLOG_TIMEOUT });
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  if (r.status !== 0) throw Object.assign(new Error(`${what}: exit ${r.status}: ${lastLine(r.stderr)}`), { answered: true });
  let answer;
  try { answer = JSON.parse(r.stdout); } catch { throw new Error(`${what}: the answer is not JSON`); }
  if (answer?.ok !== true || answer.data === undefined || answer.data === null) throw new Error(`${what}: no data in the answer`);
  return answer.data;
}

/**
 * A backlog row as main has it. A linked worktree may carry its own task's proposed closure (`status: DONE`, conditional
 * on CI), so a CI retry there must not read the branch's status as the task's. Only a task main's CLI answers no for
 * (it ran and exited non-zero: a branch-only draft), or a main with no backlog CLI file, is read from the worktree;
 * a CLI that cannot run or times out throws, so the row is unknown rather than the branch's word.
 */
function mainRow(id, { cli, root, mainCli, main, env }) {
  const args = ['show', id, '--json'];
  if (root === main || !existsSync(mainCli)) return backlogAnswer(cli, root, env, args);
  try { return backlogAnswer(mainCli, main, env, args); }
  catch (e) {
    if (!e.answered) throw e;
    return backlogAnswer(cli, root, env, args);
  }
}

/**
 * The launcher this request is admitted as, or null (docs/PM.md, "Orchestration authority"): `pm` for a PM session's own
 * dispatch where the main checkout's config grants pm.allowDispatch (T-MX7N8ATRB01X), `drain` for the dispatch of a
 * drain a PM session started where it grants pm.allowDrain (T-MX86M83MBNRA): that drain runs in the PM session's shell,
 * so the PM session is its launches' agent ancestor. The launcher is ORBIT_ADMISSION_BY, which only Orbit's own
 * launchers set (ops/agents.zsh _task_headless, ops/drain.mjs), and the rule-bypass guard refuses from any command; the
 * session is ORBIT_SESSION_ROLE=pm. The grant is read from the main checkout whatever checkout asks (pmAuthority), so a
 * worktree's config raises nothing, and a config that does not load grants nothing.
 */
const PM_ADMISSIONS = Object.freeze({ pm: 'allowDispatch', drain: 'allowDrain' });
function pmAdmission(env, main) {
  const by = env.ORBIT_ADMISSION_BY;
  if (env.ORBIT_SESSION_ROLE !== 'pm' || !Object.hasOwn(PM_ADMISSIONS, by)) return null;
  return pmAuthority(main, { home: env.HOME })[PM_ADMISSIONS[by]] === true ? by : null;
}

/**
 * Live work on the task: agents the hold scan finds on a worktree carrying its token, and live batch claims. A hold of
 * an agent above this process is the launcher's own (`launcher: true`), and `admitted: 'pm'` or `admitted: 'drain'` where
 * that launch is a PM session's admitted dispatch or its drain's (pmAdmission); the handout refuses every other launcher
 * (lib/router/eligibility.mjs).
 */
function readHolds(taskId, { root, main, env }) {
  const listed = spawnSync('git', ['-C', root, 'worktree', 'list', '--porcelain'], { encoding: 'utf8', env });
  if (listed.status !== 0) throw new Error(`git worktree list: ${lastLine(listed.stderr)}`);
  const worktrees = listed.stdout.split('\n\n').filter(Boolean).map((block) => ({
    path: /^worktree (.+)$/m.exec(block)?.[1], // safety-allow: regular-expression match, no child process
    branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? '', // safety-allow: regular-expression match, no child process
  }));
  const { agents, holds, processes } = collect({ worktrees: worktrees.map((w) => w.path), main, env });
  const launchers = agentAncestors(processes);
  const admitted = launchers.size ? pmAdmission(env, main) : null;
  const launcher = { launcher: true, ...(admitted && { admitted }) };
  const token = taskToken(taskId), own = new Set(worktrees.filter((w) => carriesToken(w.branch, token) || carriesToken(basename(w.path), token)).map((w) => w.path));
  const out = [];
  for (const h of holds.values()) {
    const a = agents.get(h.key);
    if (a && own.has(h.wt) && holdBinds(h.how, a.status)) {
      out.push({ task: taskId, holder: a.session || h.key, ...(launchers.has(a.pid) && launcher) });
    }
  }
  const { claims, errors } = scanBatchClaims(batchRunsDir(main, env));
  const broken = Object.entries(errors ?? {});
  if (broken.length) throw new Error(`batch runs: ${broken[0].join(': ')}`);
  if (claims[taskId]) out.push({ task: taskId, holder: `batch:${claims[taskId].run}` });
  return out;
}

/** The harness's account windows, the same readings TOKENS and headroom use. A full window is `exhausted`. */
function readAvailability(harness, { env, now }) {
  const { headroom, title } = HARNESSES[harness];
  if (headroom === null) throw new Error(`${title} has no account window to read`);
  const p = paths(env);
  const reading = headroom === 'claudePlan'
    ? claudePlan({ file: join(p.cache, 'claude-rate-limits.json'), cacheFile: planCacheFile(p.cache, 'claude'), now })
    : codexLimits({ root: p.codex, cacheFile: planCacheFile(p.cache, 'codex'), now });
  const used = (reading?.windows ?? []).map((w) => w.pct).filter(Number.isFinite);
  if (!used.length) throw new Error(`${title}: no current window reading`);
  return { state: Math.max(...used) >= 100 ? 'exhausted' : 'available', as_of: reading.as_of ?? null };
}

/**
 * Whether the host lands a bounded headless Codex worker's work. Codex's workspace-write sandbox keeps a linked
 * worktree's git directory read-only, so a worker that commits its own work fails there (index.lock EPERM;
 * docs/research/bounded-codex-worker.md, follow-on 1). Until the host commits, pushes and opens the pull request, a
 * small-fix task (offlineSmallTask) keeps the permission its launcher asked for and gets no sandbox (BF-MX9SL95AZ4AG).
 */
const HOST_LANDS_BOUNDED_WORKERS = false;

/** Read-only chooser input: no advice call, plan, assignment, reservation or launch. */
export function dispatchPreviewInput(task, { cwd, env = process.env, now = Date.now(), permission = 'workspace-write' }) {
  return request([task, '--role', 'implement', '--out', '-', '--boundary', 'headless', '--ledger-cached', '--offline-workspace',
    '--tool', 'read', '--tool', 'shell', '--tool', 'edit', '--permission', permission],
  { cwd, env, now, preview: true, out: () => {}, err: () => {} });
}

function request(argv, { env, cwd, out, err, now, preview = false }) {
  const o = parse(argv);
  if (o.boundary === 'child') {
    const parent = childParent(env, cwd);
    if (!parent || !o.input) throw new Error('child requires a routed parent grant and --input');
    const spec = childContract(resolve(cwd, o.input));
    if (spec.role !== o.role || (o.harness && spec.harness !== o.harness)) throw new Error('child flags must match the frozen contract');
    const input = childRouteInput(parent, spec, { env, now });
    plainData(input);
    writeAtomic(resolve(cwd, o.out), `${JSON.stringify(input)}\n`);
    out(`router: wrote ${o.out}\n`); return 0;
  }
  const dispatch = dispatchFields(o.dispatch);
  const main = mainCheckout(cwd);
  if (!main) throw new Error('orbit router: run inside a project adopted with .orbit/config.json');
  const root = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8', env }).stdout.trim();
  const config = loadProject(readConfig(root) ? root : main, { fromMain: false });
  const cli = resolve(root, config.backlog?.cli ?? join(import.meta.dirname, 'backlog_cli.mjs'));
  const mainConfig = root !== main && readConfig(main) ? loadProject(main, { fromMain: false }) : config;
  const mainCli = resolve(main, mainConfig.backlog?.cli ?? join(import.meta.dirname, 'backlog_cli.mjs'));
  const at = { root, main, env, now };
  const mode = launchContext(root);
  for (const r of mode.reasons) err(`router: ${r.code}: ${r.detail}\n`);
  // Never walk the ledger on a launch's critical path. The shared cache schedules its own bounded refresh.
  const cached = o.ledgerCached ? ledgerForReport(main, { env, now, schedule: !preview }) : null;
  let ledgerRead = cached;
  const practicalActive = practicalPolicy(mode.config.router?.policy) && mode.mode === 'automatic' && readActivation(main, { env, now });
  if (o.ledgerCached && !Array.isArray(cached.rows) && !practicalActive) throw new Error(`input pending: ${cached.why ?? 'ledger refresh pending'}`);
  let taskRow;
  const input = routeInput({
    taskId: o.taskId, role: o.role, boundary: o.boundary, declared: o.declared, requires: { tools: o.tools, permissions: o.permissions }, now,
    session: o.session ?? operatorSession(env)?.session ?? env.CODEX_THREAD_ID ?? null,
    read: {
      // Task and dependency rows are main's: a worktree's proposed closure is not the task's status (BF-MX5MS4ZKCZTA).
      row: (id) => { const row = mainRow(id, { cli, root, mainCli, main, env }); if (id === o.taskId) taskRow = row; return row; },
      ledger: () => {
        if (cached) {
          if (!Array.isArray(cached.rows)) throw new Error(cached.why ?? 'ledger refresh pending');
          return cached.rows;
        }
        ledgerRead = readLedger(main, { cli, cwd: root, env, timeout: BACKLOG_TIMEOUT, label: `${basename(cli)} ledger --json:`, valid: Array.isArray });
        return ledgerRead.rows;
      },
      holds: (id) => readHolds(id, at),
      store: (name) => readStore(main, name),
      availability: (harness) => readAvailability(harness, at),
    },
  });
  if (dispatch.snapshot) {
    input.request.plan = { running: true, revision: o.session, snapshot: dispatch.snapshot };
    delete dispatch.snapshot;
  }
  if (o.harness) {
    // --harness is the operator's harness lock (BF-MX88YPWDYZNB): recorded, so a stage assigned on another harness
    // revises instead of revalidating against this one, and applied before the work's eligible classes are computed.
    // A running BATCH snapshot already pins the engine; the lock stays the snapshot's.
    input.ctx.roster = input.ctx.roster.filter(m => m.harness === o.harness);
    input.sources.roster = { status: 'read', count: input.ctx.roster.length, harness: o.harness };
    if (!input.request.plan?.snapshot) input.request.locks = [{ by: 'operator', harness: o.harness }];
  }
  if (practicalPolicy(mode.config.router?.policy) && o.boundary !== 'manual') {
    const bounded = HOST_LANDS_BOUNDED_WORKERS && practicalActive && o.offlineWorkspace && o.boundary === 'headless'
      && o.role === 'implement' && (!o.harness || o.harness === 'codex') && (preview || root !== main) && offlineSmallTask(taskRow);
    if (bounded) input.request.requires.permissions = ['workspace-write'];
    practicalInput(input, { main, task: taskRow, env, now, harness: o.harness, advice: !preview && !input.request.plan?.snapshot, context: { gitWorktree: preview || root !== main } });
    if (bounded) {
      input.request.work.sandbox = 'workspace-write';
      input.ctx.candidates = input.ctx.candidates.filter(candidate => candidate.harness === 'codex');
      input.ctx.roster = input.ctx.roster.filter(candidate => candidate.harness === 'codex');
    }
  }
  input.sources.mode = { status: 'read', mode: mode.mode, source: mode.mode_source };
  if (cached) input.sources.ledger = { ...input.sources.ledger, as_of: cached.as_of, source: 'ledger-rows.json' };
  if (ledgerRead && input.sources.ledger.status !== 'unknown') input.sources.ledger = {
    ...input.sources.ledger, from: ledgerRead.source ?? null,
    skipped: (ledgerRead.skipped ?? []).slice(0, 32).map(s => ({
      run: s.run == null ? null : boundedText(s.run, 256), why: boundedText(s.why, 1024),
    })),
  };
  for (const source of Object.values(input.sources)) {
    if (typeof source.detail === 'string') source.detail = boundedText(source.detail);
  }
  // Validate the durable handoff in both paths, keeping the runtime predictor only for the preview.
  // Functions never cross the durable JSON handoff; stageRoute reconstructs it.
  const { predictor: _predictor, ...ctx } = input.ctx;
  const file = { ...dispatch, ...input, ctx };
  plainData(file);   // the bound `orbit plan route` reads under: refuse here, not at dispatch
  if (preview) return input;
  writeAtomic(resolve(cwd, o.out), `${JSON.stringify(file)}\n`);
  out(`router: wrote ${o.out}\n`);
  for (const name of input.unknown) out(`router: unknown: ${name}: ${input.sources[name].detail}\n`);
  return 0;
}

/** The main checkout of the adopted project this folder belongs to; the store never lands in an unadopted repository. */
function project(cwd) {
  const main = mainCheckout(cwd);
  if (!main) throw new Error(`${cwd} is not in a Git repository`);
  if (!readConfig(main)) throw new Error(`${main} has not adopted Orbit (no .orbit/config.json)`);
  return main;
}

const rowText = ({ gate, record: r, current }) => (r
  ? `${gate} ${r.verdict} ${current ? 'current' : 'not current'}: ${r.evidence ?? r.reference}; expires ${r.expires_at}${r.surface ? `; surface ${r.surface}` : ''}; recorded ${r.recorded_at}`
  : `${gate} no record, not current`);

/** Automatic in words, for one answer of gateView's. `where` is what the answer covers, or nothing when it is everywhere. */
function automaticText(where, { automatic_gaps: gaps, automatic_excepted: excepted }) {
  const on = where ? ` on ${where}` : '';
  if (gaps.length) return `automatic unavailable${on}: ${gaps.join(', ')}`;
  if (!excepted.length) return `automatic available${on}: G1-G4 current`;
  return `automatic available by exception${on}: ${excepted.join(', ')} excepted; ${AUTOMATIC_GATES.filter((g) => !excepted.includes(g)).join(', ')} current`;
}

function show(main, values, out) {
  const view = gateView(main, { surface: values.surface ?? null });
  if (values.json) { out(`${JSON.stringify(view, null, 2)}\n`); return; }
  const lines = view.gates.map(rowText);
  if (view.unreadable) lines.push(`line ${view.unreadable} of ${view.store} cannot be read: records before it do not count until recorded again`);
  if (view.automatic_by_surface.length) lines.push(...view.automatic_by_surface.map((a) => automaticText(a.surface ?? 'any other surface', a)));
  else lines.push(automaticText(view.surface, view));
  out(`${lines.join('\n')}\n`);
}

/** Exits 2 on a usage error and 1 when a record or an exception is refused. */
function gate(verb, rest, { env, cwd, out, err, now }) {
  if (!['record', 'except', 'show'].includes(verb)) { err(`${USAGE}\n`); return 2; }
  const scoped = { expires: { type: 'string' }, surface: { type: 'string' } };
  const options = verb === 'record' ? { evidence: { type: 'string' }, ...scoped }
    : verb === 'except' ? { reference: { type: 'string' }, ...scoped }
      : { surface: { type: 'string' }, json: { type: 'boolean' } };
  let values, positionals;
  try { ({ values, positionals } = parseArgs({ args: rest, options, allowPositionals: verb !== 'show' })); }
  catch (e) { err(`router: ${e.message}\n${USAGE}\n`); return 2; }
  try {
    if (verb === 'show') { show(project(cwd), values, out); return 0; }
    const session = agentSession(env);
    if (session) throw new Error(`${verb === 'except' ? 'an exception' : 'a gate record'} is the operator's statement: run orbit router gate ${verb} from your own terminal, not inside an agent session (${session})`);
    if (verb === 'except') {
      if (positionals.length !== 1 || !values.reference || !values.expires || !values.surface) { err(`${USAGE}\n`); return 2; }
      const exception = gateException({ gate: positionals[0], reference: values.reference, expires: values.expires, surface: values.surface, now });
      appendGateRecord(project(cwd), exception);
      out(`router: excepted ${exception.gate}, not passed: expires ${exception.expires_at}, surface ${exception.surface}\n`);
      return 0;
    }
    if (positionals.length !== 2 || !values.evidence || !values.expires) { err(`${USAGE}\n`); return 2; }
    const [name, verdict] = positionals;
    const record = gateRecord({ gate: name, verdict, evidence: values.evidence, expires: values.expires, surface: values.surface ?? null, now });
    const store = project(cwd);
    appendGateRecord(store, record);
    out(`router: recorded ${name} ${verdict}, expires ${record.expires_at}${record.surface ? `, surface ${record.surface}` : ''}\n`);
    return 0;
  } catch (e) { err(`router: ${e.message}\n`); return 1; }
}

const string = { type: 'string' }, many = { type: 'string', multiple: true };
const GRANT_FLAGS = Object.freeze({
  qualification: { harness: string, model: string, effort: string, role: many, consequence: string, tool: many, permission: many, authority: string, reference: string, expires: string,
    'policy-version': string, 'pin-build': string, 'pin-alias-target': string, 'pin-effort-semantics': string, 'pin-permission': many },
  incumbent: { harness: string, model: string, reference: string },
  exception: { harness: string, model: string, role: many, reference: string },
  bound: { harness: string, reference: string },
  fallback: { harness: string, model: string, effort: string, role: many, consequence: string, reference: string, expires: string },
  boundary: { harness: string, mechanism: string, build: string, reference: string },
  bugbash: { initiative: string, 'max-attempts': string, ladder: many, reference: string, expires: string },
});

const configText = (r) => `${r.harness}/${r.model}@${r.effort ?? 'default'}`;
const joined = (v) => v.join(', ');
const GRANT_TEXT = Object.freeze({
  qualification: (r) => `${configText(r)}: authority ${r.authority} (${r.reference}); roles ${joined(r.roles)}; consequence ${r.consequence}; tools ${joined(r.tools)}; permissions ${joined(r.permissions)}; expires ${r.expires_at}${r.pinned ? `; pinned ${JSON.stringify(r.pinned)}` : ''}`,
  incumbent: (r) => `${r.harness}/${r.model}: ${r.reference}`,
  exception: (r) => `${r.harness}/${r.model}: authorized by ${r.authorized_by} (${r.reference}); roles ${joined(r.roles)}`,
  bound: () => 'quota unknown is approved',
  fallback: (r) => `${configText(r)}: ${r.authority}; roles ${joined(r.roles)}; consequence ${r.consequence}; valid until ${r.valid_until}`,
  boundary: (r) => `${r.harness} ${r.mechanism} children on build ${r.build}: ${r.reference}`,
  // Never `pass`: the ladder is the operator's scoped exception to the two-attempt allowance, an unproven experiment.
  bugbash: (r) => `${r.initiative}: G5 excepted, not passed (bugbash ladder): up to ${r.maxAttempts} attempts on ${r.ladder.join(' > ')}; authorized by ${r.authorized_by} (${r.reference}); expires ${r.expires_at}`,
});

function showGrants(main, json, out) {
  const view = grantView(main);
  if (json) { out(`${JSON.stringify(view, null, 2)}\n`); return; }
  const lines = view.kinds.flatMap(({ kind, store, status, detail, records }) => {
    if (status === 'unknown') return [`${kind} unknown: ${detail}`];
    if (!records.length) return [`${kind} none recorded (${store})`];
    return records.map(({ id, record, current }) => `${kind} ${id} ${GRANT_TEXT[kind](record)}${current ? '' : '; expired, does not count'}`);
  });
  out(`${[...lines, `history: ${view.history}`].join('\n')}\n`);
}

/** Exits 2 on a usage error and 1 when a grant or withdrawal is refused, with nothing written. */
function grant(verb, rest, { env, cwd, out, err, now }) {
  const usage = () => { err(`${USAGE}\n`); return 2; };
  const options = verb === 'show' ? { json: { type: 'boolean' } } : verb === 'withdraw' ? { reference: string } : Object.hasOwn(GRANT_FLAGS, verb ?? '') ? GRANT_FLAGS[verb] : null;
  if (!options) return usage();
  let values, positionals;
  try { ({ values, positionals } = parseArgs({ args: rest, options, allowPositionals: verb === 'withdraw' })); }
  catch (e) { err(`router: ${e.message}\n${USAGE}\n`); return 2; }
  try {
    if (verb === 'show') { showGrants(project(cwd), values.json, out); return 0; }
    const session = agentSession(env);
    if (session) throw new Error(`a grant is the operator's act: run orbit router grant from your own terminal, not inside an agent session (${session})`);
    if (verb !== 'withdraw') {
      const record = recordGrant(project(cwd), verb, values, { now });
      out(`router: granted ${verb} ${record.id ?? record}${record.authority ? `, authority ${record.authority}` : ''}${record.verdict === 'excepted' ? `, excepted, not passed: expires ${record.expires_at}` : ''}\n`);
      return 0;
    }
    if (positionals.length !== 2 || !Object.hasOwn(KINDS, positionals[0])) return usage();
    const [kind, id] = positionals;
    withdrawGrant(project(cwd), kind, id, { reference: values.reference, now });
    out(`router: withdrew ${kind} ${id}\n`);
    return 0;
  } catch (e) { err(`router: ${e.message}\n`); return 1; }
}

async function seat(verb, rest, { env, cwd, out, err, now }) {
  const usage = () => { err(`${USAGE}\n`); return 2; };
  if (verb === 'run') {
    let values, positionals;
    try {
      ({ values, positionals } = parseArgs({
        args: rest,
        allowPositionals: true,
        options: {
          task: many,
          author: many,
          reviewer: string,
          range: string,
          commit: many,
          member: many,
          drain: string,
          initiative: string,
          out: string,
          'no-load-slot': { type: 'boolean' },
          json: { type: 'boolean' },
        },
      }));
    } catch (e) { err(`router: ${e.message}\n${USAGE}\n`); return 2; }
    if (values.range !== undefined) {
      if (positionals.length !== 0 || (values.task ?? []).length > 0) return usage();
      if (values.range.includes('...')) return usage();
      const parts = values.range.split('..');
      if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return usage();
      const [baseSha, headSha] = parts.map((p) => p.trim());
      const members = [];
      for (const rawMember of values.member ?? []) {
        let parsed;
        try { parsed = JSON.parse(rawMember); } catch (e) { err(`orbit router seat: --member must be valid JSON (${e.message})\n`); return 2; }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { err('orbit router seat: --member must be a JSON object\n'); return 2; }
        members.push(parsed);
      }
      try {
        const result = await runSeatRange({
          cwd,
          env,
          now,
          baseSha,
          headSha,
          commits: values.commit ?? [],
          members,
          authors: values.author ?? [],
          drainId: values.drain ?? null,
          initiative: values.initiative ?? null,
          outFile: values.out ?? null,
          requestedReviewer: values.reviewer ?? null,
          useLoadSlot: values['no-load-slot'] ? false : null,
        });
        out(values.json
          ? `${JSON.stringify({ ...result.record, file: result.file, markdown_file: result.markdownFile, cached: result.cached }, null, 2)}\n`
          : integrationReviewText(result.record, { file: result.file, cached: result.cached }));
        return 0;
      } catch (e) { err(`orbit router seat: ${e.message}\n`); return 2; }
    }
    if (values.commit?.length || values.member?.length || values.drain || values.initiative || values.out) return usage();
    if ((values.author ?? []).length > 1) return usage();
    if (positionals.length !== 1) return usage();
    const rawPr = positionals[0].replace(/^#/, '');
    if (!/^[1-9]\d*$/.test(rawPr)) return usage();
    const pr = Number(rawPr);
    try {
      const result = await runSeat(pr, {
        cwd,
        env,
        now,
        tasks: values.task ?? [],
        authorHarness: values.author?.[0] ?? null,
        requestedReviewer: values.reviewer ?? null,
        useLoadSlot: values['no-load-slot'] ? false : null,
      });
      const redacted = redactSeatResult(result.record, { file: result.file, cached: result.cached });
      out(values.json ? `${JSON.stringify(redacted, null, 2)}\n` : seatText(redacted));
      return 0;
    } catch (e) { err(`orbit router seat: ${e.message}\n`); return 2; }
  }
  if (verb === 'poll') {
    let values;
    try {
      ({ values } = parseArgs({
        args: rest,
        allowPositionals: false,
        options: { 'no-load-slot': { type: 'boolean' }, json: { type: 'boolean' } },
      }));
    } catch (e) { err(`router: ${e.message}\n${USAGE}\n`); return 2; }
    try {
      const result = await pollSeat(cwd, { env, now, useLoadSlot: values['no-load-slot'] ? false : null });
      out(values.json ? `${JSON.stringify(result, null, 2)}\n` : pollText(result));
      return 0;
    } catch (e) { err(`orbit router seat: ${e.message}\n`); return 2; }
  }
  if (verb === 'watch') {
    let values;
    try {
      ({ values } = parseArgs({
        args: rest,
        allowPositionals: false,
        options: { once: { type: 'boolean' }, interval: string, 'no-load-slot': { type: 'boolean' }, json: { type: 'boolean' } },
      }));
    } catch (e) { err(`router: ${e.message}\n${USAGE}\n`); return 2; }
    let intervalSeconds = null;
    if (values.interval !== undefined) {
      const n = Number(values.interval);
      if (!Number.isFinite(n) || n <= 0) { err(`router: --interval takes a positive number of seconds\n${USAGE}\n`); return 2; }
      intervalSeconds = n;
    }
    const abort = new AbortController();
    const stop = () => abort.abort();
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, stop);
    try {
      const result = await watchSeat(cwd, {
        env,
        intervalSeconds,
        once: Boolean(values.once),
        signal: abort.signal,
        useLoadSlot: values['no-load-slot'] ? false : null,
      });
      if (values.json) out(`${JSON.stringify(result, null, 2)}\n`);
      else if (!result.enabled) out(pollText({ enabled: false }));
      else if (result.last) out(pollText(result.last));
      else out('seat watch: stopped\n');
      return 0;
    } catch (e) { err(`orbit router seat: ${e.message}\n`); return 2; }
    finally { for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.off(sig, stop); }
  }
  return usage();
}

/**
 * Each family keeps its own exits. request: 0 with the file written, whatever it reports as unknown; 2 on a usage or
 * input error, with nothing written. severity: 0 with the answer printed, an `unknown` tier included; 2 on a usage
 * error or outside a git repository. seat: 0 whatever the verdict (accept, reject, skipped or unavailable), with no
 * finding printed; 2 on a usage error or unadopted checkout. gate and grant: see above. Anything else is a usage error
 * naming them all.
 */
export function main(argv, { env = process.env, cwd = process.cwd(), out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s), now = Date.now() } = {}) {
  const [family, ...rest] = argv;
  const at = { env, cwd, out, err, now };
  if (family === '--help' && !rest.length) { out(`${USAGE}\n`); return 0; }
  if (family === 'child') {
    try {
      const [verb, ...args] = rest;
      if (verb === 'template') {
        const { values } = parseArgs({ args, options: { mechanism: string } });
        out(`${JSON.stringify(childTemplate(values.mechanism), null, 2)}\n`); return 0;
      }
      if (!['request', 'run'].includes(verb)) throw new Error('child requires request, run or template');
      const { values } = parseArgs({ args, options: { input: string, ...(verb === 'run' && { reconcile: string }), json: { type: 'boolean' } } });
      const parent = values.input ? childParent(env, cwd) : null;
      if (!parent || !values.input) throw new Error('child requires a routed parent grant and --input');
      if (values.reconcile !== undefined && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(values.reconcile)) throw new Error('--reconcile requires a Codex thread UUID');
      const spec = childContract(resolve(cwd, values.input));
      const decision = childRequest(parent, spec, { env, now, reconcileOnly: Boolean(values.reconcile) });
      if (verb === 'request' || !decision.choice) { out(`${JSON.stringify(decision, null, 2)}\n`); return decision.choice || decision.outcome === 'fixed' ? 0 : 3; }
      const result = runManagedChild(parent, spec.key, { env, reconcile: values.reconcile });
      out(values.json ? `${JSON.stringify(result, null, 2)}\n` : managedChildText(result)); return result.state === 'accepted' ? 0 : 3;
    } catch (e) { err(`orbit router child: ${e.message}\n`); return 1; }
  }
  if (family === 'usage') {
    try {
      const [verb, ...args] = rest;
      const { values } = parseArgs({ args, options: { id: string, usd: string, reference: string } });
      if (verb === 'show') {
        const state = readBudget({ env });
        out(`${JSON.stringify({ ...budgetSummary({ env, now, state }), reservations: state.reservations }, null, 2)}\n`);
      } else if (verb === 'settle') {
        if (agentSession(env)) throw new Error('provider billing reconciliation is an operator act; use your own terminal');
        if (!values.id || values.usd === undefined || !values.usd.trim()) throw new Error('usage settle requires --id and --usd');
        out(`${JSON.stringify(reconcilePaid(values.id, Number(values.usd), values.reference, { env, now }), null, 2)}\n`);
      } else throw new Error('usage requires show or settle');
      return 0;
    } catch (error) { err(`orbit router usage: ${error.message}\n`); return 1; }
  }
  if (family === 'provider-home') {
    try {
      const { values } = parseArgs({ args: rest, options: { provider: string, home: string, check: { type: 'boolean' } } });
      if (values.provider === 'deepseek') throw new Error(DEEPSEEK_RETIRED);
      const prepare = { openai: prepareOpenaiHome, google: prepareGoogleHome, 'google-sub': prepareGoogleSubHome }[values.provider];
      if (!prepare) throw new Error('provider-home requires --provider openai, google or google-sub');
      out(`${JSON.stringify(prepare({ home: values.home, check: values.check, env }), null, 2)}\n`);
      return 0;
    } catch (e) { err(`orbit router provider-home: ${e.message}\n`); return 1; }
  }
  if (family === 'guard-check') {
    try {
      const { values } = parseArgs({ args: rest, options: { provider: string, dir: string } });
      if (values.provider === 'deepseek') throw new Error(DEEPSEEK_RETIRED);
      if (!['openai', 'mirror'].includes(values.provider)) throw new Error('--provider must be openai or mirror');
      const dir = resolve(cwd, values.dir ?? '.'), main = project(dir);
      const active = readActivation(main, { env, now });
      if (!active) throw new Error('no current activation for this checkout');
      const guarded = requireProjectGuards({ harness: values.provider === 'mirror' ? 'mirror' : 'codex', cwd: dir,
        main, workerHome: active.homes[values.provider], env });
      out(JSON.stringify({ dir, provider: values.provider, projectControls: guarded ? 'verified' : 'none declared' }) + '\n');
      return 0;
    } catch (e) { err(`orbit router guard-check: ${e.message}\n`); return 1; }
  }
  if (family === 'requalify') {
    try {
      const { values } = parseArgs({ args: rest, options: { settings: string, harness: string, check: { type: 'boolean' } } });
      if (!values.settings) throw new Error('--settings <file> is required');
      if (!values.check && agentSession(env)) throw new Error('run requalification from your operator terminal');
      out(JSON.stringify(requalify(resolve(cwd, values.settings), { check: values.check, harness: values.harness, env }), null, 2) + '\n');
      return 0;
    } catch (e) { err(`orbit router requalify: ${e.message}\n`); return 1; }
  }
  if (family === 'activate') {
    try {
      const { values } = parseArgs({ args: rest, options: { policy: string, settings: string, days: string, check: { type: 'boolean' }, json: { type: 'boolean' } } });
      const main = project(cwd);
      if (!values.check) {
        const session = agentSession(env);
        if (session) throw new Error(`activation is the operator's act: run orbit router activate from your own terminal, not inside an agent session (${session})`);
      }
      const settings = values.settings ? JSON.parse(readFileSync(values.settings, 'utf8')) : {};
      const preview = activationPreview(main, { env, now, policy: values.policy, settings,
        days: values.days === undefined ? undefined : Number(values.days) });
      if (values.check) { out(`${JSON.stringify(preview, null, 2)}\n`); return 0; }
      for (const warning of preview.warnings) err(`orbit router activate: warning: ${warning}\n`);
      const file = writeActivation(main, preview, { env });
      out(`router: activated ${preview.record.policy} by operator exception until ${preview.record.expires_at}; ${file}\n`);
      return 0;
    } catch (e) { err(`orbit router activate: ${e.message}\n`); return 1; }
  }
  if (family === 'report') {
    try {
      const { values } = parseArgs({ args: rest, options: { since: { type: 'string' }, fresh: { type: 'boolean' }, json: { type: 'boolean' } } });
      if (values.since !== undefined && (!/^\d+$/.test(values.since) || !Number.isSafeInteger(Number(values.since)))) throw new Error('--since takes a nonnegative number of days (0 means all time)');
      const report = routerReport(project(cwd), { env, now, fresh: values.fresh, since: values.since === '0' ? null : Number(values.since ?? 7) });
      out(values.json ? `${JSON.stringify(report, null, 2)}\n` : reportText(report));
      return 0;
    } catch (e) { err(`orbit router report: ${e.message}\n`); return 2; }
  }
  if (family === 'severity') {
    let values, positionals;
    try { ({ values, positionals } = parseArgs({ args: rest, options: { task: { type: 'string', multiple: true }, json: { type: 'boolean' } }, allowPositionals: true })); }
    catch (e) { err(`router: ${e.message}\n${USAGE}\n`); return 2; }
    if (positionals.length !== 2) { err(`${USAGE}\n`); return 2; }
    try {
      const answer = severity(positionals[0], positionals[1], { cwd, env, tasks: values.task ?? [] });
      out(values.json ? `${JSON.stringify(answer, null, 2)}\n` : severityText(answer));
      return 0;
    } catch (e) { err(`orbit router severity: ${e.message}\n`); return 2; }
  }
  if (family === 'seat') return seat(rest[0], rest.slice(1), at);
  if (family === 'gate') return gate(rest[0], rest.slice(1), at);
  if (family === 'grant') return grant(rest[0], rest.slice(1), at);
  if (family !== 'request') { err(`${USAGE}\n`); return 2; }
  try { return request(rest, at); }
  catch (e) { err(`orbit router: ${e.message}\n`); return 2; }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
