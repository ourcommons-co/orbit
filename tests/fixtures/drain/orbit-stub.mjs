#!/usr/bin/env node
// The drain tests' stand-in for `orbit` on PATH: the process boundary ops/drain.mjs crosses for a launch and for the
// machine's load. DRAIN_STUB names the test's scratch folder (<base>/main is the fixture's main checkout).
//
//   orbit load check --json                 the verdict in <base>/load.json ({ verdict: "refuse", refusals } exits 1,
//                                           { verdict: "broken" } exits 2 with no JSON), else fit
//   orbit plan <args>                       the real command (ops/plan.mjs), run where it was called
//   orbit dispatch <id> --headless --provider <p> --note <file>
//       what the real dispatch does, in miniature: a refusal (exit 1, no run), else the task's worktree cut or
//       continued, the drain's plan created in it by the real ensureTaskPlan, a run folder in the shape ops/dispatch_headless.mjs documents (run.json now; evidence.json, final.md
//       and exit.json when the agent stub ends), the agent stub started detached, and the launch's own line.
//
// Each call is appended to <base>/calls.jsonl. What a dispatch does comes from <base>/plan.json:
// { "<task id>": [<step for its first dispatch>, <step for its second>, ...] }; a missing step lands the task.
// A step: { refuse: "<why>" } | { killDrain: true, ...agent step } (the loop is killed once the run exists, before
// it can record it) | an agent step (tests/fixtures/drain/agent-stub.mjs).
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { appendLaunch, launchRecord } from '../../../lib/router/launch-log.mjs';
import { ensureTaskPlan } from '../../../lib/durable-plan-dispatch.mjs';
import { spawnExited } from '../../helpers/child-status.mjs';

const base = process.env.DRAIN_STUB, main = join(base, 'main');
const argv = process.argv.slice(2);
const json = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const record = (row) => appendFileSync(join(base, 'calls.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`);
const opt = (name) => { const i = argv.indexOf(name); return i === -1 ? null : argv[i + 1]; };

if (argv[0] === 'load' && argv[1] === 'check') {
  const load = json(join(base, 'load.json'), { verdict: 'fit', refusals: [], unreadable: [] });
  record({ cmd: 'load', verdict: load.verdict, args: argv.slice(2) });
  if (load.verdict === 'broken') { console.error('load: the reading failed'); process.exit(2); }
  console.log(JSON.stringify(load));
  process.exit(load.verdict === 'refuse' ? 1 : 0);
}
if (argv[0] === 'plan') {
  record({ cmd: 'plan', args: argv.slice(1) });
  const r = spawnExited(process.execPath, [fileURLToPath(new URL('../../../ops/plan.mjs', import.meta.url)), ...argv.slice(1)], { encoding: 'utf8' });
  process.stdout.write(r.stdout); process.stderr.write(r.stderr);
  process.exit(r.status);
}
if (argv[0] !== 'dispatch' || !argv.includes('--headless')) { console.error(`orbit stub: no such command: ${argv.join(' ')}`); process.exit(2); }

const task = argv[1], provider = opt('--provider'), profile = opt('--profile'), note = opt('--note');
const counts = json(join(base, 'stub-counts.json'), {});
const n = counts[task] = (counts[task] ?? 0) + 1;
const consumeStep = () => writeFileSync(join(base, 'stub-counts.json'), JSON.stringify(counts));
const step = (json(join(base, 'plan.json'), {})[task] ?? [])[n - 1] ?? {};
const token = task.toLowerCase(), dir = join(main, '.claude', 'worktrees', `feat-${token}`), branch = `feat/${token}`;
const continued = existsSync(dir);
record({ cmd: 'dispatch', task, provider, ...(profile ? { profile } : {}), dispatch: n, continued, drain: process.env.ORBIT_DRAIN_ID ?? null, note: note ? readFileSync(note, 'utf8') : null });
if (step.refuse) { consumeStep(); for (const l of step.stderr ?? []) console.error(l); console.error(`${task} not dispatched: ${step.refuse}`); process.exit(1); }

const git = async (...a) => {
  let r;
  // Initial fetches share origin/<base> with landing workers. Retry ref contention here, before a refusal can
  // become reported()'s landing verdict; other errors still refuse immediately with their original stderr.
  for (let i = 0; i < 20; i++) {
    r = spawnExited('git', a, { encoding: 'utf8' });
    if (r.status === 0 || a[2] !== 'fetch' || !r.stderr.includes('cannot lock ref') || i === 19) break;
    await sleep(50);
  }
  if (r.status !== 0) { console.error(`orbit stub: git ${a.join(' ')}: ${r.stderr}`); process.exit(1); }
  return r.stdout.trim();
};
const trunk = json(join(main, '.orbit', 'config.json'), {}).branches.base;
if (!continued) {
  await git('-C', main, 'fetch', '-q', 'origin', trunk);
  await git('-C', main, 'worktree', 'add', '-q', dir, '-b', branch, `origin/${trunk}`);
}
if (process.env.ORBIT_DRAIN_PLAN) ensureTaskPlan({ cwd: dir, home: process.env.HOME, task, input: json(process.env.ORBIT_DRAIN_PLAN) });
// Incidental setup failures (for example a shared fetch ref lock) refuse the launch without consuming its worker
// step. Otherwise drain's retry silently uses the next/default step and loses the configured report or hold.
consumeStep();
const started = new Date();
const id = `${token}-${started.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${randomUUID().slice(0, 4)}`;
const runDir = join(main, '.orbit', 'dispatch', id);
mkdirSync(runDir, { recursive: true });
const actualProvider = step.launched ?? (provider === 'auto' ? 'codex' : provider);
const run = { id, task, brief_digest: step.brief_digest, provider: actualProvider, worktree: dir, branch, flags: [], session: null, started: started.toISOString(), pid: null,
  ...(step.launched || provider === 'auto' ? { launched: { harness: actualProvider } } : {}) };
writeFileSync(join(runDir, 'run.json'), `${JSON.stringify(run, null, 2)}\n`);
// Optional router telemetry uses the owning module's schema, as the real dispatch does.
if (step.routing) {
  const mode = step.routing.mode ?? 'automatic';
  const reasons = step.routing.reasons ?? [];
  appendLaunch(main, launchRecord({ context: { mode, main_mode: mode, mode_source: 'main' },
    fixed: { harness: provider }, result: { routed: step.routing.routed ?? false, reasons },
    site: 'headless', task, run: id }));
  for (const r of reasons) console.error(`router: ${r.code}: ${r.detail}`);
}
if (step.unreadableLaunch) {
  mkdirSync(join(main, '.orbit', 'router'), { recursive: true });
  appendFileSync(join(main, '.orbit', 'router', 'launches.jsonl'), '{broken launch\n');
}
// The agent's command line names the run folder, as the real monitor's does, so its run reads as running.
const agent = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'agent-stub.mjs'), runDir, JSON.stringify(step)], { cwd: dir, detached: true, stdio: 'ignore' });
agent.unref();
writeFileSync(join(runDir, 'run.json'), `${JSON.stringify({ ...run, pid: agent.pid }, null, 2)}\n`);
if (step.killDrain) process.kill(process.ppid, 'SIGKILL');   // the loop dies between the launch and its attempt row
console.log(`run=${id} pid=${agent.pid} log=${runDir}`);
console.log(`dispatched ${task} headless to ${provider} in ${dir}: orbit dispatch status`);
