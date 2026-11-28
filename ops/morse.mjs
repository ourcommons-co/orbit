#!/usr/bin/env node
// morse.mjs: `orbit morse`, Morse, the project coordinator (docs/MORSE.md).
//
// A session's commands (an enrolled session: ORBIT_MORSE_TOKEN, or the plugin's kept credential):
//   orbit morse ask "<question>" [--option <label>]... [--header <h>] [--blocked "<what waits>"] [--class <c>] [--wait <s>] [--json]
//       ask Morse and wait for the answer, which is the output. Exit 0 answered, 3 still waiting (its id is printed:
//       carry on, then `orbit morse await <id>`), 4 closed without an answer, 2 refused.
//   orbit morse propose-mint --title <t> --summary <s> [--why <w>] [--type EN|BF|NF|...] [--task <origin id>] [--json]
//       offer the operator a task to mint (docs/MORSE.md, "Mint proposals"): a scope question only the operator
//       decides, Mint it, Edit first or Discard; prints its id. Nothing is minted here.
//   orbit morse await <question-id> [--wait <s>] [--json]
//   orbit morse send <session> "<text>" [--kind notice|status|report|help] [--json]   a message to another enrolled session
//   orbit morse inbox [--json]                       unread messages for this session, recorded as read
//   orbit morse cancel <question-id>                 withdraw a question this session asked
//
// The operator's commands (refused inside an enrolled session or a dispatched run):
//   orbit morse enroll --provider <p> --native <id> [--mode <m>] [--task <id>] [--run <id>] [--parent <session>] [--version <v>]
//       enroll a session nothing else enrolls and print its shell exports (a headless dispatch enrolls its run through
//       lib/morse/launch.mjs, and the plugin's SessionStart hook a Claude session, without this command)
//   orbit morse console                              the Morse console: NEEDS YOU, NOW and RECENT redrawn every half second,
//       and three lanes (talk, answer, guidance) of which only answer and guidance write, each after its review
//   orbit morse status [--json] [--details]          the host, the grant, waiting questions, queued messages (their text
//       only with --details), transfers, failures, and each store with its size and cap
//   orbit morse log --messages [--session <address>] [--task <id>] [--since <ISO-time>] [--json]
//       every message, question and answer on record, oldest first, from the message log and the journal; read only
//   orbit morse chat [<discussion>|new "<message>"] | chat <discussion> "<message>" | chat cancel <queued-message-id>
//       talk to Morse; a message sent while Morse is busy, or a question goes first, is queued and acknowledged with its place
//   orbit morse queue [--json]                       the questions waiting, most urgent first, with Morse's recommendation
//   orbit morse answer <question-id> <answer>...     answer, one answer per item in order; supersedes Morse's unapplied answer
//   orbit morse close <question-id> [--reason <r>]
//   orbit morse settle <action-id> applied|failed [--reason <r>]
//   orbit morse grant project-lead [--objective <t>] [--exclude <id>]... [--only <id>]... [--transfer] [--until <time>] [--workers <n>]
//   orbit morse grant show [--json] | grant revoke [--reason <r>]
//   orbit morse run [--once] [--interval <s>] [--stage observe|answer|coordinate|transfer] [--provider <p>] [--json]
//       the host; each tick settles unsettled actions, and at coordinate launches one eligible task (as `schedule` would)
//   orbit morse start [--stage <stage>] [--provider claude|codex]   save local settings and start or attach to a host
//   orbit morse sessions --prune [--json]             retire enrollments whose worktree or process is gone
//   orbit morse stop [--reason <r>]                  stop the host; waiting questions return to the operator
//   orbit morse capabilities [--harness <h>] [--mode <m>] [--version <v>] [--json]
//       each capability's standing for the installed client's version (or --version's), naming the probe an unprobed one needs
//   orbit morse probe claude answer|wake|pause [--mode interactive|headless] [--wait <s>] [--json]
//   orbit morse probe codex capture|answer|pause|notice|wake [--wait <s>] [--json]
//       run a scratch session (Codex: a scratch app-server), compare what it did with what the probe sent, and record
//       the qualification only on a match (exit 1 on a mismatch, recording nothing); a live probe spends a paid session
//       (lib/morse/probe.mjs)
//   orbit morse probe transfer [--wait <s>] [--json]
//       the transfer rehearsal: Claude to Claude, Claude to Codex, Codex to Claude, an abort mid-release and a release
//       refused for a live writer, on a scratch worktree with throwaway sessions; a pass or fail line per leg, exit 1 on
//       the first failure (its ticket aborted, the lock put back); the scratch worktree is removed either way
//   orbit morse qualify <harness> <mode> <capability> --version <v> --evidence "<what the probe observed>"
//   orbit morse schedule [--check] [--provider <p>] [--json]   launch eligible tasks under the grant (coordinate stage)
//   orbit morse transfer request|release|ack|abort|status ...  cooperative worktree transfers (transfer stage)
//
// Exit 0 done, 1 failed, 2 refused.
import { parseArgs } from 'node:util';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isMain } from '../lib/is-main.mjs';
import { activeSession, ask, authenticate, BrokerRefusal, close, decide, enroll, markMessagesDelivered, needsSettlement, proposeMint, recordReceipt, send, settleAction, unreadFor } from '../lib/morse/broker.mjs';
import { CAPABILITIES, defaultProbeMode, modesOf, readQualifications, recordQualification, report, supported } from '../lib/morse/capabilities.mjs';
import { clientVersion } from '../lib/morse/client-version.mjs';
import { CLASSES, LAUNCH_MODES, PROVIDERS, token } from '../lib/morse/contracts.mjs';
import { grantProblem, projectLeadGrant } from '../lib/morse/grant.mjs';
import { DEFAULT_INTERVAL, hostLive, STAGES, startHost, stopHost, tick } from '../lib/morse/host.mjs';
import { isVersionError, load, transact } from '../lib/morse/store.mjs';
import { HOST_EXIT, hostProcessAlive, processBirth, stateWithHostExit } from '../lib/morse/process.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { operatorSession } from '../plugin/lib/worktree-owner.mjs';
import { coalesce, queue } from '../lib/morse/triage.mjs';
import { answerText, envCredential, keptCredential, morseConfig, projectOf, waitForDecision } from '../lib/morse/session.mjs';
import { operatorView, activityText, overviewText, questionLabel } from '../lib/morse/attention.mjs';
import { exportEvidence } from '../lib/morse/evidence.mjs';
import { authorizedHost, startBackground, stopBackground } from '../lib/morse/service.mjs';
import { setupMorse } from '../lib/morse/settings.mjs';
import { addNote, withdrawNote } from '../lib/morse/guidance.mjs';
import { cancelQueued, createDiscussion, discuss, drainConversation, queueView } from '../lib/morse/discussion.mjs';
import { clean, exchangeLine, exchanges, readMessageLog, storeSizes } from '../lib/morse/messages.mjs';
import { HARNESS_IDS } from '../chain/harnesses.mjs';

let out = (s) => process.stdout.write(s);   // main's writer: a test passes its own
const say = (s) => out(`${s}\n`);
const refuse = (why) => { process.stderr.write(`orbit morse: ${why}\n`); return 2; };
const json = (v) => say(JSON.stringify(v));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** The signals that end the host; SIGHUP is a closed terminal tab. */
const HOST_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/**
 * Why this process may not act as the operator, or null. The operator's commands need a terminal on stdin, which an agent's
 * shell tool does not give it, and are refused in an enrolled session's or a dispatched run's shell. With the rule-bypass
 * guard's refusal in Claude sessions this keeps agents' own commands honest; it is attribution, not authentication: a
 * process of the same user can always forge a terminal.
 */
export function notOperator(env = process.env, tty = Boolean(process.stdin.isTTY)) {
  if (env.ORBIT_MORSE_TOKEN) return 'this shell belongs to an enrolled session: only the operator answers, grants or stops Morse';
  if (env.ORBIT_DISPATCH_RUN) return 'this shell belongs to a dispatched run: only the operator answers, grants or stops Morse';
  if (!tty) return 'an operator command runs in a terminal (or from Ops, FOR YOU): this one has no terminal on stdin, as an agent\'s shell has none';
  try {
    const cred = credential(env);
    if (cred) {
      authenticate(load(cred.dir).state, cred.token);
      return 'this shell belongs to an enrolled session: only the operator answers, grants or stops Morse';
    }
  } catch { /* Unreadable identity or an ended enrollment leaves the existing operator answer. */ }
  return null;
}

/** Keep an active launcher's identity; recover a resumed Claude session's current credential from its kept file. */
function credential(env) {
  const launched = envCredential(env);
  const home = env.HOME ?? homedir();
  if (launched) {
    const { state } = load(launched.dir);
    const active = (cred) => state.sessions[String(cred.token).split('.')[0]]?.status === 'active';
    if (active(launched)) return launched;
    const prefix = 'morse:claude:';
    if (launched.address?.startsWith(prefix)) {
      const kept = keptCredential(launched.address.slice(prefix.length), home);
      if (kept?.address === launched.address && kept.dir === launched.dir && active(kept)) return kept;
    }
    return launched; // Preserve the broker's refusal when no current credential matches this session and store.
  }
  for (const native of [operatorSession(env)?.session, env.CLAUDE_SESSION_ID, env.CODEX_THREAD_ID].filter(Boolean)) {
    const kept = keptCredential(native, home);
    if (kept) return kept;
  }
  return null;
}

const age = (iso, now = Date.now()) => { const m = Math.round((now - Date.parse(iso)) / 60_000); return m < 60 ? `${m}m` : `${Math.round(m / 60)}h`; };

/** One waiting question as a row: what the operator needs to act on it. */
export function questionRow(q, now = Date.now()) {
  const last = q.proposals.at(-1) ?? null;
  return { id: q.question.id, session: q.question.session, task: q.question.task, class: q.question.class, authority: q.question.authority, state: q.state, delivery: q.delivery,
    age: age(q.question.opened, now), opened: q.question.opened, channel: q.question.channel, blocked: q.question.blocked, items: q.question.items,
    recommendation: last ? { action: last.action, answers: last.answers, rationale: last.rationale, evidence: last.evidence, source: last.source } : null,
    escalation: q.escalation?.reason ?? null, decision: q.decision ? { by: q.decision.by, answers: q.decision.answers } : null, priority: q.priority ?? null };
}

function statusOf(state, now = Date.now(), { details = false, dir = null } = {}) {
  const waiting = queue(state, { now }).map((q) => questionRow(q, now));
  const sessions = Object.values(state.sessions).filter((s) => s.status === 'active').map((s) => ({ id: s.ref.id, provider: s.ref.provider, mode: s.ref.mode, task: s.ref.task, capabilities: s.ref.capabilities }));
  const failures = Object.values(state.actions).filter((a) => a.state === 'intended' || needsSettlement(a));
  const transfers = Object.values(state.transfers).filter((t) => !['acknowledged', 'aborted'].includes(t.state));
  const folded = coalesce(Object.values(state.messages).map((m) => m.message).filter((m) => m.purpose === 'morse'));
  const processAlive = hostProcessAlive(state.host);
  return { host: { ...state.host, processAlive, live: hostLive(state, { now, isAlive: () => processAlive }) }, grant: state.grant ? { id: state.grant.id, revision: state.grant.revision, objective: state.grant.objective, problem: grantProblem(state, { now }) } : null, waiting, sessions, failures, transfers, status: folded, conversation: queueView(state, { now, details }),
    stores: dir ? storeSizes(dir).map(({ store, path, bytes, size, files, cap, limit, over }) => ({ store, path, bytes, size, ...(files === undefined ? {} : { files }), cap, limit, over })) : [] };
}

const providerSources = { saved: 'saved by orbit morse start', config: 'morse.provider', default: 'the default', flag: 'orbit morse run --provider', unknown: 'host did not record a provider' };
const launchesLine = ({ value, source }) => `Launches: ${value ?? 'unknown'} (${providerSources[source]})`;

function printStatus(s) {
  const h = s.host;
  const firstBeat = !h.beat || h.beat === h.started;
  const progress = firstBeat ? `it recorded no heartbeat since it started at ${h.started}` : `its last heartbeat was at ${h.beat}`;
  if (h.live) say(`Morse: running (generation ${h.generation}, pid ${h.pid})${firstBeat ? `: ${progress}` : ''}`);
  else if (h.state === 'running') {
    const processStatus = h.processAlive === false ? 'its process is gone' : h.processAlive === null ? 'its process could not be inspected' : 'its process is alive';
    const restart = h.processAlive === false ? '; `orbit morse run` starts a new one' : '';
    say(`Morse: ${h.processAlive === null ? 'unknown' : 'not responding'} (generation ${h.generation}, pid ${h.pid}): ${processStatus}; ${progress}${restart}`);
  }
  else say(`Morse: ${h.state}${h.reason ? ` (${h.reason})` : ''}`);
  if (s.provider) say(launchesLine(s.provider));
  say(`Grant: ${s.grant ? `${s.grant.objective} (revision ${s.grant.revision})${s.grant.problem ? `: ${s.grant.problem}` : ''}` : 'none'}`);
  say(`Sessions: ${s.sessions.length} enrolled`);
  say(`Waiting: ${s.waiting.length}`);
  for (const q of s.waiting) {
    say(`  ${q.id}  ${q.class}${q.authority === 'operator' ? ' (operator)' : ''}  ${q.state}  ${q.age}  ${q.task ?? '-'}  ${q.session}`);
    for (const i of q.items) say(`    ? ${i.question}${i.options?.length ? `  [${i.options.map((o) => o.label).join(' | ')}]` : ''}`);
    if (q.recommendation) say(`    Morse recommends: ${q.recommendation.action === 'answer' ? Object.values(q.recommendation.answers).join(' / ') : 'the operator decides'} (${q.recommendation.rationale})`);
    if (q.escalation) say(`    for the operator: ${q.escalation}`);
    if (q.decision) say(`    decided by ${q.decision.by}; delivery ${q.delivery}`);
  }
  if (s.stores.length) {
    say('Stores:');
    for (const st of s.stores) say(`  ${st.over ? '✗' : '·'} ${st.store}  ${st.size}${st.files === undefined ? '' : ` in ${st.files} file${st.files === 1 ? '' : 's'}`}${st.over ? '  OVER ITS CAP' : ''}  (${st.limit})`);
  }
  if (s.conversation.length) { say(`Messages queued: ${s.conversation.length}`); for (const c of s.conversation) say(`  ${c.position}. ${c.id}  ${c.discussion}  ${age(new Date(Date.now() - c.age_s * 1000).toISOString())}`); }
  if (s.transfers.length) { say(`Transfers pending: ${s.transfers.length}`); for (const t of s.transfers) say(`  ${t.id}  ${t.state}  ${t.worktree}  ${t.predecessor} → ${t.successor}${t.reason ? `  (${t.reason})` : ''}`); }
  if (s.failures.length) { say(`Actions needing attention: ${s.failures.length}`); for (const a of s.failures) say(`  ${a.id}  ${a.kind}  ${a.state}  ${a.target}${a.escalation ? `  (${a.escalation.reason})` : ''}`); }
}

async function askCommand(dir, cred, o, pos, cfg) {
  const question = pos[1];
  if (!question?.trim() || pos.length !== 2) return refuse('usage: orbit morse ask "<question>" [--option <label>]... [--blocked "<what waits>"] [--wait <s>]');
  if (o.class && !CLASSES.includes(o.class)) return refuse(`--class is one of ${CLASSES.join(', ')}`);
  const item = { question, ...(o.header ? { header: o.header } : {}), ...(o.option?.length ? { options: o.option.map((label) => ({ label })) } : {}) };
  const r = ask(dir, { credential: cred.token, items: [item], blocked: o.blocked ?? null, declared: o.class ?? null, channel: 'cli' });
  // The id first, on stderr: a wait the shell tool cuts short still leaves the worker its question to await, not to re-ask.
  process.stderr.write(`orbit morse: asked ${r.id}${r.duplicate ? ' (already open)' : ''}; if this wait is cut short, run \`orbit morse await ${r.id}\`\n`);
  return awaitCommand(dir, r.id, o, cfg, r);
}

async function awaitCommand(dir, qid, o, cfg, opened = null) {
  const seconds = o.wait !== undefined ? Number(o.wait) : cfg.askWaitSeconds;
  if (!Number.isFinite(seconds) || seconds < 0) return refuse('--wait takes seconds');
  const r = await waitForDecision(dir, qid, { seconds });
  if (r.outcome === 'decided') {
    if (r.entry.delivery !== 'applied') recordReceipt(dir, qid, r.entry.decision.revision, 'applied', 'cli', { evidence: 'printed to the asking command' });
    if (o.json) json({ id: qid, answered: true, by: r.entry.decision.by, answers: r.entry.decision.answers, revision: r.entry.decision.revision });
    else say(answerText(r.entry));
    return 0;
  }
  if (r.outcome === 'closed') { if (o.json) json({ id: qid, answered: false, state: r.entry.state }); else say(`${qid} was ${r.entry.state}${r.entry.close_reason ? `: ${r.entry.close_reason}` : ''}; no answer is coming. Decide within your own rules, or route the task.`); return 4; }
  if (r.outcome === 'unreadable') return refuse(`Morse's state is unreadable: ${r.error}`);
  const where = r.entry?.question.authority === 'operator' || r.entry?.state === 'escalated' ? 'with the operator' : 'with Morse';
  if (o.json) json({ id: qid, answered: false, state: r.entry?.state ?? 'open', class: opened?.class ?? r.entry?.question.class });
  else say(`${qid} is waiting ${where}. Carry on with work that does not depend on it, then run \`orbit morse await ${qid}\`.`);
  return 3;
}

/** The task rows Morse reads, from what its schedule read this tick (scheduleInputs), or nothing when that read failed. */
function backlogView(inputs) {
  if (inputs instanceof Error) return { rows: [], taskOf: () => null, impact: () => 0 };
  const byId = new Map(inputs.all.map((r) => [r.id, r]));
  return { rows: inputs.rows, taskOf: (id) => byId.get(id) ?? null, impact: inputs.score };
}

const versionExitReason = e => `${clean(e.message)}. Orbit was updated; restart Morse with orbit morse start`;

async function runCommand(at, o, env, cfg) {
  if (!cfg.enabled) return refuse('Morse is not enabled. Use Start Morse for this project to review local setup, or check the repository policy.');
  if (o.provider !== undefined && !PROVIDERS.includes(o.provider)) return refuse(`--provider is one of ${PROVIDERS.join(', ')}`);
  const provider = { value: o.provider ?? cfg.provider, source: o.provider === undefined ? cfg.providerSource : 'flag' };
  if (o.stage && !STAGES.includes(o.stage)) return refuse(`--stage is one of ${STAGES.join(', ')}`);
  if (o.stage && o.stage !== cfg.stage) setupMorse(at.main, { dir: at.dir, stage: o.stage });
  const stage = o.stage ?? cfg.stage;
  if (!STAGES.includes(stage)) return refuse(`--stage is one of ${STAGES.join(', ')}`);
  const interval = Number(o.interval ?? DEFAULT_INTERVAL);
  if (!Number.isFinite(interval) || interval < 0.1 || interval > 3600) return refuse('interval must be between 0.1 and 3600 seconds');
  // From the start on every way out records the stop: an operator's Ctrl-C or kill, a closed terminal's SIGHUP, an error,
  // --once. The handlers go in before the generation does, so a signal the moment it reads running is never the default
  // exit. A generation superseded meanwhile is left to its successor (stopHost refuses another generation).
  let stopping = null, failed = null, generation = null;
  const identity = processBirth(process.pid);
  const stop = (signal) => { stopping = signal; };
  const recordStop = (error, reason, handBack = true) => {
    if (generation === null) return;
    if (!isVersionError(error)) {
      try { stopHost(at.dir, { generation, reason: reason.slice(0, 500), handBack }); return; }
      catch (e) {
        if (!isVersionError(e)) throw e;
        error = e; // The journal advanced between the last tick and shutdown.
      }
    }
    const note = { generation, pid: process.pid, identity, at: new Date().toISOString(), code: error.code, reason: versionExitReason(error) };
    writeAtomic(join(at.dir, HOST_EXIT), JSON.stringify(note) + '\n');
    throw error;
  };
  // An error no await catches (a write to a closed terminal fails asynchronously) ends the process past any finally.
  const crashed = (e) => {
    try { recordStop(e, `the host failed: ${e?.message ?? e}`); } catch (stopError) { if (isVersionError(stopError)) e = stopError; }
    process.stderr.write(`orbit morse: ${isVersionError(e) ? versionExitReason(e) : e?.stack ?? e}\n`);
    process.exit(1);
  };
  for (const s of HOST_SIGNALS) process.once(s, stop);
  process.once('uncaughtException', crashed);
  try {
    ({ generation } = startHost(at.dir, { stage, provider, interval, identity,
      authorize: o['owned-host'] ? () => authorizedHost(at.dir, env.ORBIT_MORSE_HOST_KEY) : null }));
    if (!o.json) say(`Morse is ready · ${at.main} · generation ${generation} · ${stage === 'observe' ? 'Suggestions only' : stage} · grant revision ${load(at.dir).state.grant?.revision ?? 'none'}. New sessions will connect automatically.`);
    const { reason } = await import('../lib/morse/reasoning.mjs');
    const { launchNext, scheduleInputs, hostBacklogCache } = await import('../lib/morse/schedule.mjs');
    const dispatchRoot = env.ORBIT_STATE_DIR ? join(env.ORBIT_STATE_DIR, 'dispatch') : join(at.main, '.orbit', 'dispatch');
    // Reuse only custom CLI rows across ticks; grants, readiness and admission remain fresh.
    const cache = hostBacklogCache();
    let inputs = null;
    // The coordinate stage's one launch per tick, in `orbit morse schedule --check`'s order (tick checks the stage).
    const launch = async () => { if (inputs instanceof Error) throw inputs; return launchNext(at.dir, { main: at.main, inputs, provider: provider.value, env }); };
    let seen = load(at.dir).state.seq, lastNotice = '';
    for (;;) {
      inputs = await scheduleInputs(at, env, { cache }).catch((e) => e);
      const view = backlogView(inputs);
      const r = await tick(at.dir, { generation, project: at.main, stage, dispatchRoot, taskOf: view.taskOf, impact: view.impact, reasonFn: (args) => reason({ ...args, model: cfg.model, env }), launch,
        converse: (c) => drainConversation(at.dir, { ...c, model: cfg.model, env, reserve: cfg.conversationReserve, live: true }),
        cap: inputs instanceof Error ? null : inputs?.cap ?? null, wakeEnv: env });
      if (o.json) json({ generation, stage, ...r });
      else {
        const state = load(at.dir).state;
        for (const e of state.activity.filter(e => Number(e.id) > seen)) say(activityText(e));
        seen = state.seq;
        const notice = r.handled.filter(h => ['waiting', 'failed-turn', 'error', 'launch-error', 'unreconciled', 'woken', 'not-woken', 'wake-held', 'wake-failed', 'wake-refused', 'wake-error', 'conversation-waiting', 'conversation-failed', 'conversation-error'].includes(h.outcome)).map(h => h.reason).join('; ');
        if (notice && notice !== lastNotice) say(notice);
        lastNotice = notice;
      }
      try { exportEvidence(at.dir); } catch (e) { if (!o.json) say(`Evidence export pending: ${e.message}`); }
      if (r.handled.some((h) => h.outcome === 'superseded')) return 1;
      if (o.once || stopping) break;
      for (let waited = 0; waited < interval * 1000 && !stopping; waited += 500) await pause(Math.min(500, interval * 1000 - waited));
      if (stopping) break;
    }
    return 0;
  } catch (e) {
    failed = e;
    throw e;
  } finally {
    for (const s of HOST_SIGNALS) process.off(s, stop);
    process.off('uncaughtException', crashed);
    const why = failed ? `the host failed: ${failed.message}` : stopping ? `the host was interrupted (${stopping})` : o.once ? 'one tick (--once)' : 'the host was interrupted';
    // One tick leaves the waiting questions for the next run; an interruption or a failure hands them to the operator.
    recordStop(failed, why, !(o.once && !failed && !stopping));
  }
}

export async function main(argv, env = process.env, { cwd = process.cwd(), tty = Boolean(process.stdin.isTTY), write = null } = {}) {
  out = write ?? ((s) => process.stdout.write(s));
  let o, pos;
  try {
    ({ values: o, positionals: pos } = parseArgs({ args: argv, allowPositionals: true, options: {
      prune: { type: 'boolean' }, details: { type: 'boolean' }, json: { type: 'boolean' }, all: { type: 'boolean' }, messages: { type: 'boolean' }, session: { type: 'string' }, since: { type: 'string' }, file: { type: 'string' }, manifest: { type: 'string' }, 'api-isolation': { type: 'boolean' }, replace: { type: 'string', multiple: true }, 'owned-host': { type: 'boolean' }, option: { type: 'string', multiple: true }, header: { type: 'string' }, blocked: { type: 'string' }, class: { type: 'string' }, wait: { type: 'string' },
      kind: { type: 'string' }, title: { type: 'string' }, summary: { type: 'string' }, why: { type: 'string' }, type: { type: 'string' }, provider: { type: 'string' }, native: { type: 'string' }, mode: { type: 'string' }, task: { type: 'string' }, run: { type: 'string' }, parent: { type: 'string' },
      version: { type: 'string' }, reason: { type: 'string' }, objective: { type: 'string' }, exclude: { type: 'string', multiple: true }, only: { type: 'string', multiple: true }, transfer: { type: 'boolean' }, until: { type: 'string' },
      workers: { type: 'string' }, once: { type: 'boolean' }, interval: { type: 'string' }, stage: { type: 'string' }, harness: { type: 'string' }, evidence: { type: 'string' },
      check: { type: 'boolean' }, worktree: { type: 'string' }, successor: { type: 'string' }, ticket: { type: 'string' },
    } }));
  } catch (e) { return refuse(e.message); }
  const verb = pos[0] ?? 'panel';
  if (o.only && (verb !== 'grant' || pos[1] !== 'project-lead')) return refuse('--only belongs to grant project-lead');
  const at = projectOf(cwd, env);
  if (!at) return refuse('not inside a git repository');
  const operatorVerbs = ['status', 'queue', 'answer', 'respond', 'close', 'settle', 'grant', 'run', 'stop', 'qualify', 'probe', 'schedule', 'enroll', 'sessions', 'panel', 'console', 'start', 'chat', 'note', 'review'];
  try {
    if (operatorVerbs.includes(verb) && !['status', 'queue'].includes(verb)) {
      let owned = false;
      if (verb === 'run' && o['owned-host'] && !env.ORBIT_MORSE_TOKEN && !env.ORBIT_DISPATCH_RUN) {
        for (let i = 0; i < 10 && !owned; i++) { owned = authorizedHost(at.dir, env.ORBIT_MORSE_HOST_KEY); if (!owned) await pause(100); }
      }
      if (!owned) { const why = notOperator(env, tty); if (why) return refuse(why); }
    }
    const cfg = morseConfig(at.main, env, { reportVersionError: verb === 'run' });
    switch (verb) {
      case 'panel': { const { panel } = await import('./morse_panel.mjs'); await panel(at, { model: cfg.model, env, reserve: cfg.conversationReserve }); return 0; }
      case 'console': {
        // The console drains the conversation queue while it is open and no host runs, as the panel does.
        const [{ runConsole }, { drainWhileOpen }] = await Promise.all([import('./morse_console.mjs'), import('./morse_panel.mjs')]);
        const stopDraining = drainWhileOpen(at, { model: cfg.model, env, reserve: cfg.conversationReserve });
        try { await runConsole(at, { model: cfg.model, env, reserve: cfg.conversationReserve }); } finally { stopDraining(); }
        return 0;
      }
      case 'start': {
        setupMorse(at.main, { dir: at.dir, stage: o.stage ?? load(at.dir).state.settings?.stage ?? 'observe', provider: o.provider });
        const r = await startBackground(at.main, at.dir, { env });
        if (o.json) json(r);
        else say(r.attached ? `Existing host: ${r.health ?? 'Starting'}. ${r.reason ?? ''}` : 'Morse is ready. Closing this terminal leaves it running.');
        return 0;
      }
      case 'chat': {
        if (pos[1] === 'cancel') {
          if (!pos[2] || pos.length !== 3) return refuse('usage: orbit morse chat cancel <queued-message-id>');
          const r = cancelQueued(at.dir, pos[2], { reason: o.reason ?? 'cancelled by the operator' });
          if (o.json) json({ cancelled: r.id, discussion: r.discussion }); else say(`${r.id} cancelled; nothing was sent to Morse`);
        } else if (pos[1] && pos[2]) {
          const id = pos[1] === 'new' ? createDiscussion(at.dir, pos[2].slice(0, 120)) : pos[1];
          const r = await discuss(at.dir, id, pos[2], { model: cfg.model, env, reserve: cfg.conversationReserve, live: hostLive(load(at.dir).state) });
          if (o.json) json({ id, ...r });
          else if (r.queued) say(`Queued ${r.id}, number ${r.position} in the queue: ${r.reason}${r.resumes ? ` (a turn frees at ${r.resumes})` : ''}. Morse replies in discussion ${id} once it is free; \`orbit morse chat cancel ${r.id}\` withdraws it. A queued message is still advice.`);
          else say(r.reply);
        }
        else { const { chat, drainWhileOpen } = await import('./morse_panel.mjs'); const stop = drainWhileOpen(at, { model: cfg.model, env, reserve: cfg.conversationReserve }); try { await chat(at, { id: pos[1], model: cfg.model, env, reserve: cfg.conversationReserve }); } finally { stop(); } }
        return 0;
      }
      case 'note': {
        if (pos[1] === 'withdraw') { withdrawNote(at.dir, pos[2], o.reason); say('Guidance withdrawn.'); }
        else {
          // Every note says when it ends: no default leaves one open-ended.
          if (!pos[1] || !o.until) return refuse('usage: orbit morse note "<guidance>" --until <ISO-time>|task|never [--task <id>] [--replace <note-id>]... (choose when it ends: a time, with its task, or only when withdrawn)');
          const note = addNote(at.dir, { text: pos[1], task: o.task ?? null, until: o.until, replaces: o.replace ?? [] });
          if (o.json) json(note); else say(`Guidance saved: ${note.id} (${note.expiry === 'never' ? 'until withdrawn' : note.expiry === 'task' ? `for ${note.task}` : `until ${note.until}`})`);
        }
        return 0;
      }
      case 'review': { const { reviewDocument } = await import('../lib/morse/review.mjs'); const r = await reviewDocument(at.main, at.dir, { file: o.file, mode: o.mode, manifest: o.manifest, apiIsolation: o['api-isolation'], model: cfg.model, env }); if (o.json) json(r); else say(`${r.status}: ${r.path}${r.error ? ` · ${r.error}` : ''}`); return r.status === 'complete' ? 0 : 1; }
      case 'notes': { const rows = Object.values(load(at.dir).state.guidance).filter(n => o.all || (!n.withdrawn && (!n.until || Date.parse(n.until) > Date.now()))); if (o.json) json(rows); else for (const n of rows) say(`${n.id} · ${n.task ?? 'project'} · ${n.text}${n.withdrawn ? ' (withdrawn)' : ''}`); return 0; }
      case 'sessions': {
        if (!o.prune || pos.length !== 1) return refuse('usage: orbit morse sessions --prune [--json]');
        const { pruneSessions } = await import('./morse_sessions.mjs');
        const { retired, uncertain } = pruneSessions(at, env);
        if (o.json) json({ retired, uncertain });
        else {
          for (const row of retired) say(`Retired ${row.id}: ${row.reason}`);
          for (const row of uncertain) say(`Kept ${row.id}: ${row.reason}`);
          if (!retired.length) say('No sessions retired.');
        }
        return 0;
      }
      case 'overview': { say(overviewText(operatorView(at.dir, { state: load(at.dir).state }))); return 0; }
      case 'log': {
        if (!o.messages || pos.length !== 1) return refuse('usage: orbit morse log --messages [--session <address>] [--task <id>] [--since <ISO-time>] [--json]');
        if (o.since && !Number.isFinite(Date.parse(o.since))) return refuse('--since takes an ISO time');
        const rows = exchanges(load(at.dir).state, { log: readMessageLog(at.dir), session: o.session ?? null, task: o.task ?? null, since: o.since ?? null });
        if (o.json) json({ exchanges: rows });
        else if (!rows.length) say('No messages or questions on record.');
        else for (const r of rows) say(exchangeLine(r));
        return 0;
      }
      case 'ask': case 'await': case 'send': case 'inbox': case 'cancel': case 'propose-mint': {
        const cred = credential(env);
        if (!cred) return refuse('this session is not enrolled with Morse (a headless dispatch or the Claude plugin enrolls a session in a project with Morse on; the operator enrolls anything else with orbit morse enroll)');
        if (verb === 'ask') return await askCommand(cred.dir, cred, o, pos, cfg);
        if (verb === 'propose-mint') {
          // A draft for the operator: a scope question only the operator decides; nothing is minted here.
          if (!o.title || !o.summary || pos.length !== 1) return refuse('usage: orbit morse propose-mint --title <title> --summary <summary> [--why <why>] [--type EN|BF|NF|...] [--task <origin id>]');
          const r = proposeMint(cred.dir, { credential: cred.token, title: o.title, summary: o.summary, why: o.why ?? null, type: o.type ?? null, task: o.task ?? null });
          if (o.json) json({ id: r.id, duplicate: r.duplicate });
          else say(`${r.id}${r.duplicate ? ' (already proposed)' : ''}: proposed to the operator, who decides it (Mint it, Edit first or Discard); the outcome reaches you as a Morse message`);
          return 0;
        }
        if (verb === 'await') return pos[1] ? await awaitCommand(cred.dir, pos[1], o, cfg) : refuse('usage: orbit morse await <question-id>');
        if (verb === 'cancel') { if (!pos[1]) return refuse('usage: orbit morse cancel <question-id>'); close(cred.dir, pos[1], { by: 'session', credential: cred.token, reason: o.reason ?? 'withdrawn by its asker' }); say(`${pos[1]} cancelled`); return 0; }
        if (verb === 'send') {
          if (pos.length !== 3) return refuse('usage: orbit morse send <session> "<text>" [--kind notice]');
          const r = send(cred.dir, { credential: cred.token, to: pos[1], kind: o.kind ?? 'notice', body: pos[2] });
          if (o.json) json(r); else say(`sent ${r.id}`);
          return 0;
        }
        const { state } = load(cred.dir);
        const me = authenticate(state, cred.token);
        const unread = unreadFor(state, me.id);
        if (unread.length) markMessagesDelivered(cred.dir, unread.map((m) => m.id), 'prose');
        if (o.json) json({ messages: unread });
        else if (!unread.length) say('No unread Morse messages.');
        else { const { messagesText } = await import('../lib/morse/claude.mjs'); say(messagesText(unread)); }
        return 0;
      }
      case 'enroll': {
        if (!PROVIDERS.includes(o.provider) || !o.native) return refuse(`usage: orbit morse enroll --provider ${PROVIDERS.join('|')} --native <id> [--mode ${LAUNCH_MODES.join('|')}]`);
        const mode = o.mode ?? 'headless';
        const { ref, token } = enroll(at.dir, { project: at.main, provider: o.provider, native: o.native, mode, task: o.task ?? null, run: o.run ?? null, parent: o.parent ?? null, worktree: cwd, version: o.version ?? null,
          capabilities: supported(o.provider, mode, { version: o.version ?? null, probes: readQualifications(env.HOME ?? homedir()) }) });
        if (o.json) json({ session: ref.id, dir: at.dir, token });
        else say(`export ORBIT_MORSE_DIR='${at.dir}' ORBIT_MORSE_TOKEN='${token}' ORBIT_MORSE_SESSION='${ref.id}'`);
        return 0;
      }
      case 'status': case 'queue': {
        const state = stateWithHostExit(at.dir, load(at.dir).state);
        const s = statusOf(state, Date.now(), { details: Boolean(o.details), dir: at.dir });
        if (verb === 'status') {
          s.provider = s.host.state === 'running' && s.host.processAlive !== false
            ? s.host.provider ?? { value: null, source: 'unknown' }
            : { value: cfg.provider, source: cfg.providerSource };
        }
        if (o.json) json(verb === 'queue' ? { waiting: s.waiting } : s);
        else if (o.details) printStatus(s);
        else {
          const v = operatorView(at.dir, { state });
          if (s.host.state === 'running' && s.host.processAlive === null) {
            say(`Morse: unknown (generation ${s.host.generation}, pid ${s.host.pid}): its process could not be inspected`);
          } else say(`Morse: ${v.health.label}${v.health.reason ? ` · ${v.health.reason}` : ''}`);
          if (s.provider) say(launchesLine(s.provider));
          say(`${s.sessions.length} enrolled session${s.sessions.length === 1 ? '' : 's'} · ${s.waiting.length} questions waiting`);
          for (const q of queue(state)) { say(`${questionLabel(q, null, state)} · ${q.question.task ?? 'project'} · ${q.question.session}`); for (const item of q.question.items) say(`  ${item.question}`); }
          say('Open orbit morse to answer, read activity or talk to Morse. Use --details for protocol fields.');
        }
        return 0;
      }
      case 'answer': {
        const [, qid, ...answers] = pos;
        if (!qid || !answers.length) return refuse('usage: orbit morse answer <question-id> <answer>... (one per item, in order)');
        const q = load(at.dir).state.questions[qid];
        if (!q) return refuse(`no question ${qid}`);
        if (answers.length !== q.question.items.length) return refuse(`${qid} has ${q.question.items.length} item(s): give one answer for each, in order`);
        const r = decide(at.dir, { qid, by: 'operator', answers: Object.fromEntries(q.question.items.map((i, n) => [i.question, answers[n]])) });
        say(`${qid}: answered${r.superseded ? ', superseding Morse\'s unapplied answer' : ''}${r.corrected ? ', as a correction of the answer already applied' : ''} (revision ${r.revision})`);
        return 0;
      }
      case 'respond': {
        if (pos[1]?.startsWith('tr-')) { const { transferCommand } = await import('../lib/morse/transfer.mjs'); return await transferCommand(at, o, ['status', pos[1]], env, null); }
        const { respond } = await import('./morse_panel.mjs'); await respond(at, pos[1]); return 0;
      }
      case 'close': { if (!pos[1]) return refuse('usage: orbit morse close <question-id>'); close(at.dir, pos[1], { by: 'operator', reason: o.reason ?? 'closed by the operator' }); say(`${pos[1]} closed`); return 0; }
      case 'settle': {
        if (pos.length !== 3) return refuse('usage: orbit morse settle <action-id> applied|failed [--reason "<why>"]');
        const [, id, outcome] = pos;
        settleAction(at.dir, id, outcome, { reason: o.reason });
        say(`${id} settled as ${outcome}`);
        return 0;
      }
      case 'grant': {
        const sub = pos[1];
        if (sub === 'show') { const g = load(at.dir).state.grant; if (o.json) json({ grant: g }); else say(g ? JSON.stringify(g, null, 2) : 'No grant.'); return 0; }
        if (sub === 'revoke') {
          return transact(at.dir, (state, emit) => {
            if (!state.grant || state.grant.revoked) return refuse('no grant in force');
            emit('grant.revoked', { id: state.grant.id, reason: o.reason ?? 'revoked by the operator' });
            say(`grant ${state.grant.id} revoked`);
            return 0;
          });
        }
        if (sub !== 'project-lead') return refuse('usage: orbit morse grant project-lead|show|revoke');
        for (const id of o.only ?? []) {
          if (!token(id) || !/^(?:[a-z]+-[a-z0-9]+(?:-[a-z0-9]+)*|[a-z]{1,3}\.\d+[a-z]?)$/i.test(id)) return refuse(`--only requires a task id, got "${id}"`);
        }
        return transact(at.dir, (state, emit) => {
          const grant = projectLeadGrant({ project: at.main, objective: o.objective, excluded: o.exclude ?? [], only: o.only, transfer: Boolean(o.transfer), validUntil: o.until ?? null,
            limits: o.workers ? { workers: Number(o.workers) } : {}, revision: (state.grant?.revision ?? 0) + 1 });
          emit('grant.set', { grant });
          const scope = grant.only?.length ? `; launches only ${grant.only.join(', ')}` : '';
          say(`grant ${grant.id} (revision ${grant.revision}): ${grant.objective}; allows ${grant.allowed.join(', ')}${grant.excluded.length ? `; excludes ${grant.excluded.join(', ')}` : ''}${scope}`);
          return 0;
        });
      }
      case 'run': return await runCommand(at, o, env, cfg);
      case 'stop': { const r = stopBackground(at.dir, o.reason ?? 'stopped by the operator'); say(`Morse stopped; ${r.returned.length} question(s) returned to the operator`); return 0; }
      case 'capabilities': {
        const harnesses = o.harness ? [o.harness] : HARNESS_IDS;
        const home = env.HOME ?? homedir();
        const probes = readQualifications(home);
        // A probe qualifies one client version: without --version, the standing is the installed client's.
        const versions = new Map(harnesses.map((h) => [h, o.version ?? clientVersion(h, { env, home, cwd })]));
        const rows = harnesses.flatMap((h) => (o.mode ? [o.mode] : modesOf(h)).map((mode) => ({ harness: h, mode, version: versions.get(h), capabilities: report(h, mode, { version: versions.get(h), probes }) })));
        if (o.json) json({ rows });
        else for (const r of rows) {
          say(`${r.harness} ${r.mode} (${r.version ?? 'version unknown'}): ${r.capabilities.map((c) => `${c.capability}=${c.status}`).join(' ')}`);
          for (const c of r.capabilities.filter((x) => x.status === 'unprobed')) say(`  ${c.capability}: unprobed for ${r.version ?? 'an unknown version'}; ${c.probe ? `run \`${c.probe}\`` : 'no probe runs it; `orbit morse qualify` records one by hand'}`);
        }
        return 0;
      }
      case 'qualify': {
        const [, harness, mode, cap] = pos;
        if (!harness || !mode || !CAPABILITIES.includes(cap) || !o.version || !o.evidence) return refuse('usage: orbit morse qualify <harness> <mode> <capability> --version <v> --evidence "<observed>"');
        const row = recordQualification({ harness, mode, capability: cap, version: o.version, evidence: o.evidence, home: env.HOME ?? homedir() });
        say(`qualified ${harness} ${mode} ${cap} for ${row.version}`);
        return 0;
      }
      case 'probe': {
        const [, harness, cap] = pos;
        const wait = o.wait !== undefined ? Number(o.wait) : undefined;
        if (wait !== undefined && !(Number.isFinite(wait) && wait > 0)) return refuse('--wait takes seconds');
        if (harness === 'transfer') {
          if (pos.length !== 2) return refuse('usage: orbit morse probe transfer [--wait <s>] [--json]');
          const { ProbeRefusal, rehearseTransfer } = await import('../lib/morse/probe.mjs');
          let r;
          try { r = await rehearseTransfer({ main: at.main, env, ...(wait ? { wait } : {}), say: o.json ? (x) => process.stderr.write(`${x}\n`) : say }); } catch (e) { if (e instanceof ProbeRefusal) return refuse(e.message); throw e; }
          if (o.json) json(r);
          return r.ok ? 0 : 1;
        }
        if (!harness || !cap || pos.length !== 3) return refuse('usage: orbit morse probe claude answer|wake|pause [--mode interactive|headless] | codex capture|answer|pause|notice|wake [--wait <s>] | transfer');
        const mode = o.mode ?? defaultProbeMode(harness) ?? 'interactive';
        const { ProbeRefusal, runProbe } = await import('../lib/morse/probe.mjs');
        let r;
        try { r = await runProbe({ harness, mode, capability: cap, env, home: env.HOME ?? homedir(), ...(wait ? { wait } : {}), say: o.json ? (x) => process.stderr.write(`${x}\n`) : say }); } catch (e) { if (e instanceof ProbeRefusal) return refuse(e.message); throw e; }
        if (o.json) json({ harness, mode, capability: cap, version: r.version, ok: r.ok, evidence: r.evidence ?? null, reason: r.reason ?? null, recorded: r.recorded, scratch: r.scratch });
        else if (r.ok) say(`qualified ${harness} ${mode} ${cap} for ${r.version}: ${r.evidence}`);
        else say(`not qualified: ${r.reason}. Nothing was recorded; the scratch session's files are in ${r.scratch}.`);
        return r.ok ? 0 : 1;
      }
      case 'schedule': { const { scheduleCommand } = await import('../lib/morse/schedule.mjs'); return await scheduleCommand(at, o, env, { say, cfg }); }
      case 'transfer': {
        const sub = pos[1], cred = credential(env);
        if (sub === 'request' || (sub === 'abort' && !cred)) {
          const why = notOperator(env, tty);
          if (why) return refuse(why);
          if (cred) return refuse('only the operator or Morse requests a transfer');
        } else if (['release', 'ack', 'abort'].includes(sub) && o.stage !== undefined) {
          return refuse('only the operator can set --stage for a transfer');
        }
        const { transferCommand } = await import('../lib/morse/transfer.mjs');
        return await transferCommand(at, o, pos.slice(1), env, cred);
      }
      default: return refuse('usage: orbit morse [panel]|console|start|chat|note|notes|review|ask|await|send|inbox|cancel|propose-mint|enroll|sessions|status|queue|log|answer|close|settle|grant|run|stop|capabilities|probe|qualify|schedule|transfer (docs/MORSE.md)');
    }
  } catch (e) {
    if (e instanceof BrokerRefusal) return refuse(e.message);
    process.stderr.write(`orbit morse: ${verb === 'run' && isVersionError(e) ? versionExitReason(e) : e.message}\n`);
    return 1;
  }
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
