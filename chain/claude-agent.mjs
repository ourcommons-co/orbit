#!/usr/bin/env node
// Keep the launch PID alive until Claude exits and its final transcript usage is recorded.
import { releaseStartup } from '../lib/activation-entry.mjs';
import { spawnFrozen as spawn } from '../lib/run-update-freeze.mjs';
import path from 'node:path';
import { appendEvent, loadRun } from './run.mjs';
import { claudeSessionUsage } from './usage.mjs';
import { sessionObservation } from '../lib/router/session-observation.mjs';
import { completeBatchAttempt } from '../lib/router/attempts.mjs';
import { logRunLaunchEnd } from '../lib/router/launch-log.mjs';

releaseStartup();

const [runId, unitArg, session, ...args] = process.argv.slice(2);
const unit = Number(unitArg);
const ctx = loadRun(runId);
const child = spawn('claude', args, { detached: true, stdio: 'inherit' });
let killTimer, failure;
const signalGroup = signal => {
  if (child.pid) { try { process.kill(-child.pid, signal); } catch { /* exited */ } }
};
const terminate = () => {
  signalGroup('SIGTERM');
  killTimer ??= setTimeout(() => signalGroup('SIGKILL'), 2000);
};
process.on('SIGTERM', terminate);
process.on('SIGINT', terminate);
process.on('exit', () => signalGroup('SIGKILL'));
child.on('error', err => { failure = err; });
child.on('close', code => {
  clearTimeout(killTimer);
  signalGroup('SIGKILL');
  const measured = claudeSessionUsage(session, { log: path.join(ctx.dir, `agent-${unit}-${session}.log`) });
  const observed = sessionObservation('claude', session);
  const end = { unit, provider: 'claude', usage: measured?.tokens ?? null, cost_usd: measured?.cost_usd ?? null,
    observed, outcome: !failure && code === 0 ? 'exited-successfully' : 'failed',
    ...(measured?.throttled === undefined ? {} : { throttled: measured.throttled }) };
  if (measured) appendEvent(ctx, 'agent-usage', end, session);
  else logRunLaunchEnd(ctx.dir, session, end, console.error);
  try { completeBatchAttempt(ctx.dir, session, end); } catch (error) { console.error(`router recovery held: ${error.message}`); }
  if (failure) console.error(`launch-agent: ${failure.message}`);
  process.exitCode = failure ? 1 : code ?? 1;
});
