#!/usr/bin/env node
// dispatch_headless.mjs: the launch and the status half of `orbit dispatch <id> --headless` (NF-MV8S57RUSFLF). The
// shell half (_task_headless in agents.zsh) does what Ops' dispatch does first: the guard, the main checkout's pull,
// the task worktree and its brief. This starts the session and reads it back.
//
//   <brief> | node dispatch_headless.mjs launch --task <id> --provider claude|codex|mirror|antigravity --dir <worktree> [--router-harness] [--brief-for <harness>=<file>]... [--profile <id>] [--state <dir>] [-- flags...]
//       start `claude -p`, `codex exec` or one unattended `mirror exec` turn in <worktree>, detached in a session of
//       its own (so the caller's shell ending kills nothing), under a monitor that logs it to <state>/dispatch/<run>/:
//       brief.md, run.json, events.jsonl (the provider's event stream; Mirror prints none), stderr.log, final.md (its
//       final message; Mirror's final answer), final.json (the agent's state record, lib/state-record.mjs, when it wrote
//       one), evidence.json, exit.json. Prints "run=<run> pid=<monitor pid> log=<run folder>", then
//       "launched=<harness, model, effort and model provider>" read back from run.json.
//       --provider pins the harness (T-MWAIWJYTWT4N): under automatic routing the Router chooses a model within it, and
//       a decision for another harness refuses the launch (site-harness). --router-harness is "Let Orbit decide": the
//       decision may choose the harness, and --provider is only what runs when no decision can be applied. run.json's
//       `requested` ({ harness, pinned }) is what was asked for; `launched` ({ harness, model, effort, model_provider })
//       is what started, a null model or effort being the harness's own default.
//       Under --router-harness the harness is not known until the launch has routed (BF-MX4KRPE43MX2), so the caller
//       gives the brief once per harness the Router may choose: stdin is --provider's own form and each --brief-for
//       names another's. The session gets the form of the harness that runs; all of them are kept in briefs.json, and
//       the flags the launch was given in run.json's requested_flags, for a recovery that runs on another harness. The
//       caller's worktree reservation is then a launch reservation (orbit:launch=<ms>), which the Claude, Codex and
//       Antigravity SessionStart claims take; Mirror runs no hook, so a launch routed to Mirror re-keys it to the
//       lasting orbit:session=mirror:<ms> and releases that lock if it then fails to start.
//       run.json's inbox_delivery says how its notices reach it (lib/inbox.mjs): hook, prose or none.
//       A pack the shell wrote to <worktree>/.orbit/pack.md is recorded as run.json's pack_delivery and in the state
//       folder's pack-delivery.jsonl (lib/pack-delivery.mjs), and starts Mirror's one turn.
//       ORBIT_DRAIN_PLAN names a drain's plan input: the plan is created in <worktree> first (ensureTaskPlan), and the
//       session starts with ORBIT_PLAN_BINDING=task:<id>.
//       Mirror (EN-MVOJ0ATHSDVY) goes through lib/mirror-adapter.mjs and the Ops dispatch's own record
//       (ops/mirror_dispatch.mjs prepare: <state>/mirror/<worktree>-<hash>/record.json, the conversation id once Mirror
//       prints it, the usage a closure reads); the launch refuses before anything starts when the executable, the
//       key, the hosted route or Mirror's consent is missing, and records directory trust for the task worktree on
//       the operator's behalf as the Ops dispatch does. exit.json carries the adapter's state (answered, failed,
//       interrupted, unknown) and failure; an answered turn is a finished turn, never a finished task.
//       Antigravity (NF-MWWRKC0OCHUR) runs only a pinned Gemini profile (--profile hydrogen-low|carbon-medium|carbon-high|neon-high, or a -sub- variant),
//       one unattended `agy -p` turn through lib/antigravity-adapter.mjs under the activation's dedicated google worker
//       home; its stream-json events go to events.jsonl as they arrive, the conversation id to run.json, the answer to
//       final.md and the adapter's outcome (answered, failed, interrupted, unknown) to exit.json. A soft-denied action,
//       or a result other than SUCCESS, fails the run although agy exits 0.
//       Codex under `morse.codex: app-server` (a project that enables Morse) runs through Orbit's managed client
//       (lib/morse/codex-client.mjs runManagedTurn) instead of `codex exec`: run.json's codex_mode is app-server and its
//       session the thread id once started, events.jsonl the server's messages, final.md the turn's last agent message,
//       exit.json the turn's state and the process's own exit. Each user-input request becomes a Morse question; only a
//       completed turn exits 0. The session's worktree lock moves to its enrolled id, Morse messages sent to it during a
//       turn go in a new turn at that turn's end, and a transfer of its worktree is paused and released by this monitor
//       (state released, exit 1). The words it cannot carry (any flag but -m, -c and yolo's bypass) refuse the launch.
//   node dispatch_headless.mjs record
//       validate JSON from stdin and atomically record final.json in the current headless run folder.
//   node dispatch_headless.mjs status [--state <dir>] [--silent-minutes <n>] [--json]
//       every headless run, newest first: running, silent (running, nothing logged for <n> minutes, default 20),
//       exited, crashed (its monitor is gone and it left no exit record or final message), or unknown (its pid
//       lives but ps cannot read it).
//
// <state> is --state, else $ORBIT_STATE_DIR, else <main checkout of the current folder>/.orbit. A run's pid is the
// monitor's, and its command line names the run folder: a pid the system has since given to another process is not
// mistaken for the run, and a run whose final message or exit record is written is exited whatever its pid does. A
// run with neither, whose pid is gone or reused, is crashed: its monitor died before it could record an end.
import { antigravityPushToken, providerEnv } from '../lib/router/provider-key.mjs';
import { GuardRefusal, guardCondition, refusalLine, requireProjectGuards, sameExecutable, verifyCodexStart } from '../lib/router/project-guards.mjs';
import { parseTask } from '../lib/backlog-source.mjs';
import { checkUpgrades } from '../lib/router/check-upgrades.mjs';
import { releaseStartup } from '../lib/activation-entry.mjs';
import { acquireActivation } from '../lib/update-gate.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { childCaps } from '../lib/launch-caps.mjs';
import { spawnFrozen } from '../lib/run-update-freeze.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { ended, listTrees, owner, release, reserve, treeAt } from '../plugin/lib/worktree-owner.mjs';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from '../lib/harness-version.mjs';
import { MirrorAdapterError, consentStatus, launch as launchMirror, launchPlan, preflight, readSessionActivitySync } from '../lib/mirror-adapter.mjs';
import { AntigravityAdapterError, launch as launchAntigravity, launchPlan as antigravityPlan, workerHomeProblem } from '../lib/antigravity-adapter.mjs';
import { antigravityRunUsage } from '../chain/antigravity.mjs';
import { autonomy } from '../plugin/lib/autonomy.mjs';
import { BEAM, mirrorSelection, launchEnv as mirrorEnv, mirrorDir, permissionModeFrom, prepare as prepareMirror, readRecord, trustDirectory } from './mirror_dispatch.mjs';
import { hostOf, mirrorSessionUsage } from '../chain/mirror.mjs';
import { HARNESSES } from '../chain/harnesses.mjs';
import { briefGuidance, withGuidance } from '../plugin/lib/delegation-guidance.mjs';
import { restoreTrust, trustSnapshot } from '../lib/codex-trust.mjs';
import { antigravityLaunch, claudeLaunch, codexLaunch, mirrorLaunch, observedClaude, observedCodex, observedMirror } from '../lib/router/launch.mjs';
import { readActivation, activationGap, activationGates, profileReadiness, activatesHarness, activatesProvider, OPTIONAL_PROVIDERS } from '../lib/router/activation.mjs';
import { DEEPSEEK_RETIRED, POLICY_VERSION, RETIRED_PROFILES, practicalPolicy, profileById, profileConfig } from '../lib/router/profiles.mjs';
import { admitPaidLaunch } from '../lib/router/unattended.mjs';
import { budgetSummary, settlePaid } from '../lib/router/budget.mjs';
import { skillEvidence } from '../lib/router/skill-refusals.mjs';
import { sessionObservation } from '../lib/router/session-observation.mjs';
import { jsonLines } from '../chain/codex.mjs';
import { readAttempts, reconcilePendingAttempt, recoveryDecision, drainPinnedRecoveryDecision, beginAttempt, completeAttempt, withdrawAttempt,
  bugbashContext, recoveryNote, CHALLENGE_PREFIX, RECOVERY_CLASSES } from '../lib/router/attempts.mjs';
import { acceptanceSnapshot, verifyCompletion } from '../lib/router/completion.mjs';
import { registerParent, revokeParent, attachParent, delegationBrief, readParent } from '../lib/router/children.mjs';
import { siteRoute } from '../lib/router/launch-site.mjs';
import { storeGates } from '../lib/router/gates.mjs';
import { authMode, launchContext, logLaunch, logLaunchEnd } from '../lib/router/launch-log.mjs';
import { readStateRecord, STATE_RECORD_FILE, validateStateRecord } from '../lib/state-record.mjs';
import { buildDecision, dispatchHarness, unavailableDecision } from '../lib/router/dispatch.mjs';
import { ensureTaskPlan, stageReceipt } from '../lib/durable-plan-dispatch.mjs';
import { dispatchedActuals } from './task_actuals.mjs';
import { PACK_DELIVERY, PACK_FILE, prependPack, recordDelivery } from '../lib/pack-delivery.mjs';
import { INBOX_DELIVERY } from '../lib/inbox.mjs';
import { admit } from '../lib/admission.mjs';
import { sanitizeWorkerEnv } from '../lib/safety-wrapper.mjs';

import { commandOf, runState, SILENT_MINUTES } from '../lib/dispatch-state.mjs';
export { commandOf, runState, SILENT_MINUTES } from '../lib/dispatch-state.mjs';
const HERE = fileURLToPath(import.meta.url);
export const PROVIDERS = ['claude', 'codex', 'mirror', 'antigravity'];

/** <state>/dispatch: --state, else ORBIT_STATE_DIR, else the main checkout's .orbit (the cwd's git common dir). */
export function dispatchDir({ state, env = process.env, cwd = process.cwd() } = {}) {
  if (state) return join(resolve(state), 'dispatch');
  if (env.ORBIT_STATE_DIR) return join(resolve(env.ORBIT_STATE_DIR), 'dispatch');
  const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('not in a git repository: pass --state or set ORBIT_STATE_DIR');
  return join(dirname(r.stdout.trim()), '.orbit', 'dispatch');
}

/** Record only in the run explicitly named by the headless session; never fall back to the cwd. */
function recordState() {
  const state = process.env.ORBIT_STATE_DIR, run = process.env.ORBIT_DISPATCH_RUN;
  const refusal = "record writes only into the current headless run's folder";
  if (!state || !run || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(run) || run.includes('..')) {
    throw new Error(`${refusal}: ORBIT_STATE_DIR and a plain ORBIT_DISPATCH_RUN folder name are required`);
  }
  const dir = join(resolve(state), 'dispatch', run);
  try {
    if (!lstatSync(dir).isDirectory()) throw new Error('not a directory');
  } catch (e) { throw new Error(`${refusal}: the run folder must already exist (${e.message})`); }
  const checked = validateStateRecord(JSON.parse(readFileSync(0, 'utf8')));
  if (!checked.ok) throw new Error(`invalid state record: ${checked.errors.join('; ')}`);
  // Do not follow an existing final.json symlink: the rename replaces that entry in this run folder.
  const temp = join(dir, `.state-record-${randomUUID()}.tmp`);
  try {
    writeFileSync(temp, JSON.stringify(checked.record), { flag: 'wx', mode: 0o600 });
    renameSync(temp, join(dir, STATE_RECORD_FILE));
  } finally { rmSync(temp, { force: true }); }
  console.log(`recorded ${STATE_RECORD_FILE}${checked.ignored.length ? `; ignored unknown keys: ${checked.ignored.join(', ')}` : ''}`);
}

/** A routed launch's adapter (lib/router/launch.mjs), or null; a refused route throws with its reason codes. */
function adapter(provider, route) {
  if (!route) return null;
  if (route.harness !== provider) throw new Error(`the route is for ${route.harness}, not ${provider}`);
  const a = provider === 'claude' ? claudeLaunch(route.assignment, { assignmentFile: route.assignmentFile, childRouting: Boolean(route.childRouting) })
    : provider === 'mirror' ? mirrorLaunch(route.assignment, { writable: route.writable, build: route.build })
      : provider === 'antigravity' ? antigravityLaunch(route.assignment, { writable: route.writable, workerHome: route.workerHome, build: route.build })
      : codexLaunch(route.assignment, { writable: route.writable ?? false, workerHome: route.workerHome ?? null });
  if (a.refused.length) throw new Error(`route refused: ${a.refused.map((r) => r.code).join(', ')}`);
  return a;
}

/** The environment a routed launch adds (the guard's assignment file, the depth cap, a Codex worker home); {} unrouted. */
export const routeEnv = (provider, route) => adapter(provider, route)?.env ?? {};

const OFFLINE_CONFIG = { 'sandbox_workspace_write.network_access': false, 'sandbox_workspace_write.writable_roots': [],
  'sandbox_workspace_write.exclude_slash_tmp': true, 'sandbox_workspace_write.exclude_tmpdir_env_var': true };

/**
 * The provider's argv: print mode with its event stream on stdout, the permission flags, then the brief. A routed
 * launch (`route`, from a Router decision) adds its adapter's arguments before the brief; an unrouted one is unchanged.
 */
export function providerArgs(provider, { brief, runDir, flags = [], session = randomUUID(), route = null, childArgs = [], strictMcp = false }) {
  const routed = adapter(provider, route)?.args ?? [];
  const hasMcp = flags.some((f) => f === '--mcp-config' || f === '--strict-mcp-config' || String(f).startsWith('--mcp-config='));
  const mcpArgs = strictMcp && !hasMcp ? ['--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}'] : [];
  if (provider === 'claude') return ['-p', '--output-format', 'stream-json', '--verbose', '--session-id', session, ...mcpArgs, ...flags, ...routed, brief];
  if (provider === 'codex' && route?.sandbox === 'workspace-write') {
    if (flags.length) throw new Error('bounded Codex launch has incompatible explicit flags');
    flags = ['--sandbox', 'workspace-write', '-c', 'approval_policy="never"', ...Object.entries(OFFLINE_CONFIG).flatMap(([key, value]) => ['-c', `${key}=${JSON.stringify(value)}`])];
  }
  if (provider === 'codex') return ['exec', '--json', '--output-last-message', join(runDir, 'last-message.txt'), ...childArgs, ...flags, ...routed, brief];
  if (provider === 'mirror') throw new Error('mirror has no argv here: its launch is the adapter\'s (lib/mirror-adapter.mjs launchPlan)');
  if (provider === 'antigravity') throw new Error('antigravity has no argv here: its launch is the adapter\'s (lib/antigravity-adapter.mjs launchPlan)');
  throw new Error(`unknown provider ${provider}: claude, codex, mirror or antigravity`);
}

/** The run's final message from its event stream: Claude's result event, else the last agent message Codex logged. */
export function finalFromEvents(provider, text) {
  let last = '';
  for (const line of String(text).split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (provider === 'claude' && e?.type === 'result' && typeof e.result === 'string') last = e.result;
    if (provider === 'codex' && e?.type === 'item.completed' && e.item?.type === 'agent_message' && typeof e.item.text === 'string') last = e.item.text;
  }
  return last;
}

// The caller's own session (a Claude session's markers, as chain/transports/run-dir.mjs drops them) and role, the
// plan input the drain handed this launch, and the caller's Morse credential and admission (lib/morse/): a headless
// session gets its own enrollment or none, never its caller's, and launches nothing as its caller's launcher.
const NOT_INHERITED = new Set(['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'ORBIT_SESSION_ROLE', 'ORBIT_DRAIN_PLAN',
  'ORBIT_MORSE_DIR', 'ORBIT_MORSE_TOKEN', 'ORBIT_MORSE_SESSION', 'ORBIT_ADMISSION_BY', 'ORBIT_ADMISSION_CEILING']);

/**
 * The environment a headless session starts with: the caller's, marked headless (the ask guard refuses questions,
 * yolo-asks.mjs), without the caller's batch run, session markers or role, which are not this session's.
 */
export function sessionEnv(env, runId) {
  const { env: safe } = sanitizeWorkerEnv(env);
  const out = Object.fromEntries(Object.entries(safe).filter(([k]) => !k.startsWith('CHAIN_') && !NOT_INHERITED.has(k)));
  return { ...out, CI: 'true', ORBIT_HEADLESS: '1', ORBIT_DISPATCH_RUN: runId, CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: '0' };
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

/** A run that will log nothing more: it exited, or its monitor died without recording an end. */
export const runOver = (r) => r.state === 'exited' || r.state === 'crashed';

/**
 * The launch plan's executable's own `--version`, the run's cli_version record: `{ version }`, or `version: null` with
 * `timeout` saying so when the probe outlasted the bound every harness probe shares (lib/harness-version.mjs). A
 * detached probe is killed with its process group, so a wrapper's children do not outlive it.
 */
export function cliVersion(plan, { detached = false, probe = spawnSync } = {}) {
  const r = probe(plan.command, ['--version'], { cwd: plan.cwd, env: plan.env, encoding: 'utf8', timeout: VERSION_TIMEOUT_MS,
    killSignal: 'SIGKILL', ...(detached ? { detached: true } : {}), maxBuffer: 16384, stdio: ['ignore', 'pipe', 'ignore'] });
  if (detached && r.error && r.pid) { try { process.kill(-r.pid, 'SIGKILL'); } catch { /* exited */ } }
  if (r.status === 0 && !r.error && r.stdout?.trim()) return { version: r.stdout.trim(), timeout: null };
  return { version: null, timeout: versionTimedOut(r) ? versionTimeoutDetail(plan.command) : null };
}

/** Every run under the dispatch folder, newest first. */
export function listRuns(root, { now = Date.now(), silentMs, probe = commandOf, env = process.env } = {}) {
  if (!existsSync(root)) return [];
  const out = [];
  for (const name of readdirSync(root)) {
    const dir = join(root, name);
    if (!statSync(dir).isDirectory()) continue;
    const run = readJson(join(dir, 'run.json'));
    let last = 0;
    // a write in flight leaves a temporary folder that may be gone by the time it is read
    for (const f of readdirSync(dir)) { try { last = Math.max(last, statSync(join(dir, f)).mtimeMs); } catch { /* gone */ } }
    const files = { exit: readJson(join(dir, 'exit.json')), final: existsSync(join(dir, 'final.md')), last: last || null };
    const done = files.exit || files.final;
    if (!done && run?.provider === 'mirror' && run.session) {
      try {
        // Mirror logs intermediate work only in its native store. Only this run's session can refresh it.
        const activity = readSessionActivitySync({ session: run.session, env });
        for (const { at } of activity?.entries ?? []) {
          if (Number.isFinite(at) && at > (files.last ?? 0) && at <= now) files.last = at;
        }
      } catch { /* absent or unreadable native evidence leaves the dispatch files authoritative */ }
    }
    const state = runState({ dir, run, files, command: done ? null : probe(run?.pid), now, silentMs });
    // A start refused for its environment carries its one infrastructure reason (BF-MWUB8O0GFVBJ).
    out.push(files.exit?.refusal ? { ...state, refusal: files.exit.refusal } : state);
  }
  return out.sort((a, b) => String(b.started ?? '').localeCompare(String(a.started ?? '')));
}

const age = (iso, now) => {
  if (!iso) return '?';
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 60 ? `${m}m` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

export function statusText(runs, now = Date.now(), lanes = []) {
  const rows = Array.isArray(lanes) ? lanes : lanes.rows ?? [];
  const why = lanes.unavailable || rows.filter(v => v.needs_operator && v.verdict === 'unknown').map(v => v.reason).join('; ');
  const notice = why ? `lanes: unavailable · ${String(why).replace(/[\x00-\x1f\x7f]/g, ' ')}\n` : '';
  if (!runs.length) return notice + 'no headless runs';
  return notice + 'State    Task  Provider  Age  Verdict  Details  Worktree  Log\n' + runs.map((r) => [
    r.state.padEnd(7), r.task ?? '?', (r.provider ?? '?').padEnd(6), age(r.started, now).padStart(4),
    rows.find(v => v.task === r.task && v.run === r.id)?.verdict ?? (why ? 'unavailable' : 'superseded'),
    r.refusal ? `refused ${r.refusal.code}${r.refusal.control ? ` (${r.refusal.control})` : ''}` : r.state === 'exited' ? `exit ${r.exit_code ?? '?'}` : r.state === 'crashed' ? 'monitor gone, no exit record' : r.state === 'silent' ? `quiet ${r.silent_minutes}m` : `pid ${r.pid}`,
    r.worktree ?? '', r.log,
  ].join('  ')).join('\n');
}

/**
 * What stands between a Mirror headless launch and its start, refused before anything is written or spawned: the
 * adapter's preflight (executable, key presence, no base-URL override, the usage notice), with the task worktree's
 * trust recorded on the operator's behalf when the rest is ready (the same decision as the Ops dispatch, EN-MVOJ0ANQA7FO:
 * only a linked worktree of the adopted repository, only once the operator accepted the usage notice). Returns the
 * trust result, so the caller can say what was written.
 */
export function mirrorReady({ dir, host = BEAM.provider, env = process.env, say = () => {} }) {
  const real = resolve(dir);
  const { provider } = mirrorSelection(host);
  const problems = preflight({ env: providerEnv(provider, env, { dir: real }), worktree: real, provider }).filter(p => p.code !== 'consent' || !consentStatus(env, real).usage);
  if (problems.length) throw new Error(`Mirror cannot launch: ${problems.map(p => p.message).join('; ')}`);
  if (consentStatus(env, real).directory) return { ok: true, wrote: false };
  const trust = trustDirectory({ env, worktree: real });
  if (!trust.ok) throw new Error(`Mirror cannot launch: ${trust.reason}`);
  if (trust.wrote) say(`trusted ${real} for Mirror on your behalf, as an Orbit task worktree; undo by removing it from trusted_directories in ${trust.file}`);
  return trust;
}

/** What a run launched, for the dispatched line: "Codex, gpt-6.1-sol high", from run.json's `launched`; '' when it has none. */
export function launchedText(run) {
  const l = run?.launched;
  if (!l?.harness) return '';
  const model = [l.model, l.model && l.effort, l.model && l.model_provider && `on ${l.model_provider}`].filter(Boolean).join(' ');
  return [HARNESSES[l.harness]?.title ?? l.harness, model].filter(Boolean).join(', ');
}

export const GEMINI_PROFILES = Object.freeze([
  'hydrogen-low', 'hydrogen-xhigh', 'carbon-medium', 'carbon-high', 'neon-high', 'neon-xhigh',
  'hydrogen-sub-low', 'hydrogen-sub-xhigh', 'carbon-sub-medium', 'carbon-sub-high', 'neon-sub-high', 'neon-sub-xhigh',
]);

// The pinned profiles, per harness: Gemini through Antigravity. Each names what its refusals say, so a missing piece
// names its own setup command and never falls back to another provider. DeepSeek through Codex was the other until its
// retirement (BF-MX3WI4TYVTEF): its profile ids now refuse with DEEPSEEK_RETIRED.
const PINNED = Object.freeze({
  antigravity: Object.freeze({ label: 'Gemini', provider: 'google', profiles: GEMINI_PROFILES,
    renew: `run orbit router activate --policy ${POLICY_VERSION} --settings <file>`,
    notReady: 'prepare the home with orbit router provider-home --provider google (or google-sub), export GEMINI_API_KEY (or store it in Keychain via ~/.config/orbit/router-keychains.json) or sign in to google-sub when missing' }),
});

/** Why the dedicated worker home is not one, or null: never HOME or its ~/.gemini (Gemini). */
function pinnedHomeProblem(activation, env, providerId) {
  const problem = workerHomeProblem(activation.homes?.[providerId], env.HOME);
  return problem && `Gemini needs its dedicated worker home: ${problem}`;
}

/** Explicit selection uses the routed adapter and live gates, but never selection or fallback. Also used before cutting a worktree. */
export function pinnedProfileReady({ dir, provider, profile, env = process.env, now = Date.now() }) {
  const pin = PINNED[provider];
  if (RETIRED_PROFILES.includes(profile)) throw new Error(DEEPSEEK_RETIRED);
  if (provider === 'antigravity' && !pin.profiles.includes(profile))
    throw new Error(`--profile with --provider antigravity requires ${GEMINI_PROFILES.join(', ')}`);
  if (!pin || !pin.profiles.includes(profile))
    throw new Error(`--profile requires --provider antigravity and a Gemini profile (${GEMINI_PROFILES.join(', ')})`);
  const { label, renew } = pin;
  const p = profileById(profile), providerId = p?.provider ?? pin.provider;
  const context = launchContext(dir);
  // The adapter's one permission mode approves every tool call: it runs only where the operator has yolo on.
  if (provider === 'antigravity' && !autonomy(dir, { env }).yolo)
    throw new Error('Gemini runs only unattended, every tool call approved, which needs yolo for this repository; switch it on with orbit yolo on, or dispatch another provider');
  if (context.mode !== 'automatic' || !practicalPolicy(context.config.router?.policy))
    throw new Error(`${label} requires automatic routing with ${POLICY_VERSION}; run orbit config set router.policy ${POLICY_VERSION} and orbit config set router.mode automatic`);
  const activation = readActivation(context.main, { env, now });
  if (!activation) throw new Error(`${label} ${activationGap(context.main, { env })}`);
  // The provider's settings keys were left out of the activation (docs/ROUTER.md, "in or out per activation"): nothing
  // to requalify, so the refusal names the keys that opt it in.
  if (!activatesProvider(activation, providerId)) {
    const keys = OPTIONAL_PROVIDERS[providerId].keys;
    throw new Error(`${label} is not in the current activation: its settings name no ${keys.join(' or ')}; add ${keys.length > 1 ? 'them' : 'it'} to the settings file, then run orbit router activate --policy ${POLICY_VERSION} --settings <file>`);
  }
  if (!activation.profiles.includes(profile)) throw new Error(`${label} profile ${profile} is not activated; ${renew}`);
  const choice = profileConfig(p);
  const missing = profileReadiness(p, { ...activation, project: context.main, env });
  if (missing.length) throw new Error(`${label} not ready: ${missing.join('; ')}; ${pin.notReady}, then ${renew}`);
  const home = pinnedHomeProblem(activation, env, providerId);
  if (home) throw new Error(home);
  if (p.paid) {
    const bound = activation.bounds?.[providerId];
    if (!bound || !Number.isFinite(bound.usd) || !(bound.kind === 'provider-allowance' && bound.usd > 0 || bound.kind === 'provider-free-allowance' && bound.usd === 0)
      || !bound.reference || !(Date.parse(bound.expires_at) > now))
      throw Object.assign(new Error(`${label} needs a current provider-enforced paid allowance; ${renew}`), { code: 'paid_bound' });
    if (bound.usd > budgetSummary({ env, now }).remaining_usd)
      throw Object.assign(new Error(`${label} paid ceiling exhausted; run orbit router usage show and orbit router usage settle --id <id> --usd <amount> --reference <reference> for unresolved usage`), { code: 'paid_ceiling' });
  }
  const decision = { outcome: 'selected', choice, reasons: [{ code: 'profile-pinned', detail: `operator selected ${profile}` }],
    policy: { version: POLICY_VERSION, source: 'explicit-profile' } };
  const gates = activationGates(context.main, provider, activation, { now });
  const result = siteRoute({ config: context.config, fixed: { harness: provider, model: null, effort: null }, decision,
    gates, writable: true, activation, env, now });
  // siteRoute may preserve a default on gate/build failure. An explicit profile must refuse that result.
  if (!result.routed || result.refused) throw new Error(`${label} profile refused: ${result.reasons.map(r => `${r.code}: ${r.detail}`).join('; ')}; no fallback; ${renew}`);
  try { requireProjectGuards({ harness: provider, cwd: context.main, main: context.main, workerHome: activation.homes?.[providerId] ?? result.env.CODEX_HOME ?? result.workerHome ?? null, env }); }
  catch (e) { throw new Error(`project-guards-unavailable: ${e.message}`); }
  result.reasons.push(...decision.reasons);
  return { context, activation, decision, gates, result };
}

/** The briefs a launch was given, by harness: each a nonempty text for a harness this launcher starts. */
function briefForms(briefs) {
  for (const [harness, text] of Object.entries(briefs)) {
    if (!PROVIDERS.includes(harness)) throw new Error(`--brief-for takes <harness>=<file> for claude, codex, mirror or antigravity, not ${harness}`);
    if (typeof text !== 'string' || !text.trim()) throw new Error(`the ${harness} brief is empty`);
  }
  return briefs;
}

/** The linked worktree `dir` is, with who holds it (plugin/lib/worktree-owner.mjs owner); null in a main checkout or outside a repository. */
function worktreeHold(dir) {
  const main = mainCheckout(dir), tree = main ? treeAt(listTrees(main), dir) : null;
  return tree && !tree.main ? { tree, held: owner(tree) } : null;
}

/**
 * Re-key the caller's launch reservation to Mirror's lasting lock (orbit:session=mirror:<ms>): Mirror runs no claim
 * hook, so a launch reservation would lapse with Mirror still at work. Returns the reason written, for the launch to
 * release if it then fails; null when `dir` holds no launch reservation (a pinned Mirror dispatch reserved its own).
 */
function holdForMirror(dir) {
  if (worktreeHold(dir)?.held.kind !== 'launch') return null;
  const r = reserve(dir, { takeover: true, mirror: true });
  if (!r.ok) throw new Error(`Mirror cannot hold its worktree: ${r.message}`);
  return r.reason;
}

const PROVIDER_RESERVE = /^(codex|mirror|antigravity):\d+$/;

/**
 * Before a "Let Orbit decide" recovery starts its successor: put the worktree back under a launch reservation, which
 * the SessionStart claim of whichever harness the Router names next takes. The lock there is the ended attempt's: a
 * session lock whose process has ended, the pid-less lock of its own conversation (Antigravity claims without a pid
 * and releases nothing), or a reservation nobody claimed. No other harness's session claims any of those, and a
 * successor in a worktree it cannot claim is refused every edit. A foreign lock, a live process's, or a pid-less lock
 * that is not this run's is someone else's: the recovery stops. `session` is the session the monitor saw end.
 */
function handOver(dir, session) {
  const hold = worktreeHold(dir);
  if (!hold) return;
  const { tree, held } = hold;
  const own = held.kind === 'unlocked' || held.kind === 'launch'
    || (held.kind === 'session' && (held.pid !== null ? ended(held.pid) : held.id === session || PROVIDER_RESERVE.test(held.id)));
  if (!own) {
    const who = held.kind === 'session' ? `session ${held.id}` : `a lock that is not Orbit's to hand on (${held.reason})`;
    throw new Error(`${tree.path} is held by ${who}, not by the attempt that ended: no successor could claim it`);
  }
  const r = reserve(dir, { takeover: true });
  if (!r.ok) throw new Error(r.message);
}

/** The task's declared write scope (spec.effects.writes) from the lane's own task file, or null: what makes a control edit intentional. */
function taskScope(dir, task) {
  try { return parseTask(readFileSync(join(dir, 'backlog', `${String(task).toLowerCase()}.md`), 'utf8')).fm?.spec?.effects?.writes ?? null; }
  catch { return null; }
}

/**
 * A start refused before anything ran still leaves its run record (BF-MWUB8O0GFVBJ): run.json with the executable the
 * refusal knew, and exit.json in the refused state with the one infrastructure reason, so `orbit dispatch status`, the
 * drain's ledger and its report read the same refusal. No monitor, no worker, no model turn.
 */
function refusedRun({ root, task, dir, provider, requested, flags, now, refusal }) {
  try {
    const id = `${task.toLowerCase()}-${now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${randomUUID().slice(0, 4)}`;
    const runDir = join(root, id);
    mkdirSync(runDir, { recursive: true });
    writeAtomic(join(runDir, 'run.json'), `${JSON.stringify({ id, task, provider, requested, worktree: resolve(dir), flags, started: now.toISOString(), pid: null,
      ...(refusal.executable ? { codex_executable: refusal.executable } : {}), refused: true }, null, 2)}\n`);
    writeAtomic(join(runDir, 'exit.json'), `${JSON.stringify({ code: 1, state: 'refused', error: refusalLine(refusal), refusal, ended: new Date().toISOString() })}\n`);
  } catch { /* the refusal itself still stands */ }
}

/**
 * The Router's decision for the next attempt on `artifact` (a worktree and task): the attempts reconciled with the
 * pull request's CI, the bugbash ladder re-read now (null outside a bugbash initiative; in force only in its own drain,
 * ORBIT_DRAIN_ID), then recoveryDecision. A first attempt keeps `decision` unless a bugbash ladder is in force, which
 * puts it on its lowest eligible rung. Returns { attempts, bugbash, decision }.
 */
export function recoveryRoute({ main, task, artifact, dir, decision, activation, env = process.env, now = Date.now(),
  gatesFor = harness => activationGates(main, harness, activation, { now }), execute }) {
  const attempts = reconcilePendingAttempt({ main, artifact, dir, env, ...(execute ? { execute } : {}) });
  const predecessor = attempts.attempts.at(-1);
  const bugbash = bugbashContext({ main, task, state: attempts, now, env });
  return { attempts, bugbash, decision: recoveryDecision(decision, attempts, activation, { gates: predecessor ? gatesFor(predecessor.choice.harness) : null, now, bugbash }) };
}

/** beginAttempt with the bugbash ladder re-read at the moment of launch: a withdrawn or expired exception stops this rung. */
export function beginRouted({ main, task, artifact, env = process.env, now = Date.now(), ...attempt }) {
  const bugbash = bugbashContext({ main, task, state: readAttempts(main, artifact), now, env });
  return beginAttempt({ main, artifact, ...attempt, bugbash });
}

/** launch: write the run folder, start the monitor in a session of its own, record its pid. */
export function launch(...args) {
  const release = acquireActivation({ home: args[0]?.env?.HOME, env: args[0]?.env });
  try { return launchActivated(...args); } finally { release(); }
}

function launchActivated({ task, provider, dir, brief, briefs = null, flags = [], route = null, decision = null, gates = null, decisionFile = null, gatesFile = null, routerHarness = false, profile = null, host = null, root, env = process.env, now, say = line => process.stderr.write(`dispatch: ${line}\n`) }) {
  if (!PROVIDERS.includes(provider)) throw new Error(`--provider must be claude, codex, mirror or antigravity, not ${provider}`);
  if (host !== null && (provider !== 'mirror' || routerHarness || profile || route)) throw new Error('--host requires a pinned --provider mirror without a profile or route');
  const mirrorChoice = mirrorSelection(host ?? BEAM.provider);
  // The brief in each harness's own form, when the caller gave more than --provider's: what was asked for keeps stdin.
  const forms = briefs ? briefForms({ ...briefs, [provider]: briefs[provider] ?? brief }) : null;
  const requestedFlags = [...flags];
  if (provider === 'antigravity' && !profile) throw new Error(`Antigravity runs only a pinned Gemini profile: give --profile ${GEMINI_PROFILES.join('|')}`);
  if (!task || !dir || !existsSync(dir)) throw new Error('launch needs --task and an existing --dir');
  const context = launchContext(dir);
  const artifact = `${resolve(dir)}:${task}`;
  // --provider names the harness the operator asked for. Only routerHarness ("Let Orbit decide") lets a decision move it.
  const requested = { harness: provider, pinned: !routerHarness, ...(profile ? { profile } : {}) };
  for (const x of context.reasons) say(`router: ${x.code}: ${x.detail}`);
  const modelIndex = flags.findIndex(f => f === '-m' || f === '--model');
  const ownModel = modelIndex >= 0 || flags.some(f => f.startsWith('--model='));
  if (!host && !ownModel && context.mode === 'automatic' && practicalPolicy(context.config.router?.policy)) {
    checkUpgrades(context.main, { env });
  }
  now ??= new Date();
  const activation = context.config.router?.policy ? readActivation(context.main, { env, now: +now }) : null;
  const fixed = { harness: provider, model: modelIndex >= 0 ? flags[modelIndex + 1] ?? null : flags.find(f => f.startsWith('--model='))?.slice(8) ?? (provider === 'mirror' ? mirrorChoice.model : null), effort: null, ...(provider === 'mirror' ? { provider: mirrorChoice.provider } : {}) };
  let result = null, failure = null, id = null, paidReservation = null, monitorStarted = false, admission = null, mirrorLock = null, drainPinned = false;
  const warnings = [], launchId = randomUUID();
  try {
    // A drain's launch (ORBIT_DRAIN_PLAN, its plan input): the plan is there before routing or the session reads it, and
    // the binding attaches the session to it. One that cannot be made refuses here, before anything starts.
    if (env.ORBIT_DRAIN_PLAN) {
      ensureTaskPlan({ cwd: dir, home: env.HOME, task, input: JSON.parse(readFileSync(env.ORBIT_DRAIN_PLAN, 'utf8')) });
      env = { ...env, ORBIT_PLAN_BINDING: `task:${task}` };
    }
    if (profile) {
      if (routerHarness || route || ownModel || flags.some(f => !['--dangerously-bypass-approvals-and-sandbox', '--dangerously-skip-permissions'].includes(f)))
        throw new Error('--profile cannot be combined with routing selection, a route, or model/config flags');
      // Gemini's only qualified mode is unattended: its permission flag is yolo's, and nothing else.
      if (provider === 'antigravity' && flags.join(' ') !== '--dangerously-skip-permissions')
        throw new Error('Gemini runs only unattended, every tool call approved, which needs yolo for this repository; switch it on with orbit yolo on, or dispatch another provider');
      ({ decision, gates, result } = pinnedProfileReady({ dir, provider, profile, env, now: +now }));
      const attempts = reconcilePendingAttempt({ main: context.main, artifact, dir, env });
      if (attempts.attempts.length > 0) {
        if (env.ORBIT_ADMISSION_BY === 'drain') {
          const predecessor = attempts.attempts.at(-1);
          const check = drainPinnedRecoveryDecision(attempts, activation, {
            choice: result.executed,
            gates: predecessor ? activationGates(context.main, predecessor.choice.harness, activation, { now: +now }) : gates,
            now: +now,
            // A bugbash ladder re-read at this rung, so a withdrawn exception holds a restarted drain's next attempt.
            bugbash: bugbashContext({ main: context.main, task, state: attempts, now: +now, env, pinned: profile }),
          });
          if (check.outcome !== 'selected' || !check.recovery) {
            const detail = check.reasons?.[0]?.detail ?? 'drain pinned-profile recovery held';
            decision = { ...decision, outcome: 'held', choice: null, reasons: check.reasons ?? [{ code: 'recovery-held', detail }] };
            result = { ...result, routed: false, refused: true, reasons: decision.reasons };
            for (const x of result.reasons) say(`router: ${x.code}: ${x.detail}`);
            throw new Error(`route refused: recovery-held: ${detail}`);
          }
          decision = { ...decision, recovery: check.recovery, reasons: [...(decision.reasons ?? []), ...(check.reasons ?? [])] };
          result.reasons.push(...(check.reasons ?? []));
          drainPinned = true;
        } else {
          const detail = 'standalone --profile dispatch does not auto-recover; omit --profile to escalate or start a fresh branch';
          decision = { ...decision, outcome: 'held', choice: null, reasons: [{ code: 'recovery-held', detail }] };
          result = { ...result, routed: false, refused: true, reasons: decision.reasons };
          for (const x of result.reasons) say(`router: ${x.code}: ${x.detail}`);
          throw new Error(`route refused: recovery-held: ${detail}`);
        }
      }
      route = { harness: provider, assignment: { model: result.executed.model, effort: result.executed.effort, provider: result.executed.provider },
        writable: true, workerHome: result.env.CODEX_HOME ?? result.workerHome ?? null, build: activation?.builds?.[provider] ?? null };
    }
    if (context.mode !== 'fixed' && !host && !ownModel && !route) {
      const portableFlags = flags.length === 0 || (flags.length === 1 && ['--dangerously-skip-permissions', '--dangerously-bypass-approvals-and-sandbox'].includes(flags[0]))
        || (provider === 'mirror' && flags.join(' ') === '--approval-mode auto');
      try { if (decisionFile) decision = JSON.parse(readFileSync(decisionFile, 'utf8')); }
      catch (e) {
        failure = 'decision-unreadable';
        if (context.mode !== 'shadow') throw new Error(`router: decision-unreadable: ${e.message}`, { cause: e });
        say(`router: decision-unreadable: ${e.message}; running fixed in shadow`);
      }
      if (!decision && !decisionFile) decision = buildDecision({ dir, task, boundary: 'headless', env, context, offlineWorkspace: portableFlags, harness: routerHarness ? null : provider,
        requires: { tools: ['read', 'shell', 'edit'], permissions: [flags.some(f => ['--dangerously-skip-permissions', '--dangerously-bypass-approvals-and-sandbox', 'auto'].includes(f)) ? 'unrestricted-write' : 'workspace-write'] } }).decision;
      if (activation && context.mode === 'automatic') decision = recoveryRoute({ main: context.main, task, artifact, dir, decision, activation, env, now: +now }).decision;
      // A pinned harness reads its own gates and is never left: a decision for another one is refused below (site-harness).
      const gated = routerHarness ? decision?.choice?.harness ?? provider : provider;
      try {
        if (gatesFile) gates = JSON.parse(readFileSync(gatesFile, 'utf8'));
        gates ??= context.mode === 'automatic' ? storeGates(context.main, gated, s => { warnings.push('gate-store-unreadable'); say(s); }) : {};
        if (activation && !gatesFile) gates = activationGates(context.main, gated, activation);
      } catch (e) { failure = 'gate-store-unreadable'; throw e; }
      let selected = routerHarness ? dispatchHarness(context, provider, decision, gates) : provider;
      if (selected !== provider && !portableFlags) {
        decision = unavailableDecision('the selected harness cannot inherit the explicit launch flags; the fixed configuration runs');
        selected = provider;
      }
      // Antigravity's one mode approves every tool call: a decision for it applies only where yolo's flag was given.
      if (selected === 'antigravity' && provider !== 'antigravity' && !flags.some(f => ['--dangerously-skip-permissions', '--dangerously-bypass-approvals-and-sandbox'].includes(f))) {
        decision = unavailableDecision('Gemini runs only unattended under yolo; the fixed configuration runs');
        selected = provider;
      }
      result = siteRoute({ config: context.config, fixed, launchHarness: selected, decision, gates, writable: true, assignmentFile: 'run-folder', activation, env });
      for (const x of result.reasons) say(`router: ${x.code}: ${x.detail}`);
      if (result.refused) {
        const held = result.reasons.find(x => x.code === 'recovery-held' && x.detail);
        throw new Error(held ? `route refused: recovery-held: ${held.detail}` : `route refused: ${result.reasons.map(x => x.code).join(', ')}`);
      }
      if (result.routed) {
        if (provider !== selected) {
          // Permission consent translates across CLIs; provider-specific flags never leak to another harness.
          const yolo = flags.includes('--dangerously-skip-permissions') || flags.includes('--dangerously-bypass-approvals-and-sandbox') || (provider === 'mirror' && flags.join(' ') === '--approval-mode auto');
          flags = yolo ? selected === 'mirror' ? ['--approval-mode', 'auto'] : [['claude', 'antigravity'].includes(selected) ? '--dangerously-skip-permissions' : '--dangerously-bypass-approvals-and-sandbox'] : [];
        }
        const sandbox = decision.characterization?.sandbox;
        if (sandbox && (sandbox !== 'workspace-write' || selected !== 'codex' || !portableFlags)) throw new Error('selected workspace sandbox cannot be applied');
        if (sandbox) flags = [];
        provider = selected;
        route = { harness: provider, ...(sandbox ? { sandbox } : {}), assignment: { model: result.executed.model, effort: result.executed.effort ?? null, ...(result.executed.provider ? { provider: result.executed.provider } : {}) }, writable: true,
          build: activation?.builds?.[provider], workerHome: result.env.CODEX_HOME ?? result.workerHome ?? null, ...(result.excepted.length ? { excepted: result.excepted } : {}) };
      }
    }
    // Includes explicit routes and pinned profiles. Check the final worktree before admission or publication. Every
    // writable Codex start is checked, routed or not: the fixed configuration, shadow and automatic's fallback run in the
    // home the environment names (~/.codex by default), through the executable resolved once for this start
    // (BF-MWUB8O0GFVBJ). A refusal leaves a run record naming the refused control, so the drain, status and report
    // carry it as an infrastructure reason, and nothing starts.
    let guard = null;
    if (provider === 'codex') {
      try {
        guard = verifyCodexStart({ cwd: dir, main: context.main, flags, env, home: route ? route.workerHome ?? null : null, routed: Boolean(route),
          ...(route ? { writable: true } : {}), scope: taskScope(dir, task) });
      } catch (e) {
        if (!(e instanceof GuardRefusal)) throw e;
        failure = 'project-guards-unavailable';
        refusedRun({ root, task, dir, provider, requested, flags, now, refusal: e.refusal });
        throw new Error(`route refused: ${failure}: ${e.message}`, { cause: e });
      }
    } else if (route) {
      try { requireProjectGuards({ harness: provider, cwd: dir, main: context.main, workerHome: route.workerHome, flags, env }); }
      catch (e) { failure = 'project-guards-unavailable'; throw new Error(`route refused: ${failure}: ${e.message}`); }
    }
    // Routing has settled the harness: the session is briefed in that harness's form, and a Mirror the Router chose
    // takes the lasting lock its pinned dispatch reserves, since no hook of Mirror's will claim the launch reservation.
    if (forms?.[provider]) brief = forms[provider];
    if (decision?.recovery && !brief.includes('Bounded recovery: the predecessor has stopped.')) {
      const r = decision.recovery;
      brief = `${brief}${recoveryNote({ attempt: r.attempt, cap: r.cap ?? 2, bugbash: Boolean(r.exception), diagnostics: r.diagnostics ?? [] })}`;
    }
    if (routerHarness && provider === 'mirror') mirrorLock = holdForMirror(dir);
    // This is the launch's pack delivery. Mirror's one turn starts with the pack.
    const delivery = existsSync(join(dir, PACK_FILE)) ? PACK_DELIVERY[provider] : null;
    if (provider === 'mirror' || provider === 'antigravity') brief = prependPack(dir, brief);
    // A harness whose row delivers the delegation guidance in its brief (Mirror, Antigravity) gets it before the
    // Mirror record is prepared; their routed launches register no delegation section, so their route stays inline.
    if (HARNESSES[provider].guidance === 'brief') brief = withGuidance(brief, HARNESSES[provider], { routed: Boolean(route) });
    let mirror = null;
    if (provider === 'mirror') {
      // Automatic Mirror routing is qualified on Reflection; an explicit host retains its fixed pair.
      if (!host && activation && context.mode === 'automatic' && !route && !activatesHarness(activation, 'mirror'))
        say('router: reflection-left-out: the current activation leaves Reflection out, so Mirror runs its fixed configuration; name bounds.reflection in the settings file and activate again to route it');
      permissionModeFrom(flags);   // only yolo's --approval-mode reaches Mirror; anything else refuses here
      mirrorReady({ dir, env, say, host: route?.assignment.provider ?? mirrorChoice.provider });
      // The Ops dispatch's record: the conversation a closure or resume reads, under the state folder's mirror/.
      mirror = prepareMirror({ task, worktree: dir, brief, root: mirrorDir({ state: resolve(root, '..') }), provider: route?.assignment.provider ?? mirrorChoice.provider, model: route?.assignment.model ?? mirrorChoice.model, now });
    }
    // A launcher that names itself (drain) is admitted under the project's one lock until its run folder exists
    // (lib/admission.mjs): one live run per task, and every live run against the launcher's ceiling.
    admission = admit({ task, root, env, now: +now });
    id = `${task.toLowerCase()}-${now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${randomUUID().slice(0, 4)}`;
    const runDir = join(root, id);
    mkdirSync(runDir, { recursive: true });
    const briefFile = join(runDir, 'brief.md');
    writeFileSync(briefFile, brief);
    if (forms) writeAtomic(join(runDir, 'briefs.json'), `${JSON.stringify(forms)}\n`);
    // A routed Claude launch's guard reads its assignment from the run folder; revoking it is rewriting this file.
    if (route?.harness === 'claude') {
      route = { ...route, assignmentFile: join(runDir, 'assignment.json') };
      writeAtomic(route.assignmentFile, `${JSON.stringify({ status: 'active', model: route.assignment.model, effort: route.assignment.effort ?? null })}\n`);
    }
    adapter(provider, route);   // refuse an unlaunchable route before anything starts
    const caps = childCaps(provider, context.config, { routed: Boolean(route), args: flags });
    env = { ...env, ...caps.env };
    paidReservation = admitPaidLaunch({ context, executed: result?.executed ?? fixed, activation, id: launchId, env: { ...env, ...routeEnv(provider, route) }, recovery: Boolean(decision?.recovery), now: +now });
    let recovery = null;
    if (activation && context.mode === 'automatic' && result?.routed) {
      const prior = readAttempts(context.main, artifact).attempts.at(-1);
      const acceptance = prior?.acceptance ?? acceptanceSnapshot(context, task, dir);
      const branch = spawnSync('git', ['branch', '--show-current'], { cwd: dir, encoding: 'utf8' }).stdout.trim();
      beginRouted({ main: context.main, task, artifact, id: launchId, choice: result.executed, acceptance, branch, grant: activation.reference, recovery: decision?.recovery, drainPinned,
        rung: decision?.bugbash?.rung ?? null, env, now: +now });
      recovery = { main: context.main, artifact, id: launchId, acceptance };
    }
    // No Router children are qualified on Antigravity: it is no parent (NF-MWWRKC0OCHUR, a follow-up).
    const parent = activation && result?.routed && provider !== 'antigravity' ? registerParent({ main: context.main, dir, id: launchId, choice: result.executed, activation, ownerPid: null }) : null;
    if (parent && route) route.childRouting = true;
    // Only a registered parent is told it may delegate; the monitor launches from brief.md (Mirror's turn is prepared).
    const sectioned = Boolean(parent) && !['mirror', 'antigravity'].includes(provider);
    // A routed launch whose route differs from its session's own guidance (a Codex worker, under its own CODEX_HOME)
    // is told its route in the brief: no child route, or the delegation section that follows.
    const told = HARNESSES[provider].guidance === 'agents-block' && briefGuidance(HARNESSES[provider], { routed: Boolean(route), parent: sectioned });
    if (told) appendFileSync(briefFile, `\n${told}\n`);
    if (sectioned) appendFileSync(briefFile, delegationBrief({ harness: provider, limit: readParent(parent).grant.limit }));
    if (parent && route?.assignmentFile) writeAtomic(route.assignmentFile,
      `${JSON.stringify({ status: 'active', ...route.assignment, children: { parent } })}\n`);
    // Claude's session id is chosen here, so `claude --resume <session>` can reopen the run; Codex names its own thread,
    // Mirror its own conversation (recorded once printed; its hosted provider, model and endpoint are named now)
    const launched = { harness: provider, model: route?.assignment.model ?? fixed.model, effort: route?.assignment.effort ?? null, model_provider: route?.assignment.provider ?? (provider === 'mirror' ? mirrorChoice.provider : null) };
    const brief_digest = createHash('sha256').update(readFileSync(briefFile)).digest('hex');
    const run = { id, task, provider, requested, brief_digest, ...(routerHarness ? { requested_flags: requestedFlags } : {}), launched, worktree: resolve(dir), flags, child_caps: caps, session: provider === 'claude' ? randomUUID() : null, started: now.toISOString(), pid: null,
      ...(mirror ? { harness: 'mirror', model: route?.assignment.model ?? mirrorChoice.model, model_provider: route?.assignment.provider ?? mirrorChoice.provider, host: hostOf(route?.assignment.provider ?? mirrorChoice.provider), record: join(mirror.dir, 'record.json') } : {}), ...(route ? { route } : {}), ...(delivery ? { pack_delivery: delivery } : {}), inbox_delivery: INBOX_DELIVERY[provider],
      // The executable this start resolved and the controls it inspected: the monitor checks the same again before spawn.
      ...(guard?.identity ? { codex_executable: guard.identity } : {}),
      ...(guard?.protected ? { project_guards: { home: guard.home, digest: guard.digest, attempts: guard.attempts } } : {}),
      ...(route && decision?.plan ? { stage: decision.plan } : {}),
      // Who admitted the launch (lib/admission.mjs): drain, morse, backlog, or pm for an interactive PM session.
      ...(admission?.checked && env.ORBIT_ADMISSION_BY ? { admission_by: env.ORBIT_ADMISSION_BY } : {}),
      ...(paidReservation ? { paid_reservation: paidReservation } : {}),
      ...(recovery ? { recovery } : {}),
      ...(parent ? { router_parent: parent } : {}),
      ...(Object.hasOwn(context.config, 'router') ? { launch: { id: launchId, main: context.main } } : {}) };
    writeAtomic(join(runDir, 'run.json'), `${JSON.stringify(run, null, 2)}\n`);
    // detached: setsid, so the monitor and the session it starts outlive the dispatching shell and its terminal
    const child = spawnFrozen(process.execPath, ['--import', join(dirname(HERE), '../lib/activation-entry.mjs'), HERE, 'monitor', runDir], { cwd: run.worktree, activationEnv: env, env: sessionEnv({ ...env, ...(parent ? { ORBIT_ROUTER_PARENT: parent } : {}), ORBIT_ACTIVATION_TOKEN: '', ORBIT_STATE_DIR: resolve(root, '..') }, id), detached: true, stdio: 'ignore' });
    if (!child.pid) throw new Error('headless monitor failed to spawn');
    monitorStarted = true;
    child.unref();
    if (parent) attachParent(parent, child.pid);
    writeAtomic(join(runDir, 'run.json'), `${JSON.stringify({ ...run, pid: child.pid }, null, 2)}\n`);
    admission.release();
    recordDelivery({ state: resolve(root, '..'), worktree: dir, task, harness: provider, site: 'headless', run: id, now, warn: say });
    return { id, pid: child.pid, log: runDir };
  } catch (e) {
    if (paidReservation && !monitorStarted) settlePaid(paidReservation, 0, { env });
    // Nothing started: give back the lock this launch took, so the caller's retry finds the worktree free.
    if (mirrorLock && !monitorStarted) {
      const freed = release(dir, mirrorLock);
      if (!freed.ok) say(`worktree lock kept: ${freed.message}`);
    }
    if (!result?.refused) failure ??= 'launch-site-error';
    throw e;
  }
  finally {
    admission?.release();
    if (route && !result) result = { routed: true, executed: { harness: route.harness, ...route.assignment }, excepted: route.excepted ?? [], reasons: [] };
    logLaunch({ context, fixed, result, decision, site: 'headless', task, run: id, ownModel, error: failure, reasons: warnings, env, now, id: launchId }, say);
  }
}

/**
 * The Mirror monitor: one unattended exec turn through the adapter, Mirror's notices in stderr.log, the conversation
 * id in run.json and the Ops record as soon as it is printed, the answer in final.md, the adapter's outcome in
 * exit.json. SIGTERM ends the turn within the adapter's bound (SIGTERM to the group, SIGKILL after two seconds).
 */
async function monitorMirror(runDir, run, brief, release) {
  const err = openSync(join(runDir, 'stderr.log'), 'a');
  const identity = { harness: 'mirror', model: run.model, model_provider: run.model_provider, host: run.host };
  const patchRun = patch => writeAtomic(join(runDir, 'run.json'), `${JSON.stringify({ ...readJson(join(runDir, 'run.json')), ...patch }, null, 2)}\n`);
  const record = run.record && readRecord(dirname(run.record)) ? run.record : null;
  const patchRecord = patch => { if (record) writeAtomic(record, `${JSON.stringify({ ...readJson(record), ...patch }, null, 2)}\n`); };
  const ended = (outcome, extra = {}) => {
    closeSync(err);
    const usage = outcome.session ? mirrorSessionUsage(outcome.session) : null;
    const ended = new Date().toISOString();
    writeAtomic(join(runDir, 'evidence.json'), `${JSON.stringify({ provider: 'mirror', model: usage?.model ?? run.model,
      ...(usage ? { tokens: usage.tokens } : {}), ended })}\n`);
    let observed = null;
    try { observed = observedMirror(readSessionActivitySync({ session: outcome.session, env: process.env })?.entries); } catch { /* unknown stays unknown */ }
    endLaunch(runDir, run, usage?.tokens, { observed, outcome: outcome.state === 'answered' ? 'exited-successfully' : 'failed' });
    writeAtomic(join(runDir, 'final.md'), `${outcome.answer ?? ''}\n`);
    // Publish the completed native record before the exit marker lets readers observe or tear down the run.
    patchRecord({ phase: outcome.session || run.session ? 'ended' : 'failed', pid: null, ended: new Date().toISOString(), exec: { state: outcome.state, failure: outcome.failure ?? null, exit: outcome.exit ?? null } });
    writeAtomic(join(runDir, 'exit.json'), `${JSON.stringify({ ...identity, code: outcome.exit?.code ?? null, signal: outcome.exit?.signal ?? null, ended, state: outcome.state, session: outcome.session ?? run.session ?? null, failure: outcome.failure ?? null, cost_usd: null, ...(usage ? { usage: usage.tokens } : {}), ...extra })}\n`);
    completeWorker(runDir, run, brief, { code: outcome.state === 'answered' ? 0 : 1, signal: outcome.exit?.signal, usage: usage?.tokens, session: outcome.session ?? run.session });
  };
  // The adapter's default: `mirror --no-update --api reflection --model Beam-1.0-501B-A23B --approval-mode <auto in yolo, else
  // approve> exec -`, the brief on stdin (docs/PROVIDERS.md, "Launch sites").
  let plan;
  try {
    const mirrorHost = providerEnv(run.model_provider, process.env, { dir: run.worktree });
    plan = launchPlan({ brief, worktree: run.worktree, provider: run.model_provider, model: run.model, reasoningEffort: run.route?.assignment.effort ?? null, permissionMode: permissionModeFrom(run.flags ?? []), env: record ? mirrorEnv(mirrorHost, record) : mirrorHost });
  } catch (e) {
    if (!(e instanceof MirrorAdapterError)) throw e;
    writeFileSync(join(runDir, 'stderr.log'), `dispatch: Mirror cannot launch (${e.code}): ${e.message}\n`, { flag: 'a' });
    return ended({ state: 'failed', failure: { kind: e.code, message: e.message }, exit: { code: null, signal: null } });
  }
  // A bounded, non-inference probe records the actual executable's version separately from the adapter's pinned
  // contract version. A failed probe leaves it unknown, as for the BATCH launcher's version probe.
  const cli = cliVersion(plan, { detached: true });
  if (cli.version) {
    identity.cli_version = cli.version; patchRun({ cli_version: identity.cli_version }); patchRecord({ cli_version: identity.cli_version });
  } else if (cli.timeout) writeFileSync(join(runDir, 'stderr.log'), `dispatch: ${cli.timeout}\n`, { flag: 'a' });
  // Mirror's own lines go to the run's stderr.log as they arrive; the answer is read back from the adapter at the end.
  const tee = (command, args, options) => {
    const child = spawnFrozen(command, args, options);
    child.stderr?.on('data', d => writeFileSync(join(runDir, 'stderr.log'), d, { flag: 'a' }));
    return child;
  };
  const handle = launchMirror(plan, { spawn: tee });
  release(); releaseStartup();
  patchRecord({ phase: 'exec', started: new Date().toISOString(), permission_mode: plan.record.permission_mode, pid: handle.pid, session: null, exec: null });
  const end = () => { handle.cancel(); };
  process.on('SIGTERM', end); process.on('SIGINT', end);
  handle.session.then(id => { if (id) { patchRun({ session: id }); patchRecord({ session: id }); } });
  const outcome = await handle.done;
  process.off('SIGTERM', end); process.off('SIGINT', end);
  ended(outcome);
}

/**
 * The Antigravity monitor: one unattended `agy -p` turn through the adapter under the dedicated google worker home,
 * its stream-json events in events.jsonl and its stderr in stderr.log as they arrive, the conversation id in run.json
 * once the stream names it, then the priced usage in evidence.json, the launch end (which settles the paid reservation
 * at that price, or keeps it when usage is unknown), the answer in final.md and the adapter's outcome in exit.json.
 * Only an answered turn exits 0. SIGTERM ends the turn within the adapter's bound.
 */
async function monitorAntigravity(runDir, run, brief, release) {
  const patchRun = patch => writeAtomic(join(runDir, 'run.json'), `${JSON.stringify({ ...readJson(join(runDir, 'run.json')), ...patch }, null, 2)}\n`);
  const log = line => writeFileSync(join(runDir, 'stderr.log'), line, { flag: 'a' });
  const model = run.route.assignment.model, provider = run.route.assignment.provider ?? 'google';
  const authMode = provider === 'google-sub' ? 'subscription' : 'api-key';
  // started: agy ran. A turn that never started spent nothing, so its reservation is released at 0, not held as unknown.
  const ended = (outcome, { started = true } = {}) => {
    let events;
    try { events = readFileSync(join(runDir, 'events.jsonl'), 'utf8'); } catch { /* no stream: usage unknown */ }
    const usage = events === undefined ? null : antigravityRunUsage(events, model);
    const tokens = usage?.tokens ?? null, cost = started ? usage?.cost_usd ?? null : 0, at = new Date().toISOString();
    writeAtomic(join(runDir, 'evidence.json'), `${JSON.stringify({ provider: 'antigravity', model, ...(events === undefined ? {} : skillEvidence(events)), ...(tokens ? { tokens } : {}), cost_usd: cost, ended: at })}\n`);
    const answered = outcome.state === 'answered';
    const paidUsd = authMode === 'subscription' ? null : cost;
    const subEstimate = authMode === 'subscription' ? cost : null;
    endLaunch(runDir, run, tokens, { observed: outcome.model ? { model: outcome.model, effort: null } : null,
      outcome: answered ? 'exited-successfully' : 'failed', paid_usd: paidUsd, subscription_estimate_usd: subEstimate });
    writeAtomic(join(runDir, 'final.md'), `${outcome.answer ?? ''}\n`);
    writeAtomic(join(runDir, 'exit.json'), `${JSON.stringify({ harness: 'antigravity', model, model_provider: provider, code: answered ? 0 : 1,
      signal: outcome.exit?.signal ?? null, process: outcome.exit ?? null, ended: at, state: outcome.state, session: outcome.session ?? null,
      failure: outcome.failure ?? null, cost_usd: cost, ...(tokens ? { usage: tokens } : {}) })}\n`);
    completeWorker(runDir, run, brief, { code: answered ? 0 : 1, signal: outcome.exit?.signal, usage: tokens, paid_usd: paidUsd, cost_usd: cost, session: outcome.session });
  };
  let plan;
  try {
    const launchEnv = authMode === 'api-key' ? providerEnv('google', process.env, { dir: run.worktree }) : process.env;
    plan = antigravityPlan({ brief, worktree: run.worktree, model, effort: run.route.assignment.effort, permissionMode: 'unattended',
      runDir, workerHome: run.route.workerHome, authMode, env: launchEnv,
      pushToken: antigravityPushToken({ dir: run.worktree }) });
  } catch (e) {
    if (!(e instanceof AntigravityAdapterError)) throw e;
    log(`dispatch: Antigravity cannot launch (${e.code}): ${e.message}\n`);
    return ended({ state: 'failed', failure: { kind: e.code, message: e.message }, exit: { code: null, signal: null } }, { started: false });
  }
  const cli = cliVersion(plan);
  if (cli.version) patchRun({ cli_version: cli.version });
  else if (cli.timeout) log(`dispatch: ${cli.timeout}\n`);
  const events = openSync(join(runDir, 'events.jsonl'), 'a');
  // Orbit owns the update freeze in the monitor's HOME. Only the agy process swaps homes.
  const handle = launchAntigravity(plan, { spawn: (cmd, args, options) => spawnFrozen(cmd, args, { ...options, activationEnv: process.env }),
    onStdout: d => writeSync(events, d), onStderr: d => log(d) });
  release(); releaseStartup();
  const end = () => { handle.cancel(); };
  process.on('SIGTERM', end); process.on('SIGINT', end);
  handle.session.then(id => { if (id) patchRun({ session: id }); });
  const outcome = await handle.done;
  process.off('SIGTERM', end); process.off('SIGINT', end);
  closeSync(events);
  ended(outcome, { started: Boolean(handle.pid) && outcome.failure?.kind !== 'startup' });
}

/** The run's end line in the launch log (lib/router/launch-log.mjs), before exit.json says the run is over. */
function endLaunch(runDir, run, usage, extra = {}) {
  const warn = message => writeFileSync(join(runDir, 'stderr.log'), `dispatch: ${message}\n`, { flag: 'a' });
  if (run.stage && run.route) {
    try {
      stageReceipt({ home: process.env.HOME, decision: { plan: run.stage, choice: run.route.assignment }, attemptId: run.id,
        dispatchKey: run.task, receiptRef: join(runDir, 'run.json'), harness: run.provider, observed: extra.observed });
    } catch (e) { warn(`stage receipt unavailable: ${e.message}`); }
  }
  if (!run.launch) return;
  if (run.router_parent) revokeParent(run.router_parent);
  if (run.paid_reservation) {
    try { settlePaid(run.paid_reservation, extra.paid_usd ?? null, { tokens: usage }); }
    catch (e) { writeFileSync(join(runDir, 'stderr.log'), `dispatch: usage unreconciled: ${e.message}\n`, { flag: 'a' }); }
  }
  logLaunchEnd({ ...run.launch, usage, ...extra, requested: run.route ? { harness: run.provider, ...run.route.assignment } : null, confidence: readStateRecord(runDir).record?.confidence.value ?? null },
    message => writeFileSync(join(runDir, 'stderr.log'), `dispatch: ${message}\n`, { flag: 'a' }));
}

/** The evidence a worker gave when it challenged its reproducer (its state record's next_action), or null. */
function challengeOf(runDir) {
  const next = readStateRecord(runDir).record?.next_action;
  return typeof next === 'string' && next.startsWith(CHALLENGE_PREFIX) ? next.slice(CHALLENGE_PREFIX.length).trim() || 'no evidence given' : null;
}

/**
 * Both monitors publish exit before transferring the same artifact to a bounded successor. `session` is the session the
 * monitor saw end. A verified implementation failure hands off one successor under the shared two-attempt allowance.
 * Under a bugbash ladder in force (bugbashContext, re-read now, in force only in its initiative's own drain) the rung's
 * outcome is recorded, a challenge included, and nothing is launched here: the drain schedules the next rung, so its
 * note, budget, STOP and worker limit hold for every rung (ops/drain.mjs). `execute` and `relaunch` are the process
 * boundaries: verification's subprocesses and the next launch.
 */
export function completeWorker(runDir, run, brief, { code, signal, usage = null, paid_usd = null, cost_usd = null, env = process.env, session = null, execute, relaunch = launch, now = Date.now() } = {}) {
  if (!run.recovery) return;
  try {
    const verified = verifyCompletion({ dir: run.worktree, acceptance: run.recovery.acceptance, env, ...(execute ? { execute } : {}) });
    if (code !== 0 || signal) verified.failure = null;
    const challenge = challengeOf(runDir);
    if (challenge) verified.failure = { verified: true, class: 'reproducer-challenged', source: 'worker-challenge', evidence: challenge.slice(0, 4000) };
    completeAttempt({ ...run.recovery, ...verified, usage: { tokens: usage, paid_usd, cost_usd } });
    const state = readAttempts(run.recovery.main, run.recovery.artifact);
    const ladder = bugbashContext({ main: run.recovery.main, task: run.task, state, env, now });
    if (ladder?.in_force) return;
    if (run.requested?.profile || state.attempts.length >= 2 || !verified.failure?.verified || !RECOVERY_CLASSES.includes(verified.failure.class) || verified.pending_ci !== false) return;
    const note = recoveryNote({ attempt: state.attempts.length + 1, cap: 2, diagnostics: verified.diagnostics });
    // "Let Orbit decide" recovers as it was dispatched: from the harness and flags that were asked for, with the
    // Router naming the successor, which may run on another harness. The harness that ran is only where the first
    // attempt was routed: relaunching it as --provider refused an Antigravity attempt for its missing --profile
    // before the Router could escalate (BF-MX4KRPE43MX2). A pinned harness recovers within itself, as before.
    const open = run.requested?.pinned === false;
    const forms = open ? readJson(join(runDir, 'briefs.json')) : null;
    if (open) handOver(run.worktree, session ?? run.session ?? null);
    // A rung's brief carries its own recovery note: the next rung's replaces it, so each brief names one rung.
    const fresh = text => `${String(text).split('\n\nBounded recovery: the predecessor has stopped.')[0]}${note}`;
    relaunch({ task: run.task, provider: open ? run.requested.harness : run.provider, dir: run.worktree, flags: open ? run.requested_flags ?? run.flags : run.flags,
      routerHarness: open, root: resolve(runDir, '..'), env, brief: fresh(forms?.[run.requested.harness] ?? brief),
      ...(forms ? { briefs: Object.fromEntries(Object.entries(forms).map(([harness, text]) => [harness, fresh(text)])) } : {}) });
  } catch (e) { writeFileSync(join(runDir, 'stderr.log'), `dispatch: recovery stopped: ${e.message}\n`, { flag: 'a' }); }
}

/**
 * A start the monitor refuses for its environment: the reason in stderr.log and, as the one infrastructure reason, in
 * exit.json's refused state. The launch ends unpaid, and a Router attempt it began is withdrawn, not failed: no worker
 * ran, so neither a worker attempt nor a recovery escalation is spent (BF-MWUB8O0GFVBJ).
 */
function refuseAtMonitor(runDir, run, refusal) {
  // The condition the drain holds the task on, for a refusal that did not name one (another routed harness's).
  if (!refusal.condition) {
    try { refusal = { ...refusal, worktree: refusal.worktree ?? run.worktree, condition: guardCondition({ main: run.launch?.main ?? launchContext(run.worktree).main, cwd: run.worktree, env: process.env }) }; }
    catch { /* without one, the drain does not hold on it */ }
  }
  const detail = refusalLine(refusal);
  writeFileSync(join(runDir, 'stderr.log'), `${detail}\n`, { flag: 'a' });
  endLaunch(runDir, run, null, { outcome: 'failed', paid_usd: 0 });
  if (run.recovery) {
    try { withdrawAttempt(run.recovery); }
    catch (e) { writeFileSync(join(runDir, 'stderr.log'), `dispatch: recovery attempt not withdrawn: ${e.message}\n`, { flag: 'a' }); }
  }
  writeAtomic(join(runDir, 'final.md'), '\n');
  writeAtomic(join(runDir, 'exit.json'), `${JSON.stringify({ code: 1, state: 'refused', error: detail, refusal, ended: new Date().toISOString() })}\n`);
}

/**
 * The monitor's check of a Codex start, immediately before its spawn: the same inspection as dispatch, in the run's
 * worktree and home, through the executable resolved now from the spawn's own environment. A run whose dispatch recorded
 * an executable or controls refuses when either has changed since: a different binary never runs under an earlier proof,
 * and an edited hook is not started unattended. A run recorded before these fields existed is inspected all the same.
 * Returns the check, or null when it refused (the run's exit record then says why).
 */
function recheckCodex(runDir, run, env) {
  const main = run.launch?.main ?? launchContext(run.worktree).main;
  try {
    const guard = verifyCodexStart({ cwd: run.worktree, main, flags: run.flags ?? [], env, home: run.route ? run.route.workerHome ?? null : null,
      routed: Boolean(run.route), ...(run.route ? { writable: true } : {}) });
    const was = run.codex_executable, digest = run.project_guards?.digest;
    if (guard.protected) {
      const why = r => Object.assign(r.refusal, { worktree: guard.worktree, home: guard.home, executable: guard.identity,
        condition: guardCondition({ main, cwd: run.worktree, env, home: guard.home, executable: guard.identity.path }) });
      if (was && !sameExecutable(was, guard.identity)) {
        const e = new GuardRefusal(`the Codex executable changed after dispatch: ${was.executable} (${was.version ?? 'version unknown'}) was inspected, ${guard.identity.executable} (${guard.identity.version}) would start`,
          { code: 'codex-executable-changed', control: 'codex executable', action: 'dispatch again, so the executable that will run is the one inspected' });
        why(e); throw e;
      }
      if (digest && digest !== guard.digest) {
        const e = new GuardRefusal('the project controls changed after dispatch', { code: 'controls-changed', control: '.codex', action: 'review the changed controls, then dispatch again' });
        why(e); throw e;
      }
    }
    if (guard.identity) writeAtomic(join(runDir, 'run.json'), `${JSON.stringify({ ...readJson(join(runDir, 'run.json')), codex_executable: guard.identity,
      ...(guard.protected ? { project_guards: { ...run.project_guards, home: guard.home, digest: guard.digest, monitor: { attempts: guard.attempts, at: new Date().toISOString() } } } : {}) }, null, 2)}\n`);
    return guard;
  } catch (e) {
    if (!(e instanceof GuardRefusal)) throw e;
    if (e.refusal.executable) {
      try { writeAtomic(join(runDir, 'run.json'), `${JSON.stringify({ ...readJson(join(runDir, 'run.json')), codex_executable_refused: e.refusal.executable }, null, 2)}\n`); }
      catch { /* the refusal still stands */ }
    }
    refuseAtMonitor(runDir, run, e.refusal);
    return null;
  }
}

/** monitor: run the provider, then snapshot its actuals before publishing final.md and exit.json. */
function monitor(runDir) {
  const release = acquireActivation();
  try { return monitorActivated(runDir, release); }
  finally { release(); releaseStartup(); }
}

function monitorActivated(runDir, release) {
  const run = readJson(join(runDir, 'run.json'));
  const brief = readFileSync(join(runDir, 'brief.md'), 'utf8');
  // Codex is checked below, at its spawn; another routed harness here.
  if (run.route && run.provider !== 'codex') {
    try { requireProjectGuards({ harness: run.provider, cwd: run.worktree, main: run.launch?.main ?? launchContext(run.worktree).main, workerHome: run.route.workerHome, flags: run.flags }); }
    catch (e) { return refuseAtMonitor(runDir, run, e instanceof GuardRefusal ? e.refusal : new GuardRefusal(e.message).refusal); }
  }
  if (run.provider === 'mirror') return monitorMirror(runDir, run, brief, release);
  if (run.provider === 'antigravity') return monitorAntigravity(runDir, run, brief, release);
  const out = openSync(join(runDir, 'events.jsonl'), 'a'), err = openSync(join(runDir, 'stderr.log'), 'a');
  let done = false;
  const env = { ...providerEnv(run.route?.assignment.provider, process.env, { dir: run.worktree }), ...run.child_caps?.env, ...routeEnv(run.provider, run.route ?? null) };
  // The last provider-start boundary: a Codex start is inspected again, here, against the executable, home, flags and
  // worktree it is about to use, and that same executable is what spawns (BF-MWUB8O0GFVBJ).
  let command = run.provider;
  if (run.provider === 'codex') {
    const checked = recheckCodex(runDir, run, env);
    if (!checked) { closeSync(out); closeSync(err); return; }
    command = checked.identity?.executable ?? command;
  }
  // Codex under yolo's sandbox bypass persists trust for the worktree in the operator's config: undo it on exit.
  const trust = run.provider === 'codex' ? trustSnapshot(run.worktree, { env }) : null;
  const finish = (code, signal) => {   // once: a provider that cannot start emits error, and may emit exit too
    if (done) return;
    done = true;
    if (trust) { const r = restoreTrust(trust); if (r.error) writeFileSync(join(runDir, 'stderr.log'), `dispatch: codex trust entry kept: ${r.error}\n`, { flag: 'a' }); }
    closeSync(out); closeSync(err);
    let events;
    try { events = readFileSync(join(runDir, 'events.jsonl'), 'utf8'); }
    catch (e) { writeFileSync(join(runDir, 'stderr.log'), `dispatch: cannot read events: ${e.message}\n`, { flag: 'a' }); }
    // Closure and the monitor use the same identity checks, transcript lookup and partial-measurement rules.
    const actuals = dispatchedActuals({ task: run.task, cwd: run.worktree,
      env: { ...env, ORBIT_STATE_DIR: resolve(runDir, '../..'), ORBIT_DISPATCH_RUN: basename(runDir) },
      warn: message => writeFileSync(join(runDir, 'stderr.log'), `dispatch: ${message}\n`, { flag: 'a' }) });
    const ended = new Date().toISOString();
    const evidence = { provider: run.provider, ...(events === undefined ? {} : skillEvidence(events)), model: actuals?.model ?? run.model ?? run.route?.assignment?.model,
      ...(actuals?.usage ? { [run.provider === 'codex' ? 'tokens' : 'usage']: actuals.usage } : {}),
      ...(actuals?.cost_usd !== undefined ? { cost_usd: actuals.cost_usd } : {}),
      ...(actuals?.context_pct !== undefined ? { context_pct: actuals.context_pct } : {}), ended };
    writeAtomic(join(runDir, 'evidence.json'), `${JSON.stringify(evidence)}\n`);
    const rows = [...jsonLines(events ?? '')];
    const session = run.provider === 'codex' ? rows.find(r => r.type === 'thread.started')?.thread_id : run.session;
    const observed = sessionObservation(run.provider, session, { main: run.launch?.main, cwd: run.worktree, env })
      ?? (run.provider === 'codex' ? observedCodex(rows) : observedClaude(rows));
    endLaunch(runDir, run, actuals?.usage, { observed, outcome: code === 0 ? 'exited-successfully' : 'failed', paid_usd: run.paid_reservation ? actuals?.cost_usd ?? null : null, subscription_estimate_usd: !run.paid_reservation && authMode(run.provider, env) === 'login' ? actuals?.cost_usd ?? null : null });
    const last = join(runDir, 'last-message.txt');
    const final = (existsSync(last) ? readFileSync(last, 'utf8') : '').trim() || finalFromEvents(run.provider, events ?? '');
    writeAtomic(join(runDir, 'final.md'), `${final}\n`);
    writeAtomic(join(runDir, 'exit.json'), `${JSON.stringify({ code, signal, ended })}\n`);
    completeWorker(runDir, run, brief, { code, signal, usage: actuals?.usage, paid_usd: run.paid_reservation ? actuals?.cost_usd ?? null : null, cost_usd: actuals?.cost_usd ?? null, env, session });
  };
  const strictMcp = Boolean(process.env.ORBIT_DRAIN_ID && process.env.ORBIT_ALLOW_MCP !== '1');
  const argv = providerArgs(run.provider, { brief, runDir, flags: run.flags ?? [], childArgs: run.child_caps?.args ?? [], route: run.route ?? null, strictMcp, ...(run.session ? { session: run.session } : {}) });
  const child = spawn(command, argv,
    { cwd: run.worktree, env, stdio: ['ignore', out, err] });
  child.on('error', (e) => { if (!done) writeFileSync(join(runDir, 'stderr.log'), `dispatch: could not start ${run.provider}: ${e.message}\n`, { flag: 'a' }); finish(127, null); });
  child.on('exit', (code, signal) => finish(code, signal));
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  const dash = rest.indexOf('--');
  const args = dash === -1 ? rest : rest.slice(0, dash), flags = dash === -1 ? [] : rest.slice(dash + 1);
  const opt = (name) => { const i = args.indexOf(name); return i === -1 ? undefined : args[i + 1]; };
  if (cmd === 'record') {
    if (rest.length) throw new Error('usage: orbit dispatch record (JSON on standard input; no arguments)');
    return recordState();
  }
  if (cmd === 'monitor') return monitor(args[0]);
  if (cmd === 'profile-ready') {
    try {
      pinnedProfileReady({ dir: opt('--dir'), provider: opt('--provider'), profile: opt('--profile') });
      if (args.includes('--json')) console.log(JSON.stringify({ ready: true }));
    } catch (e) {
      if (args.includes('--json')) {
        console.log(JSON.stringify({ ready: false, code: e.code ?? null, reason: e.message }));
        process.exitCode = 1;
        return;
      }
      throw e;
    }
    return;
  }
  if (cmd === 'launch') {
    const decisionFile = opt('--router-decision') ?? process.env.ORBIT_ROUTER_DECISION, gatesFile = opt('--router-gates') ?? process.env.ORBIT_ROUTER_GATES;
    // --brief-for <harness>=<file>, once per harness the Router may choose in place of --provider.
    const briefs = {};
    for (let i = args.indexOf('--brief-for'); i !== -1; i = args.indexOf('--brief-for', i + 1)) {
      const [, harness, file] = /^([a-z]+)=(.+)$/.exec(args[i + 1] ?? '') ?? []; // safety-allow: regular-expression match, no child process
      if (!PROVIDERS.includes(harness)) throw new Error(`--brief-for takes <harness>=<file> for claude, codex, mirror or antigravity, not ${harness ?? args[i + 1] ?? 'nothing'}`);
      try { briefs[harness] = readFileSync(file, 'utf8'); } catch (e) { throw new Error(`cannot read the ${harness} brief ${file}: ${e.message}`, { cause: e }); }
      if (!briefs[harness].trim()) throw new Error(`the ${harness} brief ${file} is empty`);
    }
    const r = launch({ task: opt('--task'), provider: opt('--provider'), profile: opt('--profile'), host: opt('--host') ?? (args.includes('--host') ? '' : undefined), dir: opt('--dir'), brief: readFileSync(0, 'utf8'), ...(Object.keys(briefs).length ? { briefs } : {}), flags, decisionFile, gatesFile, routerHarness: args.includes('--router-harness'), root: dispatchDir({ state: opt('--state') }) });
    console.log(`run=${r.id} pid=${r.pid} log=${r.log}`);
    // What started, from the launch record: the shell's dispatched line names this, never the requested --provider.
    const launched = launchedText(readJson(join(r.log, 'run.json')));
    if (launched) console.log(`launched=${launched}`);
    return;
  }
  if (cmd === 'status') {
    const minutes = Number(opt('--silent-minutes') ?? process.env.ORBIT_DISPATCH_SILENT_MINUTES ?? SILENT_MINUTES);
    if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('--silent-minutes takes a positive number');
    const root = dispatchDir({ state: opt('--state') });
    const { readLanes, lanesUnavailable } = await import('./lane_status.mjs');
    const lanes = await readLanes(process.cwd(), { state: dirname(root) });
    let runs;
    try { runs = listRuns(root, { silentMs: minutes * 60_000 }); }
    catch (e) { console.log(args.includes('--json') ? JSON.stringify({ unavailable: e.message, runs: [] }) : `lanes: unavailable · ${e.message}`); return; }
    const why = lanesUnavailable(lanes), outcomes = Array.isArray(lanes) ? lanes : lanes.rows ?? [];
    const rows = runs.map(r => ({ ...r, verdict: outcomes.find(v => v.task === r.task && v.run === r.id)?.verdict ?? (why ? 'unavailable' : 'superseded'),
      ...(why ? { lanes_unavailable: why } : {}) }));
    console.log(args.includes('--json') ? JSON.stringify(!rows.length && why ? { unavailable: why, runs: [] } : rows, null, 2) : statusText(runs, Date.now(), lanes));
    return;
  }
  process.stderr.write('usage: dispatch_headless.mjs launch --task <id> --provider claude|codex|mirror|antigravity --dir <worktree> [--router-harness] [--brief-for <harness>=<file>]... [--profile <id>] [--host reflection|openrouter] [-- flags] | status [--silent-minutes <n>] [--json] | record (JSON on standard input)\n');
  process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === HERE) {
  try { await main(process.argv.slice(2)); }
  catch (e) { process.stderr.write(`dispatch: ${e.message}\n`); process.exitCode = 1; }
}
