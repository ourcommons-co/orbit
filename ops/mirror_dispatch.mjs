#!/usr/bin/env node
// mirror_dispatch.mjs: the Ops consumer of the native Mirror adapter (EN-MVOJ0ANQA7FO): a backlog task dispatched to
// Beam (Mirror) from BACKLOG, `task mirror-tab` or a NOT LANDED resume (ops/agents.zsh, _task_pick and _mirror_run).
// Mirror is the harness, Beam the hosted model; lib/mirror-adapter.mjs is the only place that knows the CLI's
// contract, and this module keeps what Orbit owns: the task's worktree, its launch record, the operator's consent,
// liveness, resume and the measurements a closure records. Nothing here calls a model or runs a tool loop.
//
//   mirror_dispatch.mjs ready                                        exit 0 when a Mirror dispatch can start here
//                                                                    (executable, key, no base-URL override, the usage
//                                                                    notice accepted), else the problems, one per line
//   <brief> | mirror_dispatch.mjs prepare --dir <worktree> [--task <id>] [--host reflection|openrouter] [--model <id>] [--resume <session>]
//                                                                    write the launch record and the brief (or, for a
//                                                                    resume, the resume brief beside the recorded session)
//   mirror_dispatch.mjs run --dir <worktree> [--resume] [-- --approval-mode auto|approve]
//                                                                    the tab's command: run the brief as one unattended
//                                                                    `exec` turn, then open the same conversation
//                                                                    interactively; --resume opens the recorded one
//   mirror_dispatch.mjs status --dir <worktree> [--json]             the record and whether its process still runs
//   mirror_dispatch.mjs record --dir <worktree>                      the launch record as JSON
//   mirror_dispatch.mjs conversation --dir <worktree>                the exact conversation a resume may open, or why not
//
// Records live under <state>/mirror/<worktree name>-<hash>/ (<state> is $ORBIT_STATE_DIR, else the main checkout's
// .orbit, as dispatch_headless.mjs): record.json, brief.md, resume-brief.md and the adapter's run logs. One record per
// worktree: the worktree's lock (orbit:session=mirror:<ms>, plugin/lib/worktree-owner.mjs) says Mirror holds it, the
// record says which conversation, on which provider and model, so a resume targets that exact conversation and never
// the newest one in a shared store.
//
// Why exec, then the TUI: Mirror 0.1.1's interactive session takes no prompt from the command line (a positional
// argument selects exec), so the brief goes to `exec -` on stdin, which also prints the conversation id; `exec`
// cannot resume, but the TUI can (`--conversation-id`), so the operator's tab lands in that conversation with the
// first turn done or stopped. The decision and its alternatives are recorded on the task (EN-MVOJ0ANQA7FO). While
// that turn runs, ops/mirror_progress.mjs shows its steps from Mirror's agent store, since exec prints none.
import { providerKey, providerEnv } from '../lib/router/provider-key.mjs';
import { spawn as spawnChild, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { isMain } from '../lib/is-main.mjs';
import {
  CONVERSATION_ID, HOSTED_PROVIDERS, MIRROR_CHECKED, MirrorAdapterError, cliDatabase, consentStatus, findExecutable, launch, launchPlan, mirrorHome,
  readSessionActivitySync, readSessionRecordSync, readSessionUsageSync, resumePlan,
} from '../lib/mirror-adapter.mjs';
import { summaryLine, watchTurn } from './mirror_progress.mjs';
import { prependPack } from '../lib/pack-delivery.mjs';
import { attachLaunchSession, findNativeSession, reserveSession } from '../lib/session-names.mjs';
import { HARNESSES } from '../chain/harnesses.mjs';
import { withGuidance } from '../plugin/lib/delegation-guidance.mjs';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { listTrees, owner, treeAt } from '../plugin/lib/worktree-owner.mjs';

const MIRROR_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

export const HARNESS = 'mirror';
/** The hosted Beam dispatch default: Reflection's own route qualified by RS-MVUBTHCDWW48. */
export const BEAM = Object.freeze({ provider: 'reflection', model: 'Beam-1.0-501B-A23B' });
/** Resolve an explicit host as a pair; the provider's native model id differs between hosts. */
export function mirrorSelection(host = BEAM.provider, model = null) {
  if (!Object.hasOwn(HOSTED_PROVIDERS, host)) refuse(`unsupported Mirror host ${JSON.stringify(host)}: use reflection or openrouter`);
  return { provider: host, model: model ?? (host === 'reflection' ? BEAM.model : 'reflection/beam-1.0-501b-a23b') };
}
export { CONVERSATION_ID as MIRROR_SESSION_ID };

/** A refusal of this consumer's own: the message says what to do; nothing falls back to another harness. */
export class MirrorDispatchError extends Error {
  constructor(message) { super(message); this.name = 'MirrorDispatchError'; }
}
const refuse = (message) => { throw new MirrorDispatchError(message); };

// The `mirror` executable is a Python console script: ps shows its interpreter first (`/…/python3.12 /…/bin/mirror
// --no-update …`), and a fixture one shows node. A word that is itself `mirror` is the native binary form.
const INTERPRETER = /^(?:python[\d.]*|node|uv)$/;

/** Whether a process command line is Mirror's: `mirror …`, or an interpreter running a script named mirror. */
export function isMirrorCommand(args) {
  const words = String(args ?? '').trim().split(/\s+/);
  if (!words[0]) return false;
  if (basename(words[0]) === 'mirror') return true;
  return INTERPRETER.test(basename(words[0])) && words.length > 1 && basename(words[1]) === 'mirror';
}

/** Mirror's own argv from a command line (after the interpreter and script when present), or null when it is not Mirror's. */
export function mirrorArgv(args) {
  if (!isMirrorCommand(args)) return null;
  const words = String(args).trim().split(/\s+/);
  return words.slice(basename(words[0]) === 'mirror' ? 1 : 2);
}

/** <state>/mirror: --state, else ORBIT_STATE_DIR, else the main checkout's .orbit (the cwd's git common dir). */
export function mirrorDir({ state, env = process.env, cwd = process.cwd() } = {}) {
  if (state) return join(resolve(state), 'mirror');
  if (env.ORBIT_STATE_DIR) return join(resolve(env.ORBIT_STATE_DIR), 'mirror');
  const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  if (r.status !== 0) throw new MirrorDispatchError('not in a git repository: pass --state or set ORBIT_STATE_DIR');
  return join(dirname(r.stdout.trim()), '.orbit', 'mirror');
}

const realDir = (worktree) => {
  let real;
  try { real = realpathSync(worktree); if (!statSync(real).isDirectory()) real = null; } catch { real = null; }
  return real ?? refuse(`${worktree}: not a directory`);
};

/** The record folder for a worktree: its name, then a hash of its real path (two worktrees may share a name). */
export function recordDir(root, worktree) {
  const real = realDir(worktree);
  return join(root, `${basename(real)}-${createHash('sha1').update(real).digest('hex').slice(0, 8)}`);
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
export const readRecord = (dir) => readJson(join(dir, 'record.json'));
const writeRecord = (dir, record) => writeAtomic(join(dir, 'record.json'), `${JSON.stringify(record, null, 2)}\n`);
const samePath = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };

/**
 * What stands between this shell and a Mirror dispatch, before any worktree is cut or reserved: the executable on
 * PATH, the hosted route's key in the environment (its presence, never its value), no base-URL override, and
 * Mirror's usage notice accepted once by the operator. Directory trust is per worktree and handled at launch.
 */
export function ready({ env = process.env, dir = process.cwd(), host = BEAM.provider } = {}) {
  const problems = [];
  const push = (code, message) => problems.push({ code, message });
  if (!env.HOME) push('configuration', 'the shell has no HOME; Mirror reads ~/.mirror');
  if (!findExecutable(env)) push('executable', `mirror is not on PATH: install the pinned release (${MIRROR_CHECKED.pin})`);
  const { provider } = mirrorSelection(host);
  const hosted = HOSTED_PROVIDERS[provider];
  if (!env[hosted.key_env]?.trim() && !providerKey(provider, { env, dir, presenceOnly: true })) push('credentials', `${hosted.key_env} is not set: export the hosted route's key in the shell that dispatches`);
  if (hosted.base_url_env && env[hosted.base_url_env]) push('base_url', `${hosted.base_url_env} is set: it would redirect the hosted route away from ${hosted.endpoint}; unset it`);
  if (env.HOME) {
    const consent = consentStatus(env, env.HOME);
    if (consent.error) push('consent', consent.error);
    else if (!consent.usage) push('consent', "Mirror's usage notice is not acknowledged: open mirror interactively once and accept it");
  }
  return problems;
}

/**
 * Record directory trust for an Orbit task worktree on the operator's behalf (agent decision, EN-MVOJ0ANQA7FO): the
 * operator chose Beam (Mirror) for this task, and Mirror would ask the same question interactively in the tab that
 * is about to open. Only a linked worktree of the adopted repository qualifies, never the main checkout or a folder
 * outside it, and only once the operator has accepted Mirror's usage notice themselves; Orbit never acknowledges
 * that. Returns {ok, wrote, file} or {ok: false, reason}.
 */
export function trustDirectory({ env = process.env, worktree } = {}) {
  const real = realDir(worktree);
  const main = mainCheckout(real);
  const tree = main && main !== real ? treeAt(listTrees(main), real) : null;
  if (!tree || tree.main || tree.path !== real) return { ok: false, reason: `${real} is not a linked worktree of an adopted repository: Orbit records trust only for the task worktrees it cut; open mirror there yourself to trust it` };
  const file = join(mirrorHome(env), 'config.json');
  let values;
  try { values = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; } catch (e) { return { ok: false, reason: `${file}: ${e.message}` }; }
  if (!values || typeof values !== 'object' || Array.isArray(values)) return { ok: false, reason: `${file}: not a JSON object` };
  if (values.usage_warning_acknowledged !== true) return { ok: false, reason: "Mirror's usage notice is not acknowledged: open mirror interactively once and accept it" };
  const dirs = Array.isArray(values.trusted_directories) ? values.trusted_directories.filter((d) => typeof d === 'string') : [];
  if (dirs.includes(real)) return { ok: true, wrote: false, file };
  writeAtomic(file, `${JSON.stringify({ ...values, trusted_directories: [...dirs, real] }, null, 2)}\n`);
  return { ok: true, wrote: true, file };
}

/**
 * Write the launch record and the brief for a worktree. A fresh dispatch names the hosted provider and model
 * explicitly (BEAM unless the caller chose another id) and starts with no conversation; a resume (`resume` is the
 * recorded conversation id) keeps the record and saves the resume brief beside it. Returns {dir, record}.
 */
export function prepare({ task = null, worktree, brief, provider = BEAM.provider, model = mirrorSelection(provider).model, root, resume = null, now = new Date(), env = process.env } = {}) {
  if (typeof brief !== 'string' || !brief.trim()) refuse('the brief is empty');
  if (!Object.hasOwn(HOSTED_PROVIDERS, provider)) refuse(`unsupported provider ${JSON.stringify(provider)}: the qualified hosted route is ${BEAM.provider}`);
  if (typeof model !== 'string' || !model.trim() || model.startsWith('-')) refuse(`the model must be an explicit id, got ${JSON.stringify(model)}`);
  const real = realDir(worktree), dir = recordDir(root, real), existing = readRecord(dir);
  mkdirSync(dir, { recursive: true });
  if (resume !== null) {
    if (!existing?.session) refuse(`no Mirror conversation is recorded for ${real}: nothing to resume; start fresh instead`);
    if (existing.session !== resume) refuse(`the resume names conversation ${resume}, but ${real} records ${existing.session}`);
    writeFileSync(join(dir, 'resume-brief.md'), brief);
    const record = { ...existing, ...(task ? { task } : {}), resume_brief: 'resume-brief.md', prepared: now.toISOString() };
    writeRecord(dir, record);
    return { dir, record };
  }
  writeFileSync(join(dir, 'brief.md'), brief);
  const hosted = HOSTED_PROVIDERS[provider];
  const record = {
    harness: HARNESS, version: MIRROR_CHECKED.version, task, worktree: real, provider, api: hosted.api, endpoint: hosted.endpoint, model,
    prepared: now.toISOString(), started: null, ended: null, session: null, pid: null, phase: 'prepared', permission_mode: null, exec: null,
    previous: existing?.session ?? null,
    ...reserveName({ root, env, task, worktree: real, now }),
  };
  writeRecord(dir, record);
  return { dir, record };
}

/**
 * A fresh dispatch's pending spoken session name (lib/session-names.mjs), kept on the record as sessionName and
 * sessionLaunchRef. Mirror runs no Orbit hook, so the name reaches the session in its exec brief and binds once Mirror
 * prints the conversation. A project whose state cannot hold a name dispatches unnamed.
 */
function reserveName({ root, env, task, worktree, now }) {
  if (env.ORBIT_NO_SESSION_NAME) return {};   // the adopter's opt-out (changelog.d/en-mx5g8h29icer.md)
  // No recordFile and no host: Mirror's own store verifies the binding (cwd and model; it records no host), so a later
  // dispatch rewriting record.json cannot contradict it.
  try {
    const r = reserveSession({ stateDir: dirname(root), env, provider: HARNESS, store: cliDatabase(env), sessionCwd: worktree, task, now });
    return r.ok ? { sessionName: r.record.name, sessionLaunchRef: r.record.launchRef } : {};
  } catch { return {}; }
}

/** The name this project holds for a Mirror conversation (bound or pending), or null; reads, never publishes. */
function spokenName({ root, env, session }) {
  try { return findNativeSession({ stateDir: dirname(root), env, provider: HARNESS, store: cliDatabase(env), nativeId: session }); }
  catch { return null; }
}

/** Join the conversation Mirror printed to this dispatch's reserved name; binds once Mirror's store has the turn. */
async function bindName({ record, root, env, worktree }) {
  if (!record.sessionLaunchRef || !record.session) return null;
  try {
    return await attachLaunchSession({ stateDir: dirname(root), env, launchRef: record.sessionLaunchRef, provider: HARNESS,
      store: cliDatabase(env), nativeId: record.session, sessionCwd: worktree });
  } catch { return null; }
}

/** The approval mode the launch flags select: yolo's `--approval-mode auto` (plugin/lib/autonomy.mjs), else approve. */
export function permissionModeFrom(flags = []) {
  if (!flags.length) return 'approve';
  if (flags.length === 2 && flags[0] === '--approval-mode' && ['auto', 'approve'].includes(flags[1])) return flags[1];
  refuse(`unsupported launch flags ${JSON.stringify(flags)}: only --approval-mode auto|approve`);
}

// The caller's own session markers and run, which are not this session's (dispatch_headless.mjs does the same).
const NOT_INHERITED = new Set(['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'ORBIT_SESSION_ROLE']);

/** The environment Mirror and its tools start with: the shell's, less the caller's markers, plus the record's path. */
export function launchEnv(env, recordFile) {
  const out = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('CHAIN_') && !NOT_INHERITED.has(k)));
  return { ...out, ORBIT_MIRROR_RECORD: recordFile };
}

const ADVICE = {
  credentials: 'export the hosted route\'s key in the shell that dispatches, then dispatch again',
  consent: 'open mirror interactively in that folder once, accept its notices, then dispatch again',
  startup: `check the Mirror install (${MIRROR_CHECKED.pin}) and ~/.mirror/logs`,
  provider: 'the hosted route refused the request; check the OpenRouter account, then dispatch again',
  limits: 'the brief or run limits refused the turn; see the record folder\'s mirror-stderr.log',
  interrupted: 'the turn was ended before Mirror started a conversation; dispatch again when ready',
};

/**
 * The tab's command. A fresh dispatch: consent (recording directory trust for the task worktree), the adapter's
 * launch of `exec -` on the brief with its output relayed to the terminal and the conversation id recorded as soon
 * as Mirror prints it, then the same conversation opened interactively. A resume: the recorded conversation opened
 * interactively, after the adapter checks it against Mirror's own store. Resolves to the exit code the shell
 * returns; refuses (throws) when nothing can start, and never starts another harness.
 */
export async function run({ worktree, root, env = process.env, flags = [], resume = false, stdout = process.stdout, stderr = process.stderr, spawn = spawnChild, now = () => new Date() } = {}) {
  const real = realDir(worktree), dir = recordDir(root, real), record = readRecord(dir);
  const say = (line) => stderr.write(`mirror dispatch: ${line}\n`);
  if (!record) refuse(`no Mirror dispatch is prepared for ${real}: dispatch the task from Ops BACKLOG (Beam (Mirror)) or task mirror-tab`);
  const update = (patch) => { Object.assign(record, patch); writeRecord(dir, record); };
  const childEnv = launchEnv(providerEnv(record.provider, env, { dir: real }), join(dir, 'record.json'));
  if (resume) {
    if (!record.session) refuse(`no Mirror conversation is recorded for ${real}: the first turn never started; start fresh instead`);
    const plan = await resumePlan({ session: record.session, worktree: real, provider: record.provider, model: record.model, record, env: childEnv });
    const briefFile = join(dir, 'resume-brief.md');
    if (existsSync(briefFile)) {
      stdout.write(`${readFileSync(briefFile, 'utf8').trimEnd()}\n\n`);
      say(`the resume brief above is saved at ${briefFile}; Mirror's interactive session takes no prompt from the command line, so point it at what you need`);
    }
    say(`resuming conversation ${record.session} (${record.model} via ${record.api}) in ${real}`);
    // Mirror runs no Orbit startup hook: the reopen itself says which name this conversation holds.
    const named = spokenName({ root, env, session: record.session });
    if (named) say(`session ${named.name} (${named.status}); look it up with orbit session show ${named.name}`);
    return interactive(plan, update, spawn, say, now);
  }
  const brief = existsSync(join(dir, 'brief.md')) ? readFileSync(join(dir, 'brief.md'), 'utf8') : refuse(`${dir}: no brief.md; prepare the dispatch again`);
  const permissionMode = permissionModeFrom(flags);
  const consent = consentStatus(env, real);
  if (consent.error) refuse(`${consent.error}; nothing was launched`);
  if (!consent.usage) refuse("Mirror's usage notice is not acknowledged: open mirror interactively once and accept it; nothing was launched");
  if (!consent.directory) {
    const trust = trustDirectory({ env, worktree: real });
    if (!trust.ok) refuse(`${trust.reason}; nothing was launched`);
    if (trust.wrote) say(`trusted ${real} for Mirror on your behalf, as an Orbit task worktree; undo by removing it from trusted_directories in ${trust.file}`);
  }
  let plan;
  const named = record.sessionName && !env.ORBIT_NO_SESSION_NAME
    ? `Your Orbit session name is ${record.sessionName} (pending until Mirror records this conversation); peers look it up with \`orbit session show ${record.sessionName}\`.\n\n${brief}`
    : brief;
  try { plan = launchPlan({ brief: named, worktree: real, provider: record.provider, model: record.model, permissionMode, env: childEnv }); }
  catch (e) { if (e instanceof MirrorAdapterError) refuse(`${e.message}; nothing was launched`); throw e; }
  update({ phase: 'exec', started: now().toISOString(), ended: null, permission_mode: permissionMode, session: null, pid: null, exec: null });
  const tee = (command, args, options) => {
    const child = spawn(command, args, options);
    child.stdout?.on('data', (d) => stdout.write(d));
    child.stderr?.on('data', (d) => stderr.write(d));
    return child;
  };
  const handle = launch(plan, { spawn: tee, log: dir });
  update({ pid: handle.pid });
  say(`running the brief as one unattended turn in ${real} (${record.model} via ${record.api}, approval mode ${permissionMode}); the interactive view opens when it ends. Ctrl-C ends the turn early.`);
  let watcher = null;
  handle.session.then((id) => {
    if (!id) return;
    update({ session: id });
    say(`conversation ${id}; its steps follow as Mirror records them`);
    watcher = watchTurn({ session: id, read: (query) => readSessionActivitySync({ ...query, env: childEnv }), write: (line) => stderr.write(line), worktree: real, columns: stderr.columns });
  });
  let hungUp = false;
  const end = signal => { hungUp ||= signal === 'SIGHUP'; handle.cancel(); };
  for (const signal of MIRROR_SIGNALS) process.on(signal, end);
  let outcome;
  try { outcome = await handle.done; } finally { for (const signal of MIRROR_SIGNALS) process.off(signal, end); }
  const summary = watcher ? summaryLine(watcher.stop()) : null;
  update({ session: outcome.session ?? record.session, pid: null, exec: { state: outcome.state, failure: outcome.failure, exit: outcome.exit, ended: now().toISOString() } });
  if (hungUp) {
    update({ phase: 'ended', ended: now().toISOString() });
    return 129;
  }
  if (summary) say(summary);
  if (!record.session) {
    update({ phase: 'failed', ended: now().toISOString() });
    const kind = outcome.failure?.kind ?? outcome.state;
    refuse(`mirror started no conversation (${kind}: ${outcome.failure?.message ?? `exit ${outcome.exit.code}`}); ${ADVICE[kind] ?? 'see the record folder\'s mirror-stderr.log'}: ${dir}`);
  }
  const naming = await bindName({ record, root, env: childEnv, worktree: real });
  if (naming?.name) {
    update({ sessionName: naming.name, sessionBinding: naming.status });
    say(`session ${naming.name} (${naming.status}${naming.status === 'bound' ? `, conversation ${record.session}` : naming.reason ? `: ${naming.reason}` : ''}); look it up with orbit session show ${naming.name}`);
  }
  if (outcome.state !== 'answered') say(`the unattended turn ended ${outcome.state}${outcome.failure ? ` (${outcome.failure.kind}: ${outcome.failure.message})` : ''}; continue it in the interactive view`);
  const plan2 = await resumePlan({ session: record.session, worktree: real, provider: record.provider, model: record.model, record, env: childEnv });
  return interactive(plan2, update, spawn, say, now);
}

// The interactive phase: Mirror's TUI on the terminal, its pid recorded while it runs.
function interactive(plan, update, spawn, say, now) {
  const child = spawn(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, stdio: 'inherit' });
  update({ phase: 'interactive', pid: child.pid ?? null });
  return new Promise((done) => {
    // The TUI inherits the terminal, but the parent can receive its hangup first.
    const hangup = () => { child.kill('SIGHUP'); };
    process.on('SIGHUP', hangup);
    const finish = (code) => {
      process.off('SIGHUP', hangup);
      update({ phase: 'ended', pid: null, ended: now().toISOString() }); done(code);
    };
    child.on('error', (e) => { say(`could not open the interactive view: ${e.message}`); finish(127); });
    child.on('exit', (code, signal) => finish(code ?? (signal ? 128 : 1)));
  });
}

/** pid's command line; null when no process has it; undefined when ps cannot say and the pid lives. */
export function commandOf(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  const utf8 = process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8';
  const r = spawnSync('ps', ['-ww', '-o', 'args=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: utf8 } });
  if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  try { process.kill(pid, 0); return undefined; } catch (e) { return e.code === 'EPERM' ? undefined : null; }
}

/**
 * The record and its process state: `none` (no record), `prepared` (no turn yet), `exited` (the run ended, or its
 * pid is gone or now runs a command that is not Mirror's: a reused pid is never taken for the session), `unknown`
 * (its pid lives but ps cannot read it) or `running`.
 */
export function status({ worktree, root, probe = commandOf } = {}) {
  const real = realDir(worktree), dir = recordDir(root, real), record = readRecord(dir);
  if (!record) return { harness: HARNESS, worktree: real, state: 'none', log: dir };
  const base = { harness: HARNESS, task: record.task ?? null, worktree: record.worktree, provider: record.provider, model: record.model, session: record.session, phase: record.phase, pid: record.pid, started: record.started, ended: record.ended, exec: record.exec?.state ?? null, log: dir };
  if (record.phase === 'prepared') return { ...base, state: 'prepared' };
  if (record.phase === 'ended' || record.phase === 'failed' || !record.pid) return { ...base, state: 'exited' };
  const command = probe(record.pid);
  if (command === undefined) return { ...base, state: 'unknown' };
  if (!command || !isMirrorCommand(command)) return { ...base, state: 'exited', reused_pid: Boolean(command) };
  return { ...base, state: 'running' };
}

export const statusText = (s) => s.state === 'none' ? `no Mirror dispatch for ${s.worktree}`
  : [s.state, s.task ?? '?', `${s.model} via ${s.provider}`, s.session ?? 'no conversation', s.state === 'running' ? `pid ${s.pid}` : (s.exec ? `turn ${s.exec}` : s.phase), s.worktree].join('  ');

/**
 * The exact conversation a resume may open for a worktree: the record's, checked against Mirror's own store (the
 * conversation exists, was started in this worktree, with the recorded model). {ok: true, conversation} with
 * {engine, session, model, provider, at}, or {ok: false, reason}; never the newest conversation in the store.
 */
export function mirrorConversation({ worktree, root, env = process.env } = {}) {
  const real = realDir(worktree), record = readRecord(recordDir(root, real));
  if (!record) return { ok: false, reason: 'no Mirror launch record exists for this worktree' };
  if (!record.session) return { ok: false, reason: 'its Mirror record has no conversation: the first turn never started' };
  let recorded;
  try { recorded = readSessionRecordSync({ session: record.session, env }); } catch (e) { return { ok: false, reason: `Mirror's store cannot be read (${e.message})` }; }
  if (!recorded) return { ok: false, reason: `conversation ${record.session} is not in Mirror's store` };
  if (recorded.cwd !== real) return { ok: false, reason: `conversation ${record.session} was started in ${recorded.cwd}, not ${real}` };
  if (recorded.model !== record.model) return { ok: false, reason: `conversation ${record.session} is recorded with model ${JSON.stringify(recorded.model)}, not ${record.model}` };
  const at = Date.parse(recorded.updated_at) || Date.parse(record.started ?? '') || null;
  return { ok: true, conversation: { engine: HARNESS, session: record.session, model: record.model, provider: record.provider, ...(at ? { at: at / 1000 } : {}) } };
}

/**
 * The Mirror session a closure in `cwd` belongs to, or null: the record ORBIT_MIRROR_RECORD names (the launch puts it
 * in Mirror's environment) when it is this worktree's and has a conversation; else this worktree's own record, when
 * Mirror's lock holds the worktree. Never a record of another worktree, never the newest conversation.
 */
export function mirrorSession({ env = process.env, cwd = process.cwd(), root = null } = {}) {
  const named = env.ORBIT_MIRROR_RECORD ? readJson(env.ORBIT_MIRROR_RECORD) : null;
  if (named) return named.harness === HARNESS && samePath(named.worktree, cwd) && CONVERSATION_ID.test(named.session ?? '') ? { record: named, via: 'environment' } : null;
  let real, main;
  try { real = realpathSync(cwd); main = mainCheckout(real); } catch { return null; }
  if (!main || main === real) return null;
  const hold = owner(treeAt(listTrees(main), real));
  if (hold.kind !== 'session' || !String(hold.id).startsWith('mirror:')) return null;
  const record = readRecord(recordDir(root ?? mirrorDir({ env, cwd: real }), real));
  if (!record || record.harness !== HARNESS || !samePath(record.worktree, real) || !CONVERSATION_ID.test(record.session ?? '')) return null;
  return { record, via: 'worktree' };
}

/**
 * The actuals a closure records for a Mirror session: the conversation, harness mirror, the model Mirror's records
 * name (the launch's model when the records name none or several) and the four token buckets from the agent store,
 * summed once per record entry. Cost is never known. Records that cannot be read leave usage absent and warn.
 */
export function mirrorActuals(record, { env = process.env, warn = (message) => console.error(`backlog: ${message}`) } = {}) {
  const actuals = { session: record.session, harness: HARNESS };
  let usage = null;
  try { usage = readSessionUsageSync({ session: record.session, env }); }
  catch (e) { warn(`Mirror's records cannot be read for ${record.session} (${e.message}); closing with unknown measurements`); }
  const served = (usage?.models ?? []).filter((m) => m && m !== 'unknown');
  const model = served.length === 1 ? served[0] : record.model;
  if (typeof model === 'string' && model.trim()) actuals.model = model;
  if (usage?.tokens && !usage.malformed && !usage.unnormalised) actuals.usage = { input: usage.tokens.input, cache_creation: usage.tokens.cache_creation, cache_read: usage.tokens.cache_read, output: usage.tokens.output };
  return actuals;
}

/** The record naming `session`, from every record under root, or null. */
export function recordForSession(root, session) {
  if (!existsSync(root) || !CONVERSATION_ID.test(session ?? '')) return null;
  for (const name of readdirSync(root)) {
    const record = readRecord(join(root, name));
    if (record?.session === session) return record;
  }
  return null;
}

function parseFlags(argv) {
  const flags = {}, rest = [];
  const dash = argv.indexOf('--');
  const own = dash === -1 ? argv : argv.slice(0, dash), passed = dash === -1 ? [] : argv.slice(dash + 1);
  for (let i = 0; i < own.length; i++) {
    const a = own[i];
    if (a.startsWith('--')) { const next = own[i + 1]; if (next !== undefined && !next.startsWith('--')) { flags[a.slice(2)] = next; i++; } else flags[a.slice(2)] = true; }
    else rest.push(a);
  }
  return { flags, rest, passed };
}

export async function main(argv = process.argv.slice(2), { env = process.env, out = process.stdout, err = process.stderr, spawn = spawnChild } = {}) {
  const { flags, rest, passed } = parseFlags(argv);
  const print = (value) => out.write(`${JSON.stringify(value, null, 2)}\n`);
  const root = () => mirrorDir({ state: flags.state, env, cwd: flags.dir ?? process.cwd() });
  const dir = () => flags.dir ?? refuse('--dir <worktree> is required');
  try {
    switch (rest[0]) {
      case 'ready': { const problems = ready({ env, dir: flags.dir ?? process.cwd(), host: flags.host }); for (const p of problems) out.write(`${p.message}\n`); return problems.length ? 1 : 0; }
      case 'prepare': {
        // A fresh turn starts with the task's pack (docs/PACKS.md#delivery) and ends with the delegation guidance its
        // registry row delivers in the brief (chain/harnesses.mjs); a resume's brief is only what it asks.
        const input = readFileSync(0, 'utf8');
        const brief = flags.resume ? input : withGuidance(prependPack(dir(), input), HARNESSES[HARNESS], { env });
        const r = prepare({ task: flags.task ?? null, worktree: dir(), brief, ...mirrorSelection(flags.host, flags.model), root: root(), resume: flags.resume ?? null, env });
        print({ dir: r.dir, record: r.record }); return 0;
      }
      case 'run': return await run({ worktree: dir(), root: root(), env, flags: passed, resume: Boolean(flags.resume), stdout: out, stderr: err, spawn });
      case 'status': { const s = status({ worktree: dir(), root: root() }); if (flags.json) print(s); else out.write(`${statusText(s)}\n`); return s.state === 'none' ? 1 : 0; }
      case 'record': { const r = readRecord(recordDir(root(), dir())); print(r); return r ? 0 : 1; }
      case 'conversation': { const c = mirrorConversation({ worktree: dir(), root: root(), env }); print(c); return c.ok ? 0 : 1; }
      default: refuse('usage: mirror_dispatch.mjs ready | prepare --dir <worktree> [--task <id>] [--host reflection|openrouter] [--model <id>] [--resume <session>] | run --dir <worktree> [--resume] [-- flags] | status --dir <worktree> [--json] | record --dir <worktree> | conversation --dir <worktree>');
    }
  } catch (e) {
    if (!(e instanceof MirrorDispatchError) && !(e instanceof MirrorAdapterError)) throw e;
    err.write(`mirror dispatch: ${e.message}\n`);
    return 1;
  }
}

if (isMain(import.meta.url)) {
  // Output can disappear before the cancelled turn finishes and its record is settled.
  const outputError = error => { if (!['EIO', 'EPIPE'].includes(error.code)) throw error; };
  for (const output of [process.stdout, process.stderr]) output.on('error', outputError);
  process.exitCode = await main();
}
