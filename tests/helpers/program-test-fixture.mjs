import './no-chain-env.mjs';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { spawnExited } from './child-status.mjs';
import path from 'node:path';
import { stringify, parse } from 'yaml';
import { makeProject } from './project.mjs';
import { withoutOrbitEnv } from './ops-fixture.mjs';
import { evaluateProgram } from '../../chain/program-model.mjs';
import { logProgram } from '../../chain/program.mjs';

const at = Date.parse('2026-10-07T10:00:00Z'), ts = new Date(at).toISOString();
const time = minutes => new Date(at + minutes * 60_000).toISOString();
const event = (event, fields = {}, minutes = -10) => ({ ts: time(minutes), event, session_id: null, ...fields });
const healthy = { at, memory: { level: 1 }, cpu_idle_pct: 90, gpu: { utilization_pct: 20 }, processes: { count: 10, limit: 1000 }, sessions: { count: 1, stale: 0, source: 'registry' }, github: { remaining: 90, limit: 100 }, claude: { windows: [] }, codex: { windows: [] }, ci: { queued: 0, in_progress: 0 } };
const plan = () => ({ limits: { budget_usd_per_agent: 1, ack_timeout_minutes: 10, hang_minutes: 45 }, engine: { model: 'claude-test' }, units: [1, 2].map(n => ({ id: `unit-${n}`, scope: { tasks: [], paths: [] } })) });
function context({ siblings = 1, stages = 2 } = {}) {
  const snapshot = { program_version: 1, program: 'fixture-program', title: 'Fixture', limits: { lanes: 8, budget_usd: 100, wall_clock_hours: 2, replan_cycles_per_stage: 3, replan_cooldown_units: 1, unattended_mints: 0, ask_usd_per_question: 0.5, supervisor_usd: 1, boundary_usd: 1 }, stages: Array.from({ length: stages }, (_, i) => ({ id: `stage-${i}`, title: `Stage ${i}`, lanes: Array.from({ length: siblings }, (_, j) => ({ plan: `plans/s${i}-l${j}/PLAN.md`, surfaces: [`s${i}-l${j}/**`], plan_snapshot: plan() })) })) };
  return { state: { snapshot, created_at: time(-30), terminal: null, stopping: null }, entries: [], runs: [], records: [], authorised: true, stopFile: false, hold: null };
}
const options = { at, isAlive: pid => pid === 123, readings: healthy };
const evaluate = (ctx, extra = {}) => evaluateProgram(ctx, { ...options, ...extra });
const next = (ctx, extra = {}) => evaluate(ctx, extra).decision;
function started(ctx, stage = 'stage-0') { ctx.entries.push(event('stage-start', { stage })); return ctx; }
function run(ctx, { stage = 'stage-0', lane = 0, live = false, starting = false, worker = false, reason = 'unit-cap', ends = [], minutes = -5 } = {}) {
  const id = `run-${ctx.runs.length + 1}`, attempt = randomUUID();
  const r = { run_id: id, stage, lane, plan: ctx.state.snapshot.stages.find(s => s.id === stage).lanes[lane].plan_snapshot, entries: [] };
  ctx.entries.push(event('run-starting', { stage, lane, run_id: id, attempt, first_unit: 1 }, minutes));
  if (!starting) {
    ctx.entries.push(event('run-started', { stage, lane, run_id: id, attempt, first_unit: 1, supervisor_pid: live ? 123 : 999, supervisor_session_id: 'supervisor' }, minutes));
    r.entries.push(event('supervisor-start', { run_id: id, first_unit: 1, session_id: 'supervisor' }, minutes));
  }
  if (worker) r.entries.push(event('agent-launched', { unit: 1, pid: 123, session_id: 'agent', budget_usd: 1 }, minutes));
  for (const [i, props] of ends.entries()) r.entries.push(event('unit-end', { unit: i + 1, session_id: 'agent', pr: 10 + i, merge_sha: 'merged', closed: [], routed: [], ...props }, minutes + 1));
  if (!live && !starting && !worker) {
    r.entries.push(event('supervisor-stop', { reason, cost_usd: 0.1 }, minutes + 2));
    ctx.entries.push(event('run-ended', { stage, lane, run_id: id, reason, units_done: ends.map((_, i) => i + 1), cost_usd: 0.1, cost_unknown: false, uncovered_launches: 0, throttled: 0 }, minutes + 2));
  }
  ctx.runs.push(r); return r;
}
const hold = fields => event('held', { id: randomUUID(), scope: 'program', reason: 'route', effective: 'now', detail: 'Fixture hold', ...fields });
const decision = (r, fields) => r.entries.push(event('decision', { context_id: 'fixture-program', question_id: null, freeze_id: null, text: 'Fixture decision', ...fields }, 0));
function replan(ctx, { outcome = 'attempted', stage = 'stage-0', attempt = randomUUID(), minutes = -1, override } = {}) {
  const e = event('replan', { attempt, outcome, reason: 'found-work-cap', stages: [stage], cycles: { [stage]: 1 }, ...(override ? { override } : {}) }, minutes);
  ctx.entries.push(e); return e;
}

function project(t) {
  const root = makeProject(); t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'test-home'); mkdirSync(home);
  const env = { ...Object.fromEntries(Object.entries(withoutOrbitEnv()).filter(([k]) => !k.startsWith('CHAIN_'))), HOME: home, CHAIN_REPO_ROOT: root, CHAIN_RUNS_DIR: path.join(root, 'runs'), CHAIN_PROGRAMS_DIR: path.join(root, 'programs') };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: root, env, encoding: 'utf8' });
  git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  const file = 'plans/fixture-program/PROGRAM.md', dir = path.join(root, 'programs', 'fixture-program');
  const opts = { root, dir, programsRoot: path.join(root, 'programs'), runRoot: path.join(root, 'runs'), base: 'origin/staging', records: [], readings: { at: Date.now() }, isAlive: () => false };
  const cli = (...args) => spawnExited(process.execPath, [path.resolve('chain/program.mjs'), ...args], { cwd: root, env, encoding: 'utf8' });
  const change = edit => {
    const text = readFileSync(path.join(root, file), 'utf8'), p = parse(text.split('---')[1]); edit(p);
    writeFileSync(path.join(root, file), `---\n${stringify(p)}---\n# Fixture program\n`);
    git('add', file); git('commit', '-qm', 'fixture replan'); git('update-ref', 'refs/remotes/origin/staging', 'HEAD');
  };
  const attempt = () => {
    const id = randomUUID(); logProgram('fixture-program', 'replan', { attempt: id, reason: 'tasks-left', outcome: 'attempted', stages: ['briefs'], cycles: { briefs: 1 } }, opts); return id;
  };
  return { root, dir, file, opts, cli, change, attempt, git, env };
}

function recordWorktree(f) {
  const worktree = path.join(f.root, 'records-worktree');
  f.git('worktree', 'add', '-b', 'program-records', worktree);
  return { worktree, report: path.join(worktree, 'plans/fixture-program/REPORT.md'),
    cli: () => spawnExited(process.execPath, [path.join(import.meta.dirname, '../../chain/program.mjs'), 'report', f.id],
      { cwd: worktree, env: f.env, encoding: 'utf8' }) };
}

function liveMember(f, session = 'super') {
  const r = f.member(), attempt = randomUUID();
  f.log('stage-start', { stage: 'engine' });
  f.log('run-starting', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1 });
  f.log('run-started', { attempt, stage: 'engine', lane: 0, run_id: r.runId, first_unit: 1, plan: r.ctx().run.plan, supervisor_pid: 1234, supervisor_session_id: session });
  r.append('supervisor-start', { session_id: session, first_unit: 1, run_id: r.runId });
  f.alive.add(1234);
  return r;
}

export { at, ts, time, event, healthy, plan, context, options, evaluate, next, started, run, hold, decision, replan, project, recordWorktree, liveMember };
