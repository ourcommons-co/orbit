#!/usr/bin/env node
// orbit bugbash hunt (docs/BUGBASH.md, "Hunt"): one headless hunter in the Einstein/seedling sandbox over the static
// and records sources, re-triaging the project's open BF tasks, and over the runtime sources when the run has a target
// (ops/bugbash_runtime.mjs: a local app Orbit starts, or a staging origin the main checkout declares), that leaves a
// proposed PLAN.md in its run folder. The host owns the inventory, the ledger, the app, the containment proxies and the
// process groups; the hunter writes Markdown in its run folder and any file directly in the folder's reproducers/ and
// evidence/ only. It mints nothing: the operator approves a plan as a whole.
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtinBacklog } from '../plugin/lib/builtin-backlog.mjs';
import { bugbashRuntime, loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { acquireStateLock, writeAtomic } from '../plugin/lib/state.mjs';
import { backlogOf, CLOSED, prefixOf, readTasks, rowOf } from './backlog_cli.mjs';
import { validWait, waitLabel } from './hand_out.mjs';
import { brainstormProject, brainstormServers, removeSeedlingTmp, seedlingTmp } from './brainstorm.mjs';
import { topicSlug, today } from './brainstorm_brief.mjs';
import { HUNT_SOURCES, OPEN_FOLDERS, inventoryText, renderHuntBrief } from './bugbash_brief.mjs';
import { parsePlan, validatePlan } from './bugbash_format.mjs';
import { readLive } from './bugbash_view.mjs';
import { resolveTarget, runtimeServers, runtimeSources, startApp, startProxy, stopApp } from './bugbash_runtime.mjs';
import { agentEnv, agentTurn, checkedCodexLaunch, einsteinLaunch, elapsed, headroomBlock, resultOf, say, watchNotes } from './einstein.mjs';
import { gather, scan } from './einstein_scan.mjs';

const OPS = dirname(fileURLToPath(import.meta.url));
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const HOST_NOTES = ['BRIEF.md', 'AGENT.md', 'INVENTORY.md'];
const MAX_SINCE_FILES = 500, MAX_CLOSED = 500;
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
export const OUTCOMES = Object.freeze(['plan', 'none', 'invalid', 'failed', 'capped']);
const USAGE = 'usage: orbit bugbash hunt [--focus <area>] [--since <ref>] [--target <url>] [--provider claude|codex] [--dry-run]\n       orbit bugbash approve <run> [--cross-check | --check [--json] | --approve] [--drop <id>] [--include <id>] [--points <id>=<n>] [--policy <key>=<value>]';

/**
 * Open BF tasks sorted into candidates to re-check and listed-but-excluded ones, with the reason, and closed BF tasks
 * for dedupe (the newest MAX_CLOSED by id). rows: backlog rows (rowOf) with `archived`. Only an agent-owned TODO task
 * that nobody routed and that waits for nothing is a candidate; the operator may still include an excluded one when
 * approving the plan. A TODO task a live session or open pull request holds is not seen here (the hand-out rule's holds,
 * ops/hand_out.mjs, need the worktree scan): the hunter re-checks it at HEAD like any other.
 */
export function triageOpenBf(rows, { operator = 'operator' } = {}) {
  const bf = rows.filter((r) => (r.type ?? prefixOf(r.id)) === 'BF');
  const brief = (r, reason = null) => ({ id: r.id, title: r.title, status: r.status, owner: r.owner, ...(reason ? { reason } : {}) });
  const excluded = (r) => {
    if (r.status === 'DEFERRED') return 'DEFERRED: the operator set it aside';
    if (r.status === 'BLOCKED') return `BLOCKED: ${r.blocked_reason || 'no reason recorded'}`;
    if (['IN_PROGRESS', 'IN_REVIEW'].includes(r.status)) return `${r.status}: active work owns it`;
    if (r.owner === operator) return 'operator-owned';
    if (r.route) return `routed to the operator (${r.route.class ?? r.route})`;
    if (r.waits_for !== undefined && r.waits_for !== null && !(Array.isArray(r.waits_for) && !r.waits_for.length)) {
      return `waits for ${Array.isArray(r.waits_for) ? r.waits_for.map((w) => (validWait(w) ? waitLabel(w) : 'an unreadable wait')).join(', ') : 'an unreadable wait'}`;
    }
    if (r.status !== 'TODO') return `status ${r.status}`;
    return null;
  };
  const open = bf.filter((r) => !r.archived && !CLOSED.includes(r.status));
  const closed = bf.filter((r) => r.archived || CLOSED.includes(r.status)).sort((a, b) => (a.id < b.id ? 1 : -1));
  return {
    status: 'read',
    candidates: open.filter((r) => !excluded(r)).map((r) => brief(r)),
    excluded: open.filter((r) => excluded(r)).map((r) => brief(r, excluded(r))),
    closed: closed.slice(0, MAX_CLOSED).map((r) => ({ id: r.id, title: r.title, status: r.status })),
    closedTruncated: closed.length > MAX_CLOSED,
  };
}

/** The project's BF tasks, read from its built-in backlog's files (no network); any other backlog is skipped with why. */
function openBfInventory(main, project, env) {
  if (!project.backlog) return { status: 'skipped', reason: 'the project has no backlog configured' };
  if (!builtinBacklog(main, project.backlog)) return { status: 'skipped', reason: "the project's backlog is not Orbit's built-in file backlog" };
  try {
    const b = backlogOf(main, env);
    const rows = readTasks(b).filter((t) => t.fm?.id).map((t) => ({ ...rowOf(t.fm, t.body, t.rel, b.cli), archived: t.archived }));
    return triageOpenBf(rows, { operator: b.operator });
  } catch (e) { return { status: 'skipped', reason: `the backlog could not be read: ${e.message}` }; }
}

/** --since: the commit the ref names in the main checkout and the files changed from it to HEAD, or a thrown refusal. */
function sinceOf(main, ref) {
  const git = (...args) => spawnSync('git', ['-C', main, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const commit = git('rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`);
  if (commit.status !== 0) throw Object.assign(new Error(`--since ${ref} names no commit in ${main}`), { usage: true });
  const diff = git('diff', '--name-only', `${commit.stdout.trim()}...HEAD`);
  if (diff.status !== 0) throw new Error(`git diff from ${ref} failed: ${diff.stderr.trim()}`);
  const files = diff.stdout.split('\n').filter(Boolean);
  return { ref, commit: commit.stdout.trim(), files: files.slice(0, MAX_SINCE_FILES), truncated: files.length > MAX_SINCE_FILES };
}

/**
 * The host's reading of the hunter's PLAN.md: { outcome, findings, reasons }. Invalid when it is missing, unreadable,
 * fails validatePlan, or does not describe this run: another run id or hunter, a source this run did not hunt (in the
 * front matter or on a finding), an open-bf finding on a task the inventory did not offer, a cross-check the hunter
 * filled in itself (that is the other provider's, at triage), or a records snapshot other than the one the host
 * gathered, or that one changed since (records: { path, sha256 }, or null when records was skipped).
 */
export function judgePlan(runDir, { run, provider, sources, candidates = [], records = null, now = Date.now() }) {
  const file = containedPath(runDir, 'PLAN.md');
  if (!existsSync(file)) return { outcome: 'invalid', findings: 0, reasons: ['PLAN.md is missing'] };
  let plan;
  try { plan = parsePlan(readFileSync(file, 'utf8')); } catch (e) { return { outcome: 'invalid', findings: 0, reasons: [e.message] }; }
  const reasons = [...validatePlan(plan, { now }).errors];
  if (plan.run !== run) reasons.push(`PLAN.md names run ${plan.run}, not ${run}`);
  if (plan.hunter !== provider) reasons.push(`PLAN.md names hunter ${plan.hunter}, not ${provider}`);
  for (const s of Array.isArray(plan.sources) ? plan.sources : []) if (!sources.includes(s)) reasons.push(`PLAN.md lists source ${s}, which this run did not hunt`);
  const snapshot = plan.recordsSnapshot;
  if (snapshot && (!records || snapshot.path !== records.path)) reasons.push(`PLAN.md cites records snapshot ${snapshot.path}, not the one the host gathered (${records?.path ?? 'none: records was skipped'})`);
  else if (snapshot && sha256(records.path) !== records.sha256) reasons.push(`the records snapshot ${records.path} changed after the host wrote it`);
  const eligible = new Set(candidates.map((c) => c.id));
  for (const f of Array.isArray(plan.findings) ? plan.findings : []) {
    if (f?.source && !sources.includes(f.source)) reasons.push(`finding ${f.id} comes from source ${f.source}, which this run did not hunt`);
    if (f?.source === 'open-bf' && f.task && !eligible.has(f.task)) reasons.push(`finding ${f.id} proposes ${f.task}, which is not a candidate open BF task`);
    if (f?.crossCheck !== null && f?.crossCheck !== undefined) reasons.push(`finding ${f.id} carries a crossCheck: the hunter leaves it null for the other provider`);
  }
  const findings = Array.isArray(plan.findings) ? plan.findings.length : 0;
  if (reasons.length) return { outcome: 'invalid', findings, reasons };
  return { outcome: findings ? 'plan' : 'none', findings, reasons: [] };
}

/** One line a person reads at the end of the run. An invalid plan names why; it never reads as an empty run. */
export function outcomeLine(row, ms) {
  const cost = row.cost_usd === null || row.cost_usd === undefined ? '' : ` · $${row.cost_usd.toFixed(2)}`;
  if (row.outcome === 'plan' || row.outcome === 'none') {
    return `✓ Bugbash hunt · ${row.outcome === 'none' ? 'no findings' : `${row.findings} finding${row.findings === 1 ? '' : 's'}`}${cost} · ${elapsed(ms)}`;
  }
  const why = String(row.reasons?.join('; ') || row.reason || '').split('\n')[0].slice(0, 300);
  return `✗ Bugbash hunt · ${row.outcome}${why ? ` · ${why}` : ''}${cost} · ${elapsed(ms)}`;
}

function parseArgs(argv) {
  if (argv[0] !== 'hunt') return { error: USAGE };
  const options = {};
  for (let i = 1; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--dry-run') options.dryRun = true;
    else if (['--focus', '--since', '--provider', '--target'].includes(flag) && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) options[flag.slice(2)] = argv[++i];
    else return { error: `bugbash: invalid argument ${flag}\n${USAGE}` };
  }
  if (options.provider && !['claude', 'codex'].includes(options.provider)) return { error: 'bugbash: provider must be claude or codex' };
  if (options.focus !== undefined && (!options.focus.trim() || options.focus.length > 200 || /[\n\r]/.test(options.focus))) return { error: 'bugbash: --focus must be one line of at most 200 characters' };
  if (options.since !== undefined && (!options.since.trim() || /\s/.test(options.since))) return { error: 'bugbash: --since must name one git ref' };
  return { options };
}

export async function main(argv, { env = process.env } = {}) {
  const { options, error } = parseArgs(argv);
  if (error) { console.error(error); return 64; }
  let ledger = null, release = null, tmp = null, app = null, live = null;
  const proxies = [];
  const session = randomUUID(), t0 = Date.now();
  const focus = [options.focus, options.since && `since ${options.since}`].filter(Boolean).join(' ') || null;
  const id = `${today()}-${topicSlug(options.focus || options.since || 'static-records')}-${session.slice(0, 8)}`;
  const row = { id, started: new Date().toISOString(), sources: [...HUNT_SOURCES], skipped: [], target: null, focus, provider: options.provider || null, cost_usd: null, findings: 0, outcome: 'failed' };
  const cancellation = new AbortController();
  // A phase the person watching the tab reads, and the live record's phase while this run holds the lock.
  const phase = (name) => {
    say(`▸ ${name}`);
    if (live) { live.record.phase = name; live.record.phaseAt = new Date().toISOString(); writeAtomic(live.file, `${JSON.stringify(live.record)}\n`); }
  };
  const interrupt = (signal) => cancellation.abort(new Error(`interrupted by ${signal}`));
  if (!options.dryRun) for (const signal of SIGNALS) process.on(signal, interrupt);
  try {
    const main = mainCheckout(env.ORBIT_MAIN || process.cwd());
    if (!main) throw new Error('not in a git repository');
    const resolved = loadProject(main), project = brainstormProject(resolved);
    // The runtime target: only the main checkout's config can name one (bugbashRuntime), and --target outside it exits 2.
    const target = resolveTarget({ ...bugbashRuntime(main), target: options.target });
    row.target = target?.url ?? null;
    const state = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'bugbash');
    row.provider = options.provider || resolved.einstein.provider;
    const since = options.since ? sinceOf(main, options.since) : null;
    const pool = containedPath(env.ORBIT_IDEAS || resolved.ideas, 'bugbash');
    const runDir = containedPath(pool, id);
    const inventory = { run: id, focus, since, sources: [...HUNT_SOURCES], skipped: [], target, records: { status: 'planned' }, openBf: openBfInventory(main, project, env) };
    const skip = (source, reason) => { inventory.sources = inventory.sources.filter((s) => s !== source); inventory.skipped.push({ source, reason }); };
    if (inventory.openBf.status === 'skipped') skip('open-bf', inventory.openBf.reason);
    const runtime = runtimeSources({ target, env });
    for (const [source, { on, reason }] of Object.entries(runtime)) if (!on) skip(source, reason);
    // The app's own worktree, cut from HEAD for this run and removed when it ends; probes run there, or in the main checkout.
    const appWorktree = target?.kind === 'app' ? join(resolved.worktrees, `bugbash-${id}`) : null;
    const probeCwd = appWorktree ?? main;
    // The runtime servers exist for this launch only (no dispatch carries them): the hunter's MCP config, allow list and
    // Codex preflight all take them from the project's server list.
    const withServers = (ports) => ({ ...project, servers: { ...project.servers, ...runtimeServers({ runDir, target, sources: runtime, cwd: probeCwd, ports, limits: resolved.einstein.replay }) } });
    let launchProject = withServers({});
    const buildLaunch = (launchEnv, names = null) => einsteinLaunch({ ...resolved.einstein, provider: row.provider, main, runDir, worktrees: resolved.worktrees,
      brief: renderHuntBrief({ provider: row.provider, main, run: id, runDir, ops: OPS, project, inventory, probeCwd }), session, project: launchProject,
      // Never Claude's --dangerously-skip-permissions: with the open folders, the permission check is the wall that refuses
      // an edit through a folder the shell swapped for a link (editNestedDenyRules, ops/brainstorm.mjs); headless dontAsk
      // prompts for nothing either way.
      yolo: false, env: launchEnv, names, tmp, topic: 'Bugbash hunt', review: null, open: OPEN_FOLDERS,
      // A runtime target closes the hunter's shell network on both providers: the runtime servers, on the host side behind
      // their containment proxies, are its only path to the target (docs/BUGBASH.md, "Staging write risk").
      network: !target });
    row.sources = inventory.sources; row.skipped = inventory.skipped;
    if (options.dryRun) {
      const launch = buildLaunch(env);
      const servers = Object.keys(launchProject.servers).filter((n) => !Object.hasOwn(project.servers, n));
      console.log(JSON.stringify({ provider: row.provider, runDir, session, cwd: launch.cwd, argv: launch.argv, sources: inventory.sources, skipped: inventory.skipped, focus,
        runtime: { target: target ? { kind: target.kind, url: target.url } : null, servers, appWorktree } }));
      return 0;
    }
    // Never stolen: a lock a crashed hunt left behind is reported with its holder, for the operator to inspect.
    const lockPath = join(state, 'live.lock');
    try { release = acquireStateLock(lockPath, { retries: 0 }); }
    catch (e) {
      if (!e.message.startsWith('state lock busy:')) throw e;
      let holder = null;
      try { holder = readLive(state, { pool }); } catch { holder = null; }
      if (holder?.stale) console.error(`bugbash: a hunt crashed and left its lock: run ${holder.id || '(unreadable live.json)'} (pid ${holder.pid ?? '?'}) is no longer running. Inspect ${lockPath} and ${join(state, 'live.json')} before removing them`);
      else console.error('bugbash: another hunt is live in this project, or its lock needs inspection');
      return 1;
    }
    ledger = join(state, 'runs.jsonl');
    // The Ops page's live record (ops/bugbash_view.mjs readLive): written whole under the lock, removed before release.
    live = { file: join(state, 'live.json'), record: { id, pid: process.pid, started: row.started, provider: row.provider, focus: focus ?? null, sources: inventory.sources, runDir, phase: 'starting', phaseAt: row.started } };
    writeAtomic(live.file, `${JSON.stringify(live.record)}\n`);
    say(`Bugbash hunt ${id} · ${row.provider} · ${focus ?? 'whole repository'} · run folder ${runDir}`);
    phase('checking headroom');
    const blocked = await headroomBlock({ provider: row.provider, main, env, signal: cancellation.signal });
    if (blocked) { row.outcome = 'capped'; row.reason = `headroom: ${blocked}`; return 1; }
    phase('gathering records');
    let records = null;
    try { const now = new Date(); records = scan(gather({ main, state: dirname(state), env, now }), { now }); }
    catch (e) { skip('records', `the records could not be gathered: ${e.message}`); inventory.records = { status: 'skipped', reason: inventory.skipped.at(-1).reason }; }
    row.sources = inventory.sources; row.skipped = inventory.skipped;
    if (live.record.sources !== inventory.sources) { live.record.sources = inventory.sources; writeAtomic(live.file, `${JSON.stringify(live.record)}\n`); }
    mkdirSync(pool, { recursive: true }); mkdirSync(runDir, { mode: 0o700 });
    for (const folder of OPEN_FOLDERS) mkdirSync(join(runDir, folder), { mode: 0o700 });
    if (target && (runtime.browser.on || runtime['cli-api'].on)) {
      phase('starting runtime');
      if (target.kind === 'app') app = await startApp({ app: resolved.bugbash.app, main, worktree: appWorktree, runDir, env, signal: cancellation.signal, say });
      const proxy = async (source, log) => { if (!runtime[source].on) return 0; const p = await startProxy({ allow: [target.origin], log: join(runDir, 'evidence', log) }); proxies.push(p); return p.port; };
      launchProject = withServers({ browser: await proxy('browser', 'browser-network.jsonl'), probe: await proxy('cli-api', 'probe-network.jsonl') });
    }
    if (records) {
      const path = join(runDir, 'evidence', 'candidates.json');
      writeFileSync(path, `${JSON.stringify(records, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
      inventory.records = { status: 'gathered', path, scanned_at: records.scanned_at, sha256: sha256(path) };
    }
    writeFileSync(join(runDir, 'INVENTORY.md'), `# Bugbash hunt inventory: ${id}\n\n${inventoryText(inventory)}\n\n\`\`\`json\n${JSON.stringify(inventory, null, 2)}\n\`\`\`\n`, { flag: 'wx', mode: 0o600 });
    const childEnv = agentEnv(env, { ideas: dirname(pool) });
    if (row.provider === 'codex') tmp = seedlingTmp();
    let launch = buildLaunch(childEnv);
    writeFileSync(join(runDir, 'BRIEF.md'), launch.argv.at(-1), { flag: 'wx', mode: 0o600 });
    if (launch.inventory) {
      launch = await checkedCodexLaunch({ launch, rebuild: (names) => buildLaunch(childEnv, names), main, env: childEnv, signal: cancellation.signal,
        allowed: brainstormServers({ main, servers: launchProject.servers }), phase, network: !target });
    }
    phase('hunting');
    const turn = await watchNotes(runDir, t0, () => agentTurn(launch, childEnv, cancellation.signal), { host: HOST_NOTES, doing: 'hunting' });
    writeFileSync(join(runDir, 'AGENT.md'), `# Agent output\n\n${turn.stdout}\n\n## stderr\n${turn.stderr}\n`, { flag: 'wx', mode: 0o600 });
    Object.assign(row, resultOf(row.provider, turn));
    if (row.reason) return 1;
    phase('validating PLAN.md');
    const verdict = judgePlan(runDir, { run: id, provider: row.provider, sources: inventory.sources, candidates: inventory.openBf.candidates ?? [],
      records: inventory.records.status === 'gathered' ? inventory.records : null });
    row.outcome = verdict.outcome; row.findings = verdict.findings;
    if (verdict.reasons.length) { row.reasons = verdict.reasons; return 1; }
    return 0;
  } catch (e) {
    row.reason = e.message; row.outcome = cancellation.signal.aborted ? 'capped' : 'failed';
    console.error(`bugbash: ${e.message}`);
    return e.exitCode ?? (e.usage ? 64 : 1);
  } finally {
    // The app and the proxies go before the ledger row: whatever ended the run (success, failure, a signal, the ready
    // timeout), no process of the run outlives it.
    for (const p of proxies) await p.close().catch(() => {});
    for (const problem of await stopApp(app)) { console.error(`bugbash: ${problem}`); row.reason = [row.reason, problem].filter(Boolean).join('; '); }
    try { removeSeedlingTmp(tmp); } catch (e) { console.error(`bugbash: could not remove its temporary folder ${tmp}: ${e.message}`); }
    for (const signal of SIGNALS) process.off(signal, interrupt);
    if (ledger) {
      try { if (live) rmSync(live.file, { force: true }); } catch (e) { console.error(`bugbash: could not remove ${live.file}: ${e.message}`); }
      try { appendFileSync(ledger, `${JSON.stringify(row)}\n`, { mode: 0o600 }); console.log(JSON.stringify(row)); }
      finally { release?.(); }
      say(outcomeLine(row, Date.now() - t0));
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const outputError = (error) => { if (!['EIO', 'EPIPE'].includes(error.code)) throw error; };
  for (const output of [process.stdout, process.stderr]) output.on('error', outputError);
  const argv = process.argv.slice(2);
  // orbit bugbash approve: the operator's gate between hunt and bash (ops/bugbash_approve.mjs).
  process.exitCode = argv[0] === 'approve' ? await (await import('./bugbash_approve.mjs')).main(argv.slice(1)) : await main(argv);
}
