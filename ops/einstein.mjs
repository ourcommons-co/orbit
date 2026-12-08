#!/usr/bin/env node
// One headless seedling-sandbox investigation. The host owns the ledger and process group;
// the investigator can write only Markdown in its unique run folder.
import { spawn } from 'node:child_process';
import { prepareUnattended } from '../lib/router/unattended.mjs';
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, watch, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { loadProject, mainCheckout } from '../plugin/lib/config.mjs';
import { containedPath } from '../plugin/lib/paths.mjs';
import { acquireStateLock } from '../plugin/lib/state.mjs';
import { GITHUB_TOKEN_VARS } from './github_read_mcp.mjs';
import { brainstormProject, brainstormServers, claudeArgs, codexArgs, codexPreflight, codexServers, CREDENTIAL_VARS, otherProvider, removeSeedlingTmp, seedlingTmp } from './brainstorm.mjs';
import { topicSlug, today } from './brainstorm_brief.mjs';
import { renderEinsteinBrief } from './einstein_brief.mjs';
import { proposalBackpressure, parseProposals } from './einstein_pool.mjs';
import { outcomesMain } from './einstein_outcomes.mjs';
import { scanMain } from './einstein_scan.mjs';
import { scheduleMain, scheduleState } from './einstein_schedule.mjs';

const EINSTEIN_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

const OPS = dirname(fileURLToPath(import.meta.url));

// What a person watching the run sees: phase lines, the run folder's notes as they appear, an outcome line. Stdout
// keeps its one JSON ledger row; this goes to stderr, so a scheduled job's log holds it too.
export const say = line => process.stderr.write(`${line}\n`);
const HOST_NOTES = ['BRIEF.md', 'AGENT.md'];
const notesIn = (dir, host = HOST_NOTES) => { try { return readdirSync(dir).filter(n => n.endsWith('.md') && !host.includes(n)).sort(); } catch { return []; } };
export const elapsed = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`; };

/** The Ops page's live record: written whole while this process holds the run lock, removed before it releases it. */
export function publishLive(file, record) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(record)}\n`, { mode: 0o600 });
  renameSync(tmp, file);
}

/** One line a person reads at the end of the run, in the tab or the scheduler's log. */
export function outcomeLine(row, ms) {
  const cost = row.cost_usd === null || row.cost_usd === undefined ? '' : ` · $${row.cost_usd.toFixed(2)}`;
  if (row.outcome === 'proposals' || row.outcome === 'none') {
    const what = row.outcome === 'none' ? 'no recommendations' : `${row.proposals} proposal${row.proposals === 1 ? '' : 's'}`;
    return `✓ Einstein · ${what}${cost} · ${elapsed(ms)}`;
  }
  const reason = String(row.reason ?? '').split('\n')[0].slice(0, 200);
  return `${row.outcome === 'skipped' ? '○' : '✗'} Einstein · ${row.outcome}${reason ? ` · ${reason}` : ''}${cost} · ${elapsed(ms)}`;
}

/**
 * Print each note the investigator adds while the turn runs, a heartbeat every five minutes, then the full list.
 * host: the host's own notes in the run folder, which are not reported.
 */
export async function watchNotes(runDir, t0, turn, { host = HOST_NOTES, doing = 'investigating' } = {}) {
  const seen = new Set(notesIn(runDir, host));
  const report = () => { for (const name of notesIn(runDir, host)) if (!seen.has(name)) { seen.add(name); say(`  note written: ${name}`); } };
  let watcher = null;
  try { watcher = watch(runDir, report); watcher.on('error', () => {}); } catch { /* the heartbeat and the final list still report */ }
  const heartbeat = setInterval(() => { report(); say(`  still ${doing} · ${elapsed(Date.now() - t0)}`); }, 300000);
  try { return await turn(); }
  finally {
    watcher?.close(); clearInterval(heartbeat); report();
    say(`  notes: ${notesIn(runDir, host).join(', ') || 'none'}`);
  }
}

export function readRuns(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).map(JSON.parse);
}

/**
 * Seedling argv, with headless output/caps; its ideas folder, and so its edit guard's one folder, is the run folder. No backlog worktree is created.
 * review: the seedling's host-side socrates server (socrates_mcp.mjs), bound to the run's SHORTLIST.md and the other
 * provider, so the one critique runs with that provider's login, which the sandboxed shell cannot read. The server
 * starts before the shortlist exists and refuses a call until it is written. tmp: a Codex run's own temporary folder
 * (seedlingTmp), which its profile writes and its shells' TMPDIR and TMPPREFIX name, as a Codex seedling's.
 * The same launcher serves a bugbash hunt (ops/bugbash.mjs): topic names the session, review: null starts no Socrates
 * server, open names the run folder's folders where any file may be written (sandboxFilesystem), and network: false
 * closes the shell's network on either provider (a hunt with a runtime target); an Einstein run keeps it open.
 */
export function einsteinLaunch({ provider, main, runDir, worktrees, brief, budgetUsd, agentMinutes, socratesProfile = null, session, project, yolo, env = process.env, names = null, tmp = null, topic = 'Einstein', review: reviewed, open = [], network = true }) {
  const servers = project.servers ?? {};
  const review = reviewed === undefined ? { note: join(runDir, 'SHORTLIST.md'), reviewer: otherProvider(provider), profile: socratesProfile } : reviewed;
  const base = { topic, dir: main, main, wt: worktrees, ideas: runDir, brief, ops: OPS, servers, yolo, session, review, env, open, network };
  let argv, inventory = null;
  if (provider === 'claude') {
    argv = claudeArgs({ ...base, model: project.model, allow: ['Bash', `Write(/${runDir}/**)`] });
    argv.unshift('-p', '--output-format', 'json', '--permission-mode', 'dontAsk', '--max-budget-usd', String(budgetUsd));
  } else {
    const configured = codexServers({ dir: main, env });
    const args = codexArgs({ ...base, names: [...new Set([...configured, ...(names ?? [])])], configured, tmp });
    inventory = args.slice(0, -1);
    argv = ['exec', '--json', '-C', main, ...args];
  }
  return { provider, cwd: main, runDir, session: provider === 'claude' ? session : null, argv, timeoutMs: provider === 'codex' ? agentMinutes * 60000 : null, inventory };
}

/** Retain the whole process group until close; a cap or interrupt kills descendant critics as well. */
export function agentTurn(launch, env, signal) {
  return new Promise(resolveTurn => {
    const child = spawn(launch.provider, launch.argv, { cwd: launch.cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', failure = null, killTimer, deadline;
    const kill = signal => { if (child.pid) { try { process.kill(-child.pid, signal); } catch { /* already exited */ } } };
    const stop = reason => { failure ??= reason; kill('SIGTERM'); killTimer ??= setTimeout(() => kill('SIGKILL'), 2000); };
    const interrupt = () => stop(signal.reason?.message || 'interrupted');
    signal.addEventListener('abort', interrupt, { once: true });
    if (signal.aborted) interrupt();
    if (launch.timeoutMs) deadline = setTimeout(() => stop('agent time limit reached'), launch.timeoutMs);
    child.stdout.on('data', d => { stdout += d; if (stdout.length > 16_000_000) stop('agent output limit reached'); });
    child.stderr.on('data', d => { stderr = (stderr + d).slice(-10000); });
    child.on('error', e => { failure = e.message; });
    child.on('close', code => {
      clearTimeout(deadline); clearTimeout(killTimer); kill('SIGKILL');
      signal.removeEventListener('abort', interrupt);
      resolveTurn({ code, stdout, stderr, failure });
    });
  });
}

/** A finished turn's outcome ({ outcome, reason } when it failed or was capped) and its Claude cost, or null. */
export function resultOf(provider, turn) {
  let r = null;
  if (provider === 'claude') { try { r = JSON.parse(turn.stdout); } catch { /* nonzero exits may have no JSON */ } }
  const cost_usd = provider === 'claude' && Number.isFinite(r?.total_cost_usd) && r.total_cost_usd >= 0 ? r.total_cost_usd : null;
  if (turn.failure) return { outcome: /limit|interrupted/.test(turn.failure) ? 'capped' : 'failed', reason: turn.failure, cost_usd };
  if (r?.subtype === 'error_max_budget_usd') return { outcome: 'capped', reason: 'Claude budget limit reached', cost_usd };
  if (turn.code !== 0) return { outcome: 'failed', reason: `agent exited ${turn.code}: ${turn.stderr.trim().slice(-1500)}`, cost_usd };
  if (provider === 'claude') {
    if (!r || r.is_error || r.subtype !== 'success') return { outcome: 'failed', reason: `Claude result: ${r?.subtype ?? 'invalid'}`, cost_usd };
    return { cost_usd };
  }
  const events = turn.stdout.split('\n').filter(l => l.trim()).map(JSON.parse);
  const failed = events.find(e => ['error', 'turn.failed'].includes(e.type));
  if (failed) return { outcome: 'failed', reason: JSON.stringify(failed).slice(0, 1500), cost_usd: null };
  if (!events.some(e => e.type === 'item.completed' && e.item?.type === 'agent_message')) throw new Error('Codex returned no final message');
  return { cost_usd: null };
}

/**
 * The agent's environment: the run's ideas folder, the worktree guard skipped (it works in no worktree), and every
 * CHAIN_* and credential variable gone but github.com's token variables. The agent keeps those, as a seedling's does:
 * it starts the GitHub door (github_read_mcp.mjs) with its own environment, and the door's gh may have no other login.
 * Its shells still lose them (the sandbox's credential scrub, Codex's shell_environment_policy.exclude).
 */
export function agentEnv(env, { ideas }) {
  const childEnv = { ...env, ORBIT_IDEAS: ideas, ORBIT_WORKTREE_GUARD_SKIP: '1', AGENT_SHARE: '1', ORBIT_SESSION_ROLE: 'scoping' };
  for (const key of Object.keys(childEnv)) if (key.startsWith('CHAIN_') || (CREDENTIAL_VARS.includes(key) && !GITHUB_TOKEN_VARS.includes(key))) delete childEnv[key];
  return childEnv;
}

/** `orbit chain headroom` for the provider: the reason it blocks, or null. A failed or unreadable reading throws. */
export async function headroomBlock({ provider, main, env, signal }) {
  const headroom = await agentTurn({ provider: 'orbit', argv: ['chain', 'headroom', '--json', '--provider', provider], cwd: main, timeoutMs: 30000 }, env, signal);
  if (headroom.failure) throw new Error(headroom.failure);
  const reading = JSON.parse(headroom.stdout);
  if (!Array.isArray(reading.block)) throw new Error('headroom returned no block verdict');
  if (reading.block.length || headroom.code === 1) return reading.block.map(b => b.detail || b.code).join('; ') || 'headroom blocked';
  if (headroom.code !== 0) throw new Error(`headroom exited ${headroom.code}`);
  return null;
}

/**
 * A Codex launch checked before any model turn: Codex's MCP inventory under the launch's words, a rebuilt launch
 * (rebuild(names)) that disables every server it reported, then the seedling's own preflight on those final words:
 * the policy Codex reports must be the profile they define, with no sub-agent tools, and only the servers `allowed`
 * accepts may start. Any other answer throws, so the model never starts. network: the network the policy must report,
 * the one the launch asked for (false for a closed shell, einsteinLaunch's network).
 */
export async function checkedCodexLaunch({ launch, rebuild, main, env, signal, allowed, phase = () => {}, network = true }) {
  phase('checking the Codex MCP inventory');
  const result = await agentTurn({ provider: 'codex', argv: [...launch.inventory, 'mcp', 'list', '--json'], cwd: main, timeoutMs: 60000 }, env, signal);
  if (result.failure || result.code !== 0) throw new Error(`codex mcp list failed: ${result.failure || result.stderr || result.code}`);
  const list = JSON.parse(result.stdout);
  if (!Array.isArray(list)) throw new Error('Codex MCP inventory is not a list');
  const checked = rebuild(list.filter(s => s.enabled !== false).map(s => s.name));
  phase('checking the Codex policy');
  codexPreflight({ config: checked.inventory, dir: main, env, allowed, network });
  return checked;
}

export async function main(argv, { env = process.env } = {}) {
  if (argv[0] === 'schedule') return scheduleMain(argv.slice(1), { env });
  if (argv[0] === 'outcomes') return outcomesMain(argv.slice(1), { env });
  if (argv[0] === 'scan') return scanMain(argv.slice(1), { env });
  const options = {};
  if (argv[0] !== 'run') { console.error('usage: orbit einstein run [--lens <lens>] [--provider claude|codex] [--dry-run] [--scheduled] | schedule daily|weekly|off [--check] | scan [--json] | outcomes [--replay]'); return 64; }
  for (let i = 1; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--dry-run') options.dryRun = true;
    else if (flag === '--scheduled') options.scheduled = true;
    else if (['--lens', '--provider'].includes(flag) && argv[i + 1] && !argv[i + 1].startsWith('--')) options[flag.slice(2)] = argv[++i];
    else { console.error(`einstein: invalid argument ${flag}`); return 64; }
  }
  if (options.provider && !['claude', 'codex'].includes(options.provider)) { console.error('einstein: provider must be claude or codex'); return 64; }
  if (options.lens && !/^[a-z][a-z0-9-]{0,63}$/.test(options.lens)) { console.error('einstein: lens must be a lower-case slug'); return 64; }
  const main = mainCheckout(env.ORBIT_MAIN || process.cwd());
  const state = join(env.ORBIT_STATE_DIR || join(main, '.orbit'), 'einstein');
  const ledger = join(state, 'runs.jsonl'), session = randomUUID();
  const id = `${today()}-${topicSlug(options.lens || 'signal-scan')}-${session.slice(0, 8)}`;
  const row = { id, started: new Date().toISOString(), lenses: options.lens ? [options.lens] : [], why: options.lens ? `forced lens: ${options.lens}` : 'signal scan weighted against recent coverage', provider: options.provider || null, cost_usd: null, proposals: 0, outcome: 'failed' };
  // Own cancellation from the beginning of preflight, not just during the model turn.
  const cancellation = new AbortController();
  const interrupt = signal => cancellation.abort(new Error(`interrupted by ${signal}`));
  if (!options.dryRun) for (const signal of EINSTEIN_SIGNALS) process.on(signal, interrupt);
  let release, live = null, routed = null, tmp = null;
  const t0 = Date.now();
  const phase = name => {
    say(`▸ ${name}`);
    if (live) { live.record.phase = name; live.record.phaseAt = new Date().toISOString(); publishLive(live.file, live.record); }
  };
  try {
    const resolved = loadProject(main), project = brainstormProject(resolved);
    row.provider = options.provider || resolved.einstein.provider;
    const pool = containedPath(env.ORBIT_IDEAS || resolved.ideas, 'einstein');
    const runDir = containedPath(pool, id);
    const recent = readRuns(ledger);
    const brief = renderEinsteinBrief({ provider: row.provider, main, run: id, runDir, pool, ops: OPS, project, recent, lens: options.lens, socratesProfile: resolved.einstein.socratesProfile });
    const buildLaunch = (launchEnv, names = null) => einsteinLaunch({ ...resolved.einstein, provider: row.provider, main, runDir, worktrees: resolved.worktrees, brief, session, project, yolo: autonomy(main, { env }).yolo, env: launchEnv, names, tmp });
    let launch = row.provider === 'claude' || options.dryRun ? buildLaunch(env) : null;
    if (options.dryRun) { console.log(JSON.stringify(launch)); return 0; }
    try { release = acquireStateLock(join(state, 'live.lock'), { retries: 0 }); }
    catch (e) { if (!e.message.startsWith('state lock busy:')) throw e; row.outcome = 'skipped'; row.reason = 'another Einstein run is live or its lock needs inspection'; return 1; }
    const caps = row.provider === 'claude' ? { budgetUsd: resolved.einstein.budgetUsd, agentMinutes: null } : { budgetUsd: null, agentMinutes: resolved.einstein.agentMinutes };
    live = { file: join(state, 'live.json'), record: { id, pid: process.pid, started: row.started, provider: row.provider, lenses: row.lenses, runDir, caps, scheduled: Boolean(options.scheduled), phase: 'starting', phaseAt: row.started } };
    say(`Einstein ${id} · ${row.provider} · ${options.lens || 'signal scan'} · run folder ${runDir}`);
    if (options.scheduled) {
      phase('checking the schedule');
      const schedule = scheduleState(state);
      if (!schedule) { row.outcome = 'skipped'; row.reason = 'Einstein schedule is off'; return 1; }
      // Read inside the exclusive lock: another run may have completed during our preflight.
      const last = readRuns(ledger).filter(r => r.outcome !== 'skipped').at(-1);
      if (last && Date.now() - Date.parse(last.started) < schedule.intervalMs) {
        row.outcome = 'skipped'; row.reason = `${schedule.cadence} schedule interval has not elapsed`; return 1;
      }
      const { open, invalid, items } = proposalBackpressure(pool, state);
      if (items >= resolved.einstein.maxOpenProposals) {
        row.outcome = 'skipped';
        row.reason = invalid
          ? `${items} backpressure items (${open} unqualified proposal${open === 1 ? '' : 's'} + ${invalid} invalid run${invalid === 1 ? '' : 's'}) meet the limit ${resolved.einstein.maxOpenProposals}`
          : `${open} unqualified proposals meet the limit ${resolved.einstein.maxOpenProposals}`;
        return 1;
      }
    }
    phase('checking headroom');
    const blocked = await headroomBlock({ provider: row.provider, main, env, signal: cancellation.signal });
    if (blocked) { row.outcome = 'skipped'; row.reason = blocked; return 1; }
    mkdirSync(pool, { recursive: true }); mkdirSync(runDir, { mode: 0o700 });
    writeFileSync(join(runDir, 'BRIEF.md'), brief, { flag: 'wx', mode: 0o600 });
    const childEnv = agentEnv(env, { ideas: dirname(pool) });
    const args = launch ? launch.argv.slice(0, -1) : ['exec', '--json', '-C', main];
    routed = options.scheduled ? prepareUnattended({ dir: main, run: id, role: 'investigate',
      fixed: { harness: row.provider, model: project.model ?? null, effort: null }, args,
      env: childEnv, summary: 'Investigate repository signals and produce proposals under the Einstein acceptance contract', scope: [runDir],
      assignmentFile: join(runDir, 'router-assignment.json') }) : { args, env: childEnv, finish: () => {} };
    // Codex config is home-specific: build it only after the Router selects CODEX_HOME. Its temporary folder is made
    // here, for this run alone, and removed when the run ends, whatever its outcome (finally, below).
    if (!launch) {
      tmp = seedlingTmp();
      launch = buildLaunch(routed.env);
    }
    if (launch.inventory) {
      launch = await checkedCodexLaunch({ launch, rebuild: names => buildLaunch(routed.env, names), main, env: routed.env, signal: cancellation.signal,
        allowed: brainstormServers({ main, servers: project.servers }), phase });
    }
    phase('investigating');
    const prompt = launch.argv.at(-1);
    // Router overrides follow the sandbox config so its selected model and effort win.
    const turnArgs = launch.inventory ? [...launch.argv.slice(0, -1), ...routed.args.slice(args.length), prompt] : [...routed.args, prompt];
    const turn = await watchNotes(runDir, t0, () => agentTurn({ ...launch, argv: turnArgs }, routed.env, cancellation.signal));
    routed.finish({ stdout: turn.stdout, outcome: turn.code === 0 ? 'exited-successfully' : 'failed', paid_usd: resultOf(row.provider, turn).cost_usd });
    routed = null;
    writeFileSync(join(runDir, 'AGENT.md'), `# Agent output\n\n${turn.stdout}\n\n## stderr\n${turn.stderr}\n`, { flag: 'wx', mode: 0o600 });
    Object.assign(row, resultOf(row.provider, turn));
    if (row.reason) return 1;
    phase('reading proposals');
    const file = containedPath(runDir, 'PROPOSALS.md');
    const proposals = parseProposals(readFileSync(file, 'utf8'));
    if (proposals.run !== id) throw new Error('PROPOSALS.md names another run');
    row.lenses = proposals.lenses; row.why = proposals.why || row.why;
    row.proposals = proposals.problems.length; row.outcome = row.proposals ? 'proposals' : 'none';
    return 0;
  } catch (e) { row.reason = e.message; row.outcome = cancellation.signal.aborted ? 'capped' : 'failed'; console.error(`einstein: ${e.message}`); return 1; }
  finally {
    try { removeSeedlingTmp(tmp); } catch (e) { console.error(`einstein: could not remove its temporary folder ${tmp}: ${e.message}`); }
    routed?.finish({ outcome: 'failed' });
    for (const signal of EINSTEIN_SIGNALS) process.off(signal, interrupt);
    if (!options.dryRun) {
      if (live) rmSync(live.file, { force: true });
      try { mkdirSync(state, { recursive: true }); appendFileSync(ledger, `${JSON.stringify(row)}\n`, { mode: 0o600 }); console.log(JSON.stringify(row)); }
      finally { release?.(); }
      say(outcomeLine(row, Date.now() - t0));
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  // A closed terminal must not turn a progress write into an unhandled stream error during cleanup.
  const outputError = error => { if (!['EIO', 'EPIPE'].includes(error.code)) throw error; };
  for (const output of [process.stdout, process.stderr]) output.on('error', outputError);
  process.exitCode = await main(process.argv.slice(2));
}
