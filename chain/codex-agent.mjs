#!/usr/bin/env node
// Detached unit monitor: owns the exec process group, publishes its real thread ID,
// enforces a wall time cap, and retains the final turn's usage after the agent logs unit-end.
import { releaseStartup } from '../lib/activation-entry.mjs';
import { spawnFrozen as spawn } from '../lib/run-update-freeze.mjs';
import { appendFileSync, existsSync, readFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { appendEvent, loadRun } from './run.mjs';
import { writeAtomic } from '../plugin/lib/state.mjs';
import { codexSessionUsage } from './codex.mjs';
import { sessionObservation } from '../lib/router/session-observation.mjs';
import { completeBatchAttempt } from '../lib/router/attempts.mjs';
import { logRunLaunchEnd, logUnpublishedLaunchEnd } from '../lib/router/launch-log.mjs';
import { restoreTrust, trustSnapshot } from '../lib/codex-trust.mjs';
import { childCaps } from '../lib/launch-caps.mjs';
import { launchContext } from '../lib/router/launch-log.mjs';

// The model provider is the plan's `engine.model_provider` (empty when the plan names none): the id of a
// `[model_providers.<id>]` table in the machine's Codex config, passed as `-c model_provider="<id>"` so the unit
// never depends on the machine's global `model_provider` setting; the table itself (endpoint, key variable) is
// never read here. Words after it come from a design-map study launch (ops/design_map_study.mjs): its permission
// profile replaces danger-full-access and switches off every MCP server.
releaseStartup();

const [runId, unitArg, model, minutes, brief, initialLog, sessionFile, effort, modelProvider, ...study] = process.argv.slice(2);
const provider = modelProvider ? { model_provider: modelProvider } : {};
const unit = Number(unitArg), ctx = loadRun(runId);
const env = { ...process.env, CHAIN_PROVIDER: 'codex', CHAIN_SESSION_FILE: sessionFile };
const launchFile = env.ORBIT_ROUTER_LAUNCH_FILE;
delete env.ORBIT_ROUTER_LAUNCH_FILE;
delete env.CHAIN_SESSION_ID;
// A routed unit (launch-agent.sh, lib/router/launch-site.mjs): the adapter's model, effort and removal contract
// replace the plan's model and effort words.
const routed = env.CHAIN_ROUTE_ARGS_JSON ? JSON.parse(env.CHAIN_ROUTE_ARGS_JSON) : null;
delete env.CHAIN_ROUTE_ARGS_JSON;
// The executable launch-site.mjs inspected for a protected unrouted unit, spawned by its path (BF-MWUB8O0GFVBJ).
const executable = env.ORBIT_CODEX_EXECUTABLE || 'codex';
delete env.ORBIT_CODEX_EXECUTABLE;
let session = null, log = initialLog, child, failure = null, killTimer;
const terminate = () => {
  if (!child?.pid) return;
  try { process.kill(-child.pid, 'SIGTERM'); } catch { /* exited */ }
  killTimer ??= setTimeout(() => { killGroup(); }, 2000);
};
const killGroup = () => { if (child?.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* exited */ } } };
process.on('SIGTERM', terminate);
process.on('SIGINT', terminate);
process.on('exit', killGroup);
const args = ['exec', '--json', ...(study.length ? study : ['-s', 'danger-full-access', '-c', 'approval_policy="never"']), ...(routed ?? ['--model', model])];
if (effort && !routed) args.push('-c', `model_reasoning_effort="${effort}"`);
if (modelProvider) args.push('-c', `model_provider="${modelProvider}"`);
args.push(...childCaps('codex', launchContext(process.cwd()).config, { routed: Boolean(routed), args }).args);
args.push(readFileSync(brief, 'utf8'));
// A writable sandbox makes Codex persist trust for this directory in the operator's config: undo it on exit.
const trust = study.length ? null : trustSnapshot(process.cwd(), { env });
child = spawn(executable, args, { env, detached: true, stdio: ['ignore', 'pipe', 'inherit'] });
const startup = setTimeout(() => { failure = 'no thread.started within 30 seconds'; terminate(); }, 30_000);
const deadline = setTimeout(() => {
  failure = `agent time limit of ${minutes} minutes reached`;
  try { if (session) appendEvent(loadRun(runId), 'agent-time-limit', { unit, minutes: Number(minutes) }, session); }
  finally { terminate(); }
}, Number(minutes) * 60_000);
child.on('error', e => { failure = e.message; });
createInterface({ input: child.stdout }).on('line', line => {
  appendFileSync(log, `${line}\n`);
  if (session || failure) return;
  let e;
  try { e = JSON.parse(line); } catch { return; }
  if (e.type !== 'thread.started') return;
  if (!/^[0-9a-f-]{36}$/i.test(e.thread_id)) { failure = 'invalid Codex thread id'; terminate(); return; }
  try {
    session = e.thread_id;
    const named = path.join(ctx.dir, `agent-${unit}-${session}.log`);
    renameSync(log, named); log = named;
    appendEvent(loadRun(runId), 'agent-launched', { unit, pid: process.pid, provider: 'codex', model, ...provider,
      budget_usd: null, agent_minutes: Number(minutes), dry_run: false,
      ...(process.env.CHAIN_BRIEFS_JSON ? { briefs: JSON.parse(process.env.CHAIN_BRIEFS_JSON) } : {}),
      ...(process.env.CHAIN_CLI_VERSION_JSON ? { cli_version: JSON.parse(process.env.CHAIN_CLI_VERSION_JSON) } : {}) }, session);
    // The agent's run commands wait on this publication; inherited parent IDs never count.
    // Publish the router identity before the native session is visible to the launcher or can finish.
    if (launchFile && existsSync(launchFile)) renameSync(launchFile, path.join(ctx.dir, `launch-${session}.json`));
    writeAtomic(sessionFile, `${session}\n`);
    clearTimeout(startup);
  } catch (err) { failure = `launch publication failed: ${err.message}`; terminate(); }
});
child.on('close', code => {
  clearTimeout(startup); clearTimeout(deadline); clearTimeout(killTimer);
  killGroup();
  if (trust) { const r = restoreTrust(trust); if (r.error) console.error(`launch-agent: codex trust entry kept: ${r.error}`); }
  if (session) {
    const usage = codexSessionUsage(session, { log, env });
    const observed = sessionObservation('codex', session, { env });
    const end = { unit, provider: 'codex', ...provider, usage: usage?.tokens ?? null, cost_usd: null,
      observed, outcome: !failure && code === 0 ? 'exited-successfully' : 'failed' };
    if (usage) appendEvent(loadRun(runId), 'agent-usage', end, session);
    else logRunLaunchEnd(ctx.dir, session, end, console.error);
    try { completeBatchAttempt(ctx.dir, session, end); } catch (error) { console.error(`router recovery held: ${error.message}`); }
  } else logUnpublishedLaunchEnd(launchFile, 'codex', console.error);
  if (failure) console.error(`launch-agent: ${failure}`);
  process.exitCode = failure ? 1 : code ?? 1;
});
