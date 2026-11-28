#!/usr/bin/env node
// mirror-agent.mjs: the detached monitor of a BATCH unit that runs on Mirror (EN-MVOJ0ATHSDVY), as chain/codex-agent.mjs
// is for Codex. It owns the unit's process group, runs the handover as one unattended `mirror exec` turn through the
// shared adapter (lib/mirror-adapter.mjs: the only place that knows Mirror's command line, output and records),
// publishes the conversation id Mirror assigns, enforces `limits.agent_minutes`, and records how the turn ended and
// what it used once the CLI exits. Mirror owns inference and tools; the agent's own `orbit chain run` events, not
// this monitor's exit, decide the unit: an answered turn closes nothing.
//
//   node mirror-agent.mjs <run> <unit> <model> <minutes> <handover file> <agent log> <session file> <effort> <hosted provider>
//
// Launched by chain/launch-agent.sh in the main checkout, after `chain/mirror.mjs preflight` passed there (the
// executable, the key's presence, no base-URL override, the operator's consent for that folder: Orbit records no
// trust for the main checkout, docs/BATCH.md "Mirror workers"). The provider's key reaches Mirror from the
// launcher's environment and is never read, logged or recorded here; the launch record names the provider, the
// model and the hosted endpoint (`host`), nothing secret.
import { providerEnv } from '../lib/router/provider-key.mjs';
import { releaseStartup } from '../lib/activation-entry.mjs';
import { spawnFrozen as spawnChild } from '../lib/run-update-freeze.mjs';
import { appendFileSync, existsSync, readFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { appendEvent, loadRun } from './run.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { MirrorAdapterError, launch, launchPlan, readSessionActivitySync } from '../lib/mirror-adapter.mjs';
import { observedMirror } from '../lib/router/launch.mjs';
import { completeBatchAttempt } from '../lib/router/attempts.mjs';
import { logRunLaunchEnd, logUnpublishedLaunchEnd } from '../lib/router/launch-log.mjs';
import { hostOf, mirrorSessionUsage } from './mirror.mjs';

releaseStartup();

const [runId, unitArg, model, minutes, brief, initialLog, sessionFile, effort, modelProvider] = process.argv.slice(2);
const unit = Number(unitArg), ctx = loadRun(runId);
const identity = { provider: 'mirror', model, model_provider: modelProvider, host: hostOf(modelProvider),
  ...(process.env.CHAIN_CLI_VERSION_JSON ? { cli_version: JSON.parse(process.env.CHAIN_CLI_VERSION_JSON) } : {}) };
const env = { ...providerEnv(modelProvider, process.env, { dir: process.cwd() }), CHAIN_PROVIDER: 'mirror', CHAIN_SESSION_FILE: sessionFile };
const launchFile = env.ORBIT_ROUTER_LAUNCH_FILE;
delete env.ORBIT_ROUTER_LAUNCH_FILE;
delete env.CHAIN_SESSION_ID;
let session = null, log = initialLog, failure = null;
const note = line => appendFileSync(log, `${line}\n`);

// The adapter's command line for a unit: `mirror --no-update --api <hosted provider> --model <id> --approval-mode auto
// [--reasoning-effort <effort>] exec -`, the handover on stdin (docs/PROVIDERS.md, "Launch sites").
let plan;
try {
  plan = launchPlan({ brief: readFileSync(brief, 'utf8'), worktree: process.cwd(), provider: modelProvider, model, permissionMode: 'auto', env, reasoningEffort: effort || null });
} catch (e) {
  if (!(e instanceof MirrorAdapterError)) throw e;
  note(`launch-agent: Mirror cannot launch (${e.code}): ${e.message}`);
  console.error(`launch-agent: Mirror cannot launch (${e.code}): ${e.message}`);
  process.exit(1);
}
// The turn's own output goes to the agent log as it arrives (Mirror's notices on stderr, the answer on stdout).
const tee = (command, args, options) => {
  const child = spawnChild(command, args, options);
  child.stdout?.on('data', d => appendFileSync(log, d));
  child.stderr?.on('data', d => appendFileSync(log, d));
  return child;
};
const handle = launch(plan, { spawn: tee });
const end = () => { handle.cancel(); };
process.on('SIGTERM', end);
process.on('SIGINT', end);
const startup = setTimeout(() => { if (!session) { failure = 'no Mirror session within 30 seconds'; handle.cancel(); } }, 30_000);
const deadline = setTimeout(() => {
  failure = `agent time limit of ${minutes} minutes reached`;
  try { if (session) appendEvent(loadRun(runId), 'agent-time-limit', { unit, minutes: Number(minutes) }, session); }
  finally { handle.cancel(); }
}, Number(minutes) * 60_000);

handle.session.then(id => {
  if (!id || session || failure) return;
  try {
    session = id;
    const named = path.join(ctx.dir, `agent-${unit}-${session}.log`);
    renameSync(log, named); log = named;
    appendEvent(loadRun(runId), 'agent-launched', { unit, pid: process.pid, ...identity, budget_usd: null, agent_minutes: Number(minutes), dry_run: false,
      ...(process.env.CHAIN_BRIEFS_JSON ? { briefs: JSON.parse(process.env.CHAIN_BRIEFS_JSON) } : {}) }, session);
    // The agent's run commands wait on this publication; inherited parent IDs never count.
    // Publish the router identity before the native session is visible to the launcher or can finish.
    if (launchFile && existsSync(launchFile)) renameSync(launchFile, path.join(ctx.dir, `launch-${session}.json`));
    writeAtomic(sessionFile, `${session}\n`);
    clearTimeout(startup);
  } catch (err) { failure = `launch publication failed: ${err.message}`; handle.cancel(); }
});

const outcome = await handle.done;
clearTimeout(startup); clearTimeout(deadline);
if (session) {
  // How the CLI ended, then the final reading from Mirror's own records (unknown stays unrecorded, never zero).
  try {
    appendEvent(loadRun(runId), 'agent-exited', { unit, ...identity, state: outcome.state, exit_code: outcome.exit.code, ...(outcome.failure ? { failure: `${outcome.failure.kind}: ${outcome.failure.message}` } : {}) }, session);
    const usage = mirrorSessionUsage(session, { env });
    let observed = null;
    try { observed = observedMirror(readSessionActivitySync({ session, env })?.entries); } catch { /* unknown */ }
    const end = { unit, ...identity, usage: usage?.tokens ?? null, cost_usd: null,
      observed, outcome: outcome.state === 'answered' ? 'exited-successfully' : 'failed' };
    if (usage) appendEvent(loadRun(runId), 'agent-usage', end, session);
    else logRunLaunchEnd(ctx.dir, session, end, console.error);
    try { completeBatchAttempt(ctx.dir, session, end); } catch (error) { console.error(`router recovery held: ${error.message}`); }
  } catch (err) { note(`launch-agent: WARNING: the exit record was not logged: ${err.message}`); }
} else {
  logUnpublishedLaunchEnd(launchFile, 'mirror', console.error);
  failure ??= `mirror ended ${outcome.state} before printing a session${outcome.failure ? ` (${outcome.failure.kind}: ${outcome.failure.message})` : ''}`;
}
if (failure) { note(`launch-agent: ${failure}`); console.error(`launch-agent: ${failure}`); }
process.exitCode = failure ? 1 : outcome.state === 'answered' ? 0 : 1;
