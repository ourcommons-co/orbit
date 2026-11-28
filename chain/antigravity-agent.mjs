#!/usr/bin/env node
// One BATCH handover as an unattended agy -p turn. The adapter owns --print-timeout,
// the stream format and the process group. Only the worker's chain duties close a unit.
import { appendFileSync, existsSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { releaseStartup } from '../lib/activation-entry.mjs';
import { ENDPOINT, launch, launchPlan } from '../lib/antigravity-adapter.mjs';
import { spawnFrozen } from '../lib/run-update-freeze.mjs';
import { readActivation } from '../lib/router/activation.mjs';
import { completeBatchAttempt } from '../lib/router/attempts.mjs';
import { logRunLaunchEnd, logUnpublishedLaunchEnd } from '../lib/router/launch-log.mjs';
import { antigravityPushToken, providerEnv } from '../lib/router/provider-key.mjs';
import { requireProjectGuards } from '../lib/router/project-guards.mjs';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { antigravityCost } from './antigravity.mjs';
import { harness, modelRow } from './harnesses.mjs';
import { appendEvent, loadRun } from './run.mjs';

const [mode, worktree, model, effort, modelProvider, minutes, brief, runId, unitArg, initialLog, sessionFile] = process.argv.slice(2);
const unit = Number(unitArg);
const launchFile = process.env.ORBIT_ROUTER_LAUNCH_FILE;

function planTurn() {
  if (!['google', 'google-sub'].includes(modelProvider) || !modelRow(model, undefined, 'antigravity')) throw new Error('select a pinned Antigravity model and model_provider google or google-sub');
  const main = mainCheckout(worktree);
  requireProjectGuards({ harness: 'antigravity', cwd: worktree, main });
  const authMode = modelProvider === 'google-sub' ? 'subscription' : 'api-key';
  const workerHome = readActivation(main)?.homes?.[modelProvider] ?? join(process.env.HOME, '.orbit', 'router', 'workers', modelProvider);
  const baseEnv = authMode === 'api-key' ? providerEnv('google', process.env, { main }) : process.env;
  const env = { ...baseEnv, CHAIN_PROVIDER: 'antigravity', CHAIN_SESSION_FILE: sessionFile };
  delete env.CHAIN_SESSION_ID;
  delete env.ORBIT_ROUTER_LAUNCH_FILE;
  delete env.ORBIT_ROUTER_PARENT;
  return launchPlan({ brief: readFileSync(brief, 'utf8'), worktree, model, effort: effort || null, permissionMode: 'unattended',
    workerHome, authMode, env, pushToken: antigravityPushToken({ main }), printTimeout: `${minutes}m`, runDir: `${sessionFile}.state` });
}

async function monitor(plan) {
  releaseStartup();
  const dir = dirname(initialLog);
  const identity = { provider: 'antigravity', model_provider: modelProvider, model, host: ENDPOINT, cli_version: plan.record.version };
  let log = initialLog, session = null, failure = null;
  const handle = launch(plan, {
    spawn: (cmd, args, options) => spawnFrozen(cmd, args, { ...options, activationEnv: process.env }),
    onStdout: data => appendFileSync(log, data),
    onStderr: data => appendFileSync(`${log}.stderr`, data),
  });
  const cancel = () => { handle.cancel(); };
  process.on('SIGTERM', cancel);
  process.on('SIGINT', cancel);
  const event = (name, fields) => appendEvent(loadRun(runId), name, { unit, ...fields }, session);
  const startup = setTimeout(() => { failure = 'no conversation id within 30 seconds'; cancel(); }, 30_000);
  const deadline = setTimeout(() => {
    failure = `agent time limit of ${minutes} minutes reached`;
    try { if (session) event('agent-time-limit', { minutes: Number(minutes) }); }
    finally { cancel(); }
  }, Number(minutes) * 60_000);

  const id = await handle.session;
  if (id && !failure) {
    try {
      if (!harness('antigravity').session_id.test(id)) throw new Error('invalid Antigravity conversation id');
      const named = join(dir, `agent-${unit}-${id}.log`);
      renameSync(log, named);
      if (existsSync(`${log}.stderr`)) renameSync(`${log}.stderr`, `${named}.stderr`);
      log = named;
      if (launchFile && existsSync(launchFile)) renameSync(launchFile, join(dir, `launch-${id}.json`));
      appendEvent(loadRun(runId), 'agent-launched', { unit, ...identity, pid: process.pid, budget_usd: null, agent_minutes: Number(minutes),
        dry_run: false, briefs: JSON.parse(process.env.CHAIN_BRIEFS_JSON) }, id);
      session = id;
      writeAtomic(sessionFile, `${id}\n`);
    } catch (error) { failure = error.message; cancel(); }
  }
  clearTimeout(startup);
  const outcome = await handle.done;
  clearTimeout(deadline);
  if (session) {
    event('agent-exited', { ...identity, state: outcome.state, exit_code: outcome.exit.code,
      ...(outcome.failure ? { failure: `${outcome.failure.kind}: ${outcome.failure.message}` } : {}) });
    const cost = antigravityCost(outcome.usage, outcome.model ?? model);
    const end = { ...identity, usage: outcome.usage, cost_usd: cost, paid_usd: cost,
      observed: outcome.model ? { model: outcome.model, effort: null } : null,
      outcome: outcome.state === 'answered' ? 'exited-successfully' : 'failed' };
    if (outcome.usage) event('agent-usage', end);
    else logRunLaunchEnd(dir, session, end, console.error);
    completeBatchAttempt(dir, session, end);
  } else {
    logUnpublishedLaunchEnd(launchFile, 'antigravity', console.error);
    failure ??= outcome.failure?.message ?? 'turn ended before printing a conversation id';
  }
  if (failure) throw new Error(failure);
  return outcome.state === 'answered' ? 0 : 1;
}

try {
  const plan = planTurn();
  if (mode === 'run') process.exitCode = await monitor(plan);
  else if (mode !== 'preflight') throw new Error('expected preflight or run');
} catch (error) {
  console.error(`launch-agent: Antigravity unit ${unit}: ${error.message}`);
  process.exitCode = 1;
}
