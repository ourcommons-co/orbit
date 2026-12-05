// launch-site.mjs: what a BATCH unit or an interactive launch applies under the operator's router mode
// (docs/ROUTER.md, "Launch sites"; EN-MW012XHL1P1N). The mode (S7, modes.mjs) decides what runs; when that is a
// Router decision, the launch gets the same adapter headless dispatch applies (launch.mjs). Fixed asks nothing and
// prints nothing, so a fixed launch's argv and environment are the ones it has always had. Shadow runs the fixed
// configuration unchanged and appends what the Router would have chosen to the shared launch log. Automatic applies a
// decision only with current gate evidence, and runs the fixed configuration otherwise; a refused decision, or one
// for another harness than the site launches, launches nothing. A launch resting on an operator exception says so in
// its result, on stderr and as a line in the same log. The decision is a file the caller names (the run
// folder for BATCH; ORBIT_ROUTER_DECISION for an interactive launch). So are gate records when the caller has them
// (the run folder; ORBIT_ROUTER_GATES); otherwise an automatic launch reads the operator's store (gates.mjs). This
// module selects nothing itself, records no gate and never renews a grant.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { readAttempts, recoveryDecision, beginAttempt } from './attempts.mjs';
import { acceptanceSnapshot, freezeAcceptance } from './completion.mjs';
import { reason } from './eligibility.mjs';
import { GuardRefusal, refusalLine, requireProjectGuards, verifyCodexStart } from './project-guards.mjs';
import { storeGates } from './gates.mjs';
import { antigravityLaunch, claudeLaunch, codexLaunch, harnessCommand, mirrorLaunch, probeEnv, stableNode } from './launch.mjs';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from '../harness-version.mjs';
import { readActivation, activationGates, agyUnchecked } from './activation.mjs';
import { backgroundAssignmentFile, registerParent, revokeParent } from './children.mjs';
import { admitPaidLaunch, runDecision } from './unattended.mjs';
import { interactiveObservation, sessionLogOffset } from './session-observation.mjs';
import { launchContext, logLaunch, logLaunchEnd } from './launch-log.mjs';
import { applyMode, routerMode } from './modes.mjs';
import { buildDecision } from './dispatch.mjs';
import { buildIdentity } from './build-identity.mjs';

/** Harnesses with adapters; each launch still requires current qualification. */
export const ROUTED_HARNESSES = Object.freeze(['claude', 'codex', 'mirror', 'antigravity']);

const key = (c) => `${c.harness}/${c.model ?? 'default'}@${c.effort ?? 'default'}`;
const home = (p) => (typeof p === 'string' && p.startsWith('~/') ? resolve(homedir(), p.slice(2)) : p);

/** An absent decision file is no decision: shadow records none, automatic runs fixed. */
const noDecision = (detail) => ({ outcome: 'held', choice: null, reasons: [reason('no-decision', detail)] });

/**
 * A refusal over Gemini profiles that selection passed over because the activated agy is not the checked release names
 * that build, so nothing being eligible is never silent (BF-MX5U4B3IMOU9).
 */
function passedOver(decision, activation) {
  const unchecked = activation?.builds?.antigravity ? agyUnchecked(activation.builds.antigravity) : null;
  if (!unchecked || !decision?.excluded?.some(x => x.config?.harness === 'antigravity' && x.reasons?.some(r => r.detail === unchecked))) return [];
  return [reason('antigravity-build-unqualified', `Gemini profiles passed over: ${unchecked}`)];
}

/**
 * The launch for one site. `fixed` is the site's authorized `{ harness, model, effort }`; `decision` a Router decision
 * (`{ outcome, choice, reasons, cost }`) or null; `gates` the gate records modes.gateGaps reads. Returns
 * `{ mode, routed, args, env, assignment, executed, shadow, reasons, refused, excepted }`: `args` and `env` are what the
 * site adds (none unless `routed`), `assignment` the Claude guard's file content, `refused` true when nothing may launch,
 * `excepted` the gates a routed launch rests on by exception.
 */
export function siteRoute({ config = {}, fixed, launchHarness = fixed.harness, decision = null, gates = {}, writable = false, dir, main = dir, flags, assignmentFile = null, depth = 2, now = Date.now(), activation = null, env = process.env, probe = spawnSync }) {
  const mode = routerMode(config);
  const none = { mode, routed: false, args: [], env: {}, assignment: null, executed: fixed, shadow: null, reasons: [], refused: false, excepted: [] };
  if (mode === 'fixed') return none;
  // Failure to build an input is different from a Router refusal: the authorized fixed launch still runs.
  if (!decision || decision.outcome === 'unavailable') return { ...none,
    shadow: mode === 'shadow' ? applyMode(mode, { fixed, decide: () => decision ?? noDecision('no decision') }).shadow : null,
    reasons: decision?.reasons ?? [reason('no-decision', 'no Router decision was given for this launch; the fixed configuration runs')] };
  const applied = applyMode(mode, { fixed, decide: () => decision ?? noDecision('no Router decision was given for this launch'), gates, now, surface: launchHarness });
  if (mode === 'shadow') return { ...none, shadow: applied.shadow };
  if (!applied.executed) return { ...none, executed: null, reasons: [...applied.reasons, ...passedOver(decision, activation)], refused: true };
  if (applied.executed === fixed) return { ...none, reasons: applied.reasons };
  const choice = applied.executed;
  if (choice.harness !== launchHarness || !ROUTED_HARNESSES.includes(choice.harness)) {
    return { ...none, executed: null, refused: true,
      reasons: [reason('site-harness', `the decision chose ${key(choice)}, but this site launches ${launchHarness}`)] };
  }
  // Headless "Let Orbit decide" launches the decision's harness in place of a fixed configuration on another one. A
  // Gemini or Mirror route whose build it cannot verify still has that configuration to run, so it runs it and says
  // why; a pinned Gemini profile or --provider mirror (fixed.harness is the route's own) has nothing else to run and
  // refuses (BF-MX4KRPE43MX2, BF-MX4M8CAQI650).
  const verifiedRoute = choice.harness === 'antigravity' || choice.harness === 'mirror';
  const fixedInstead = verifiedRoute && fixed.harness !== choice.harness;
  if (activation) {
    const command = harnessCommand(choice.harness);
    const observed = probe(command, ['--version'], { env: probeEnv(choice.harness, env, activation.homes), encoding: 'utf8', timeout: VERSION_TIMEOUT_MS, maxBuffer: 8192 });
    let build = null;
    if (!observed.error && observed.status === 0) {
      try { build = buildIdentity(observed.stdout, choice.harness); }
      catch { /* Invalid version text grants no routed authority. */ }
    }
    const qualified = activation.builds?.[choice.harness];
    // A probe killed at its bound read nothing, which is not a changed build: say so, and keep the same refusal or fallback.
    if (!build && versionTimedOut(observed)) {
      const detail = versionTimeoutDetail(command);
      if (verifiedRoute && !fixedInstead) return { ...none, executed: null, refused: true, reasons: [reason('build-timeout', detail)] };
      return { ...none, reasons: [reason('build-timeout', `${detail}. Running fixed`)] };
    }
    if (!build || build !== qualified) {
      // A pinned paid route has no fixed configuration to fall back to: a changed agy or Mirror refuses the launch.
      if (verifiedRoute) {
        const drift = `${command} qualified ${qualified ?? 'unknown'}, observed ${build || 'unknown'}`;
        if (fixedInstead) return { ...none, reasons: [reason('build-unqualified', `${drift}. Running fixed. Install the activated release or run orbit router activate again`)] };
        return { ...none, executed: null, refused: true,
          reasons: [reason('build-unqualified', `${drift}; install the activated release or run orbit router activate again`)] };
      }
      return { ...none, reasons: [reason('build-unqualified',
        `${choice.harness} qualified ${qualified ?? 'unknown'}, observed ${build || 'unknown'}. Running fixed. Run orbit router requalify --settings <file>`)] };
    }
  }
  const assignment = { model: choice.model, effort: choice.effort ?? null, ...(choice.provider ? { provider: choice.provider } : {}) };
  const a = choice.harness === 'claude'
    ? claudeLaunch(assignment, { assignmentFile, depth: Math.min(depth, 2), childRouting: Boolean(activation) })
    : choice.harness === 'mirror' ? mirrorLaunch(assignment, { writable, build: activation?.builds?.mirror, env })
      : choice.harness === 'antigravity' ? antigravityLaunch(assignment, { writable, workerHome: activation?.homes?.[assignment.provider ?? 'google'] ?? null, build: activation?.builds?.antigravity })
      : codexLaunch(assignment, { writable, workerHome: activation?.homes?.[choice.provider ?? 'openai'] ?? home(config.router?.workerHome) ?? null });
  // The adapter's own release check is the same drift, seen from the release its contract was checked on.
  if (fixedInstead && a.refused.length && a.refused.every(r => r.code === `${choice.harness}-build-unqualified`))
    return { ...none, reasons: a.refused.map(r => reason(r.code, `${r.detail}. Running fixed`)) };
  if (a.refused.length) return { ...none, executed: null, reasons: a.refused, refused: true };
  if (writable && dir) {
    try { requireProjectGuards({ harness: choice.harness, cwd: dir, main, workerHome: a.env.CODEX_HOME, flags, env }); }
    catch (e) { return { ...none, executed: null, refused: true, reasons: [reason('project-guards-unavailable', e.message)] }; }
  }
  return { mode, routed: true, args: a.args, env: a.env, assignment: a.assignment ?? null, executed: choice, shadow: null, reasons: applied.reasons, refused: false, excepted: applied.excepted,
    ...(a.workerHome ? { workerHome: a.workerHome } : {}) };
}

/**
 * One line from the operator's terminal, or null when there is none to ask (no controlling terminal, end of input).
 * Only a launch the operator opened directly asks; nothing unattended reads a terminal.
 */
export function askTerminal(prompt) {
  let fd;
  try { fd = openSync('/dev/tty', 'r+'); } catch { return null; }
  try {
    writeSync(fd, prompt);
    const buf = Buffer.alloc(256);
    let line = '';
    for (;;) {
      const n = readSync(fd, buf, 0, buf.length, null);
      if (!n) return line || null;
      line += buf.subarray(0, n).toString('utf8');
      if (line.includes('\n')) return line.split('\n')[0];
    }
  } catch { return null; }
  finally { closeSync(fd); }
}

/**
 * An unrouted writable Codex start (the fixed configuration, shadow, automatic's fallback, an operator's own model):
 * the project's controls, checked in this exact checkout and home through the executable resolved once for this start
 * (BF-MWUB8O0GFVBJ). A refusal stops a BATCH unit or any unattended launch. Only an interactive launch the operator
 * opened directly may go on past it, and only by a deliberate yes, after it shows the failed control, the worktree and
 * the executable; no answer is a cancel. That yes is this one launch's: it records no trust and no gate.
 * Returns 0 to go on, 3 for a refusal.
 */
function unroutedCodex({ dir, main, flags = [], site, env, out, err, ask }) {
  // The file inspected is the file that runs: a protected start names it (env=ORBIT_CODEX_EXECUTABLE=), and the BATCH
  // agent and the interactive wrapper spawn exactly that path. An unprotected start prints nothing, as before.
  const named = identity => { if (identity?.executable) out(`env=ORBIT_CODEX_EXECUTABLE=${identity.executable}\n`); };
  try {
    const checked = verifyCodexStart({ cwd: dir, main, flags, env, writable: true });
    if (checked.protected) named(checked.identity);
    return 0;
  } catch (e) {
    if (!(e instanceof GuardRefusal)) throw e;
    const r = e.refusal;
    err(`router: project-guards-unavailable: ${refusalLine(r)}\n`);
    // A terminal alone authorizes nothing: an unattended session's shell, a BATCH unit or a headless start never asks.
    const attended = (!site || site === 'interactive') && !env.ORBIT_HEADLESS && !env.CI;
    if (!attended) return 3;
    const exe = r.executable ? `${r.executable.executable} (${r.executable.version ?? 'version unknown'})` : 'not found';
    const answer = ask(`Codex project controls failed for this start.\n  control:    ${r.control ?? 'unknown'}\n  cause:      ${r.cause}\n`
      + `  worktree:   ${r.worktree ?? dir}\n  executable: ${exe}\n  home:       ${r.home ?? 'unknown'}\n`
      + 'Start Codex anyway, for this launch only? Type yes to continue, anything else cancels: ');
    if (!/^\s*y(es)?\s*$/i.test(answer ?? '')) { err('router: project-guards-cancelled: nothing started\n'); return 3; }
    err('router: project-guards-attended: the operator continued this one launch past a failed control check; no trust or gate was recorded\n');
    named(r.executable);
    return 0;
  }
}

function readJson(file, what) {
  if (!file) return null;
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new Error(`${what} ${file}: ${e.message}`);
  }
}

const USAGE = 'usage: launch-site.mjs <claude|codex|mirror> <project-dir> [--model <id>] [--effort <e>] [--decision <file>] [--gates <file>] '
  + '[--writable] [--assignment-file <file>] [--depth <n>] [--shadow-log <file>] [--site interactive|batch|headless] [--task <id>] [--run <id>] [--own-model] [--background] [--launch-file <file>]';

/**
 * The CLI the launch sites call. Prints `model=`, `effort=`, `args_json=` (the arguments as one JSON array), then one
 * `arg=` per argument, one `env=K=V` per variable and, by exception, `excepted=G2,G3`, only for a routed launch; a fixed or unrouted launch prints nothing on stdout. Reasons go to stderr.
 * Exits 3 when the launch is refused, 2 on a usage or input error.
 */
export function main(argv, { env = process.env, out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s), now = Date.now(), ask = askTerminal } = {}) {
  if (argv[0] === 'end-interactive') {
    const receipt = JSON.parse(argv[1]);
    const observed = interactiveObservation(receipt, argv[2], env);
    logLaunchEnd({ main: receipt.main, id: receipt.id, requested: receipt.requested, observed }, s => err(`${s}\n`));
    return 0;
  }
  const [provider, dir, ...rest] = argv;
  if (!provider || !dir) throw new Error(USAGE);
  const opt = { decision: env.ORBIT_ROUTER_DECISION || null, gates: env.ORBIT_ROUTER_GATES || null, writable: false, depth: 2 };
  while (rest.length) {
    const a = rest.shift();
    if (a === '--client-flag' && rest.length) (opt.flags ??= []).push(rest.shift());
    else if (a === '--writable') opt.writable = true;
    else if (a === '--own-model') opt.ownModel = true;
    else if (a === '--operator-settings') opt.operatorSettings = true;
    else if (a === '--background') opt.background = true;
    else if (['--model', '--effort', '--decision', '--gates', '--assignment-file', '--depth', '--shadow-log', '--site', '--task', '--run', '--unit', '--launch-file'].includes(a) && rest.length) opt[a.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = rest.shift();
    else throw new Error(USAGE);
  }
  const supported = opt.site === 'batch' ? ROUTED_HARNESSES : ['claude', 'codex', 'mirror'];
  if (!supported.includes(provider) || (opt.site && !['interactive', 'batch', 'headless'].includes(opt.site))) throw new Error(USAGE);
  const context = launchContext(dir), { config, main } = context;
  for (const x of context.reasons) err(`router: ${x.code}: ${x.detail}\n`);
  const fixed = { harness: provider, model: opt.model ?? null, effort: opt.effort || null };
  let decision = null, r = null, failure = null, reservation = null, parent = null, recovery = null;
  const warnings = [], id = randomUUID();
  // Every launch that will run Codex unrouted and writable is checked before it returns: 3 refuses it.
  const unrouted = () => (provider === 'codex' && opt.writable ? unroutedCodex({ dir, main, flags: opt.flags, site: opt.site, env, out, err, ask }) : 0);
  try {
    // Fixed and an operator's own model read no routing inputs and print no flags.
    if (context.mode === 'fixed') return unrouted();
    // A policy routes unattended launches only: an interactive one keeps the operator's configuration, and says so.
    if (config.router?.policy && (!opt.site || opt.site === 'interactive')) {
      if (!opt.ownModel) warnings.push('manual-unrouted');
      // Its own model stays the operator's, but a task session under a current activation may hand read-only work to
      // Router children: it registers as a parent (the wrapper attaches and revokes it) and prints only that variable.
      // A background launch (`claude --bg`) returns as the session starts, in a process Claude Code's daemon started
      // earlier with the launch's flags and none of its environment. Its parent is owned by the session's job (the
      // wrapper binds it once the command returns, children.mjs bindJob), its assignment is kept beside the record,
      // not in the temp folder, and only the guard's own hook arguments carry it, so it prints no environment.
      if (opt.task && context.mode === 'automatic' && opt.background) {
        const activation = readActivation(main, { env, now });
        // Claude keeps the last --settings, so the operator's own would drop the guard's hooks, and nothing else could
        // carry the assignment or the grant to the session; Codex has no background launch.
        if (activation && (provider !== 'claude' || opt.operatorSettings)) warnings.push('background-parent-unavailable');
        else if (activation) {
          try {
            parent = registerParent({ main, dir, id, choice: fixed, readOnly: false, writableChildren: false, activation, background: true, env, now });
            const assignmentFile = backgroundAssignmentFile(main, id);
            const adapter = claudeLaunch({}, { assignmentFile, passthrough: true, background: true, node: stableNode(env) });
            writeAtomic(assignmentFile, `${JSON.stringify({ ...adapter.assignment, children: { parent } })}\n`);
            warnings.push('router-parent');
            out(`background_parent=${parent}\nbackground_assignment=${assignmentFile}\n`);
            for (const a of adapter.args) out(`arg=${a}\n`);
          } catch (e) {
            if (parent) { try { revokeParent(parent); } catch { /* the record is unreadable: it grants nothing */ } }
            warnings.push('router-parent-unavailable'); err(`router: router-parent-unavailable: ${e.message}\n`);
          }
        }
      } else if (opt.task && context.mode === 'automatic') {
        const activation = readActivation(main, { env, now });
        if (activation) {
          try {
            parent = registerParent({ main, dir, id, choice: fixed, readOnly: false, writableChildren: false, activation, ownerPid: null });
            warnings.push('router-parent');
            out(`env=ORBIT_ROUTER_PARENT=${parent}\n`);
            // A Claude parent's native children need the guard: its passthrough adapter routes only orbit-child: calls.
            // Claude keeps the last --settings, so an operator's own settings would drop the guard; then managed only.
            if (provider === 'claude' && opt.assignmentFile && opt.operatorSettings) warnings.push('native-children-unavailable');
            else if (provider === 'claude' && opt.assignmentFile) {
              const adapter = claudeLaunch({}, { assignmentFile: opt.assignmentFile, passthrough: true, node: stableNode(env) });
              writeAtomic(opt.assignmentFile, `${JSON.stringify({ ...adapter.assignment, children: { parent } })}\n`);
              for (const a of adapter.args) out(`arg=${a}\n`);
              for (const [k, v] of Object.entries(adapter.env)) out(`env=${k}=${v}\n`);
            }
          } catch (e) { warnings.push('router-parent-unavailable'); err(`router: router-parent-unavailable: ${e.message}\n`); }
        }
      }
      return unrouted();
    }
    const activation = config.router?.policy ? readActivation(main, { env, now }) : null;
    if (opt.ownModel) {
      const refused = unrouted();
      if (refused) return refused;
      reservation = admitPaidLaunch({ context, executed: fixed, activation, id, env, now });
      return 0;
    }
    let gates;
    const warn = s => { warnings.push('gate-store-unreadable'); err(`${s}\n`); };
    try {
      gates = readJson(opt.gates, 'gates');
      if (gates === null && (context.mode === 'automatic' || (activation && !opt.gates))) {
        gates = activation ? activationGates(main, provider, activation, { now, warn }) : storeGates(main, provider, warn);
      }
      gates ??= {};
    }
    catch (e) { failure = 'gate-store-unreadable'; throw e; }
    try { decision = readJson(opt.decision, 'decision'); }
    catch (e) {
      failure = 'decision-unreadable';
      if (context.mode !== 'shadow') throw new Error(`router: decision-unreadable: ${e.message}`, { cause: e });
      err(`router: decision-unreadable: ${e.message}; running fixed in shadow\n`);
    }
    if (!opt.decision && opt.task) decision = buildDecision({ dir, task: opt.task, harness: provider, env, context }).decision;
    if ((!decision || decision.outcome === 'unavailable') && !opt.task && opt.site === 'batch' && opt.run && config.router?.policy) decision = runDecision({ dir, run: opt.unit ? `${opt.run}:unit-${opt.unit}` : opt.run,
      role: 'implement', fixed, permission: 'unrestricted-write', snapshot: { provider: fixed.harness, model: fixed.model, reasoning_effort: fixed.effort }, readOnly: !opt.writable, summary: 'Authorized BATCH work', scope: [dir], context, env, now }).decision;
    const artifact = `${resolve(dir)}:${opt.task || `batch:${opt.run}:unit-${opt.unit}`}`;
    const attempts = activation && context.mode === 'automatic' && opt.site === 'batch' ? readAttempts(main, artifact) : null;
    if (attempts?.attempts.length) decision = recoveryDecision(decision, attempts, activation, { gates });
    r = siteRoute({ config, fixed, decision, gates, dir, main, flags: opt.flags,
      writable: opt.writable, assignmentFile: opt.assignmentFile ?? null, depth: Number(opt.depth), now, activation, env });
    for (const x of r.reasons) if (x.code !== 'no-decision' || opt.task) err(`router: ${x.code}: ${x.detail}\n`);
    if (r.refused) return 3;
    if (!r.routed) { const refused = unrouted(); if (refused) return refused; }
    reservation = admitPaidLaunch({ context, executed: r.executed, activation, id, env: { ...env, ...r.env }, recovery: Boolean(decision?.recovery), now });
    if (!r.routed) return 0;
    if (activation && opt.site === 'batch') {
      const acceptance = attempts?.attempts[0]?.acceptance ?? (opt.task ? acceptanceSnapshot(context, opt.task, dir)
        : freezeAcceptance((decision.batch?.acceptance ?? []).map((c, i) => typeof c === 'string' ? { id: `AC${i + 1}`, text: c, ...(/^node --test(?: tests\/[A-Za-z0-9_./-]+\.test\.mjs)+$/.test(c) ? { check: { command: c, expected_exit: 0 } } : {}) } : c), dir));
      const branch = spawnSync('git', ['branch', '--show-current'], { cwd: dir, encoding: 'utf8' });
      if (branch.status !== 0 || !branch.stdout.trim()) throw new Error('BATCH recovery requires its existing branch');
      beginAttempt({ main, artifact, id, choice: r.executed, acceptance, branch: branch.stdout.trim(),
        grant: activation.reference, recovery: decision.recovery });
      recovery = { main, artifact, id, acceptance, dir: resolve(dir) };
      if (provider !== 'antigravity') {
        parent = registerParent({ main, dir, id, choice: r.executed, readOnly: !opt.writable, activation, ownerPid: null });
        r.env.ORBIT_ROUTER_PARENT = parent;
        if (r.assignment) r.assignment.children = { parent };
      }
    }
    if (r.assignment) writeAtomic(opt.assignmentFile, `${JSON.stringify(r.assignment)}\n`);
  } catch (e) { failure ??= 'launch-site-error'; throw e; }
  finally {
    logLaunch({ context, fixed, result: r, decision, site: opt.site ?? 'interactive', task: opt.task, run: opt.run, unit: opt.unit ?? null,
      ownModel: opt.ownModel, error: failure, reasons: warnings, env, now, id }, s => err(`${s}\n`));
    // How a BATCH agent's final usage finds this launch's line (logRunLaunchEnd). A launch never stops on it.
    if (opt.launchFile && Object.hasOwn(config, 'router')) {
      try { writeAtomic(opt.launchFile, `${JSON.stringify({ id, main, reservation, parent, recovery, ...(r?.routed ? { routed: true } : {}), requested: r?.executed ?? fixed })}\n`); }
      catch (e) { err(`router: launch-log-unwritable: ${e.message}\n`); }
    }
  }
  out(`model=${r.executed.model}\neffort=${r.executed.effort ?? ''}\nargs_json=${JSON.stringify(r.args)}\n`);
  if (opt.site === 'interactive') {
    out(`receipt=${JSON.stringify({ id, main, cwd: context.root, requested: r.executed, started: now, offset: sessionLogOffset(env) })}\n`);
    out(`env=ORBIT_ROUTER_INTERACTIVE_LAUNCH=${id}\n`);
  }
  if (r.executed.provider) out(`model_provider=${r.executed.provider}\n`);
  for (const a of r.args) out(`arg=${a}\n`);
  for (const [k, v] of Object.entries(r.env)) out(`env=${k}=${v}\n`);
  if (r.excepted.length) out(`excepted=${r.excepted.join(',')}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { process.stderr.write(`launch-site: ${e.message}\n`); process.exitCode = 2; }
}
