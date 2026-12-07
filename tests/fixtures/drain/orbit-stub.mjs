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
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitRetry } from './git-retry.mjs';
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
if (argv[0] === 'router' && argv[1] === 'severity') {
  record({ cmd: 'severity', args: argv.slice(2) });
  if (existsSync(join(base, 'severity-fail'))) { console.error('orbit router severity: injected failure'); process.exit(2); }
  const plan = json(join(base, 'severity.json'), null);
  const headArg = argv[3];
  if (plan) {
    const entry = plan[headArg] ?? plan.default ?? null;
    if (entry === 'fail' || entry?.fail) { console.error(entry?.stderr ?? 'orbit router severity: stub failure'); process.exit(entry?.exit ?? 2); }
    if (entry) {
      const tier = typeof entry === 'string' ? entry : entry.tier;
      console.log(JSON.stringify({
        tier,
        base: argv[2],
        head: headArg,
        merge_base: argv[2],
        reasons: tier === 'high' ? [{ tier: 'high', code: 'high-path', detail: 'stub high-tier path' }] : [],
        logged: [],
        unknown: tier === 'unknown' ? [{ code: 'stub-unknown', detail: 'stub unknown tier' }] : [],
        lists: { configured: true, high: 1, medium: 0 },
      }));
      process.exit(0);
    }
  }
  const r = spawnExited(process.execPath, [fileURLToPath(new URL('../../../ops/router.mjs', import.meta.url)), ...argv.slice(1)], { encoding: 'utf8' });
  process.stdout.write(r.stdout); process.stderr.write(r.stderr);
  process.exit(r.status);
}
if (argv[0] === 'router' && argv[1] === 'seat' && argv[2] === 'run') {
  const prNum = Number(String(argv[3] ?? '').replace(/^#/, ''));
  record({ cmd: 'seat-run', pr: prNum, args: argv.slice(2) });
  const prFile = join(base, 'prs', `${prNum}.json`);
  const prData = json(prFile, null);
  const headSha = prData?.headRefOid?.toLowerCase() ?? null;
  const seatPlan = json(join(base, 'seat-plan.json'), {});
  const spec = (headSha && seatPlan[`${prNum}:${headSha}`]) ?? seatPlan[String(prNum)] ?? seatPlan.default ?? { verdict: 'unavailable', unavailable_reason: { code: 'no-eligible-reviewer', detail: 'stub seat default unavailable' } };
  if (spec.holdFile) {
    while (!existsSync(join(base, spec.holdFile))) {
      if (!existsSync(base)) process.exit(0);
      await new Promise((r) => setTimeout(r, 30));
    }
  }
  if (spec.fail) {
    console.error(spec.stderr ?? 'orbit router seat: stub failure');
    process.exit(spec.exit ?? 2);
  }
  if (!headSha || !/^[0-9a-f]{40}$/i.test(headSha)) {
    console.error(`orbit router seat: PR #${prNum} has no valid headRefOid`);
    process.exit(2);
  }
  const seatDir = join(main, '.orbit', 'router', 'seat');
  mkdirSync(seatDir, { recursive: true, mode: 0o700 });
  const recPath = join(seatDir, `pr-${prNum}-${headSha}.json`);
  if (spec.corrupt) {
    writeFileSync(recPath, '{corrupt seat json', { mode: 0o600 });
  } else if (!spec.skipWrite) {
    const rec = {
      version: 1,
      pr: prNum,
      head_sha: headSha,
      base_sha: prData?.baseRefOid ?? null,
      merge_base: prData?.baseRefOid ?? null,
      tasks: [],
      contract_hash: null,
      tier: spec.tier ?? 'high',
      severity_reasons: [],
      author: { harness: 'claude', provider: 'anthropic', source: 'stub' },
      reviewer: spec.verdict === 'unavailable' ? null : { harness: 'codex', provider: 'openai', model: 'stub', effort: null, profile: null },
      verdict: spec.verdict ?? 'accept',
      unavailable_reason: spec.verdict === 'unavailable' ? (spec.unavailable_reason ?? { code: 'no-eligible-reviewer', detail: 'stub unavailable' }) : null,
      summary: spec.summary ?? `stub seat ${spec.verdict ?? 'accept'}`,
      findings: spec.findings ?? (spec.verdict === 'reject' ? [{ id: 'SF-000000000001', severity: 'high', category: 'guard', file: 'guards/policy.mjs', line: 1, criterion: 'AC1', title: 'SECRET_SEAT_FINDING', detail: 'SECRET_SEAT_DETAIL', evidence: 'line 1' }] : []),
      caps: { max_budget_usd: 1, max_cost_share: 0.1, unit_cost_usd: null, effective_budget_usd: 1, timeout_seconds: 600, observed_cost_usd: null, elapsed_ms: 5 },
      recorded_at: new Date().toISOString(),
      hidden: true,
      holds_nothing: true,
    };
    writeFileSync(recPath, `${JSON.stringify(rec, null, 2)}\n`, { mode: 0o600 });
    chmodSync(recPath, 0o600);
  }
  console.log(JSON.stringify({ pr: prNum, head_sha: headSha, tier: spec.tier ?? 'high', status: 'recorded', cached: false, hidden: true, holds_nothing: true, record: recPath }));
  process.exit(0);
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
  const r = await gitRetry(a);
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
