#!/usr/bin/env node
// supervisor.mjs: the independent supervisor and the operator failure packet (docs/ROUTER.md, "Supervisor, fallback
// and failure packets"; the design baseline, R21 and D6). The supervisor is its own process: it watches a controller,
// the interception events a routed launch must produce and the evidence store, and writes a durable hold when the
// controller exits without completing, an expected event never arrives, or the evidence store is unreadable. It needs
// no predictor and no model. The packet is rendered from durable state alone.
//
// Usage: node lib/router/supervisor.mjs --controller-pid <n> --events <file> --expect <event> --deadline-ms <n>
//          --evidence <file> --holds <dir> --scope <json> [--applied <json>] [--poll-ms <n>]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { reason } from './eligibility.mjs';

/**
 * The operator decision packet: identity, status and scope, the last known applied tuple (or `unknown`), the
 * failure and evidence, alternatives and exclusions, a recommended next action, and the smallest missing input.
 */
export function failurePacket({ work, parent = null, step = null, attempt = null, status, scope, applied = null, failure, evidence = [], alternatives = [], exclusions = [], recommendation, missing = null }) {
  const packet = { work, parent, step, attempt, status, scope, applied: applied ?? 'unknown', failure, evidence, alternatives, exclusions, recommendation, missing, launch_grant: false };
  const tuple = applied ? `${applied.harness}/${applied.model}@${applied.effort ?? 'default'}` : 'unknown';
  const lines = [
    `${status.toUpperCase()}: ${work}${step ? ` step ${step}` : ''}${attempt ? ` attempt ${attempt}` : ''} (${scope})`,
    `  applied: ${tuple}`,
    `  failure: ${failure.code}: ${failure.detail}`,
    ...evidence.map((e) => `  evidence: ${e}`),
    ...(alternatives.length ? alternatives.map((a) => `  alternative: ${a}`) : ['  alternative: none supported']),
    ...exclusions.map((x) => `  excluded: ${x}`),
    `  next: ${recommendation}`,
    ...(missing ? [`  missing: ${missing}`] : []),
    '  a recommendation is not a launch grant',
  ];
  return { ...packet, text: lines.join('\n') };
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const lines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return { unreadable: true }; } }) : []);

/** One supervision check: null while all is well and the controller runs, else `{ done }` or `{ hold }`. */
export function check({ controllerPid, events, expect, deadlineAt, evidence, now = Date.now() }) {
  let seen;
  try { seen = lines(events); }
  catch (error) { return { hold: reason('evidence-store-failed', `cannot read interception events: ${error.message}`) }; }
  if (seen.some((e) => e.event === 'completed')) return { done: true };
  try { JSON.parse(readFileSync(evidence, 'utf8')); } catch (error) { return { hold: reason('evidence-store-failed', `the evidence store ${evidence} is unreadable: ${error.code ?? error.message}`) }; }
  if (!seen.some((e) => e.event === expect) && now >= deadlineAt) return { hold: reason('interception-missing', `no ${expect} event by the deadline: the guard did not run, so the launch is not covered`) };
  if (!alive(controllerPid)) return { hold: reason('controller-exited', `the controller ${controllerPid} exited without completing`) };
  return null;
}

/** Write the hold durably; the packet names the scope and the known or unknown applied tuple. */
export function writeHold(holds, { scope, applied = null, failure }) {
  const packet = failurePacket({ work: scope.work, step: scope.step ?? null, attempt: scope.attempt ?? null, status: 'held', scope: scope.boundary ?? 'routed launch', applied, failure,
    recommendation: 'reconcile the attempt by its dispatch key and native receipt before any relaunch; no automatic retry', missing: failure.code === 'interception-missing' ? 'proof the delegation guard loaded for this launch' : null });
  const file = join(holds, `${scope.work}-${scope.attempt ?? 'attempt'}.json`);
  try { writeAtomic(file, `${JSON.stringify(packet, null, 2)}\n`, { exclusive: true }); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  return file;
}

function main(argv) {
  const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? undefined : argv[i + 1]; };
  const controllerPid = Number(opt('--controller-pid')), deadlineAt = Date.now() + Number(opt('--deadline-ms') ?? 10000), poll = Number(opt('--poll-ms') ?? 100);
  const watch = { controllerPid, events: opt('--events'), expect: opt('--expect'), deadlineAt, evidence: opt('--evidence') };
  const scope = JSON.parse(opt('--scope') ?? '{}'), applied = opt('--applied') ? JSON.parse(opt('--applied')) : null;
  const timer = setInterval(() => {
    const r = check(watch);
    if (!r) return;
    const report = () => {
      const current = check(watch);
      if (!current) return;
      if (current.hold) process.stdout.write(`${writeHold(opt('--holds'), { scope, applied, failure: current.hold })}\n`);
      clearInterval(timer);
    };
    // A controller can finish while this poll is observing a fault. Serialize publication with
    // completion, except when the controller is gone and may itself have abandoned this lock.
    if (r.done || !alive(controllerPid)) report();
    else {
      try { withLock(watch.events + '.lock', report, { retries: 0 }); }
      catch (e) { if (!e.message.startsWith('state lock busy:')) throw e; }
    }
  }, poll);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
