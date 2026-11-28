// Member launches publish their held supervisor in one state transaction. No interactive tab.
import { acquireActivation } from '../lib/update-gate.mjs';
import { existsSync, readFileSync, writeFileSync, copyFileSync, mkdtempSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { withLock } from '../plugin/lib/state.mjs';
import { acquireLaunchLock } from '../plugin/lib/launch-lock.mjs';
import { programDir, programsDir, loadProgram, appendProgramEvent, sha256 } from './program.mjs';
import { laneState, laneLimit, programBudget, laneHeadroom } from './program-model.mjs';
import { pidAlive, readLog, memberStop } from './run.mjs';
import { readMemory } from './headroom.mjs';
import { checkProgramClaims } from './program-claims.mjs';
import { heldProcess } from './held-process.mjs';
import { chainConfig, agentAllowance } from './plan-check.mjs';
import { claudeOnlySeatProblem } from './harnesses.mjs';
import { guardRefusal } from './playbook.mjs';
import { formatVerdict, spawnRunner, yoloVerdict, outsideProgramDrops } from './ready.mjs';
import { syncMain, standingGrantRecord, yoloGrantRecord, dropParagraph, inPlanParagraph } from './start.mjs';

const HERE = import.meta.dirname;
export function preflight({ sh, main, runs, planPath, runId }) {
  const r = sh(process.execPath, [path.join(HERE, 'ready.mjs'), planPath, runId, '--json'], { cwd: main, env: { CHAIN_REPO_ROOT: main, CHAIN_RUNS_DIR: runs } });
  try { return JSON.parse(r.stdout); }
  catch { throw new Error(`pre-flight failed: ${r.stderr || r.stdout}`); }
}

export function startMemberRun(...args) {
  const release = acquireActivation();
  try { return startMemberRunActivated(...args); } finally { release(); }
}

function startMemberRunActivated({ program, planPath, runId, firstUnit = null, main, runs,
  sh = spawnRunner, sync = syncMain, out = process.stdout, yoloOf = () => ({ yolo: false }),
  dir = programDir(program, programsDir(main)), check = preflight, launch = heldProcess,
  isAlive = pidAlive, at = () => Date.now(), lock = acquireLaunchLock, claims = checkProgramClaims, memory = readMemory } = {}) {
  const attempt = randomUUID(), session = randomUUID();
  const opts = () => ({ at: at(), isAlive, ownAttempt: attempt });
  const read = () => loadProgram(program, { dir, runRoot: runs });
  const stateLock = fn => withLock(path.join(dir, 'lock'), () => fn(read()));
  const say = s => out.write(`${s}\n`);
  let location, held, release, refused = false;
  const refuse = (code, detail) => {
    if (!refused && location) stateLock(ctx => {
      if (!ctx.state.terminal) appendProgramEvent(ctx, 'start-refused', { attempt, ...location, run_id: runId, ...(Number.isInteger(firstUnit) ? { first_unit: firstUnit } : {}), code, detail });
    });
    refused = true; held?.cancel(); say(`not started: ${code}: ${detail}`);
    return { fired: false, reason: code, attempt };
  };
  const eligibility = ctx => {
    if (!ctx.authorised) return { code: 'authorisation-missing', detail: 'no recorded program grant' };
    const gate = memberStop({ run: { program }, dir: path.join(runs, runId), programContext: ctx }, { ...opts(), program: ctx });
    if (gate) return { code: gate.split(':')[0], detail: gate };
    const stage = ctx.state.snapshot.stages.find(s => s.lanes.some(l => l.plan === planPath));
    if (!stage) return { code: 'plan-invalid', detail: 'plan is not a lane of this program' };
    location = { stage: stage.id, lane: stage.lanes.findIndex(l => l.plan === planPath) };
    const current = ctx.state.snapshot.stages.find(s => !ctx.entries.some(e => e.event === 'stage-end' && e.stage === s.id));
    if (current?.id !== stage.id || !ctx.entries.some(e => e.event === 'stage-start' && e.stage === stage.id)) return { code: 'plan-invalid', detail: 'stage is not the current started stage' };
    const lane = laneState(ctx, stage, location.lane, opts());
    if (!lane.startable || (firstUnit !== null && firstUnit !== lane.first_unit)) return { code: 'launch-failed', detail: 'lane is not eligible at its first open unit' };
    const occupied = stage.lanes.filter((_, i) => laneState(ctx, stage, i, opts()).occupied).length;
    if (occupied >= laneLimit(ctx.entries, ctx.state.snapshot.limits.lanes)) return { code: 'launch-failed', detail: 'lane admission limit reached' };
    const budget = programBudget(ctx, opts());
    if (budget.remaining < ctx.state.snapshot.limits.supervisor_usd + agentAllowance(lane.plan_snapshot)) return { code: 'budget', detail: 'remaining budget does not cover the minimum launch allowance' };
    firstUnit = lane.first_unit;
    return null;
  };
  try {
    const config = chainConfig(main);
    const seat = claudeOnlySeatProblem(config.supervisorModel ?? 'opus');
    if (seat) return refuse('launch-failed', `chain.supervisorModel ${seat}`);
    const initial = stateLock(ctx => {
      if (ctx.state.terminal) return { code: 'stop-file', detail: 'program is terminal' };
      const invalid = eligibility(ctx);
      if (invalid) return invalid;
      appendProgramEvent(ctx, 'run-starting', { attempt, ...location, run_id: runId, first_unit: firstUnit });
      return null;
    });
    if (initial) return refuse(initial.code, initial.detail);
    release = lock(runs);
    const synced = sync({ sh, main });
    if (synced.block.length) { const fault = synced.block.find(b => guardRefusal(b.detail)) ?? synced.block[0]; return refuse(fault.code, fault.detail); }
    const context = read();
    const baseline = context.state.snapshot.stages.find(s => s.id === location.stage).lanes[location.lane];
    const outsideTasks = context.entries.filter(e => e.event === 'task-dispatched-outside' && e.stage === location.stage).map(e => e.task);
    const verdict = outsideProgramDrops(check({ sh, main, runs, planPath, runId }), context.entries, location.stage, baseline.plan_snapshot);
    const facts = verdict.facts, yolo = yoloOf(main);
    const grantVerdict = yoloVerdict(verdict, facts, yolo);
    const file = path.join(runs, runId, 'run.json');
    const prior = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    const entries = prior ? readLog(path.dirname(file)) : [];
    const reusable = prior && prior.program === program && prior.plan === planPath && prior.first_unit === firstUnit && !existsSync(path.join(path.dirname(file), 'STOP')) && !entries.some(e => ['supervisor-start', 'agent-launched', 'freeze'].includes(e.event));
    const recordAdmission = (ctx, readings) => {
      const stage = ctx.state.snapshot.stages.find(s => s.id === location.stage);
      const lane = laneState(ctx, stage, location.lane, opts());
      const occupied = stage.lanes.filter((_, i) => laneState(ctx, stage, i, opts()).occupied).length;
      const headroom = laneHeadroom(ctx, lane, { at: at(), readings, thresholds: facts.headroom.thresholds, occupied });
      appendProgramEvent(ctx, 'admission', { ...location, ...headroom, readings,
        decision: headroom.codes.length ? 'hold' : 'admit', occupied, occupied_after: occupied + (headroom.codes.length ? 0 : 1),
        limit: laneLimit(ctx.entries, ctx.state.snapshot.limits.lanes) });
      return headroom;
    };
    const admission = facts.headroom?.readings ? stateLock(ctx => ctx.state.terminal ? null : recordAdmission(ctx, facts.headroom.readings)) : null;
    const memoryAllows = admission && !admission.codes.includes('headroom-memory');
    // The pre-flight judges one start with no occupancy, so the session hold comes from the admission alone.
    const sessionsHold = admission?.codes.includes('headroom-sessions')
      ? [{ code: 'headroom-sessions', detail: `admission held: ${facts.headroom.readings.sessions?.count} live Claude Code sessions with a lane already running` }] : [];
    const block = [...grantVerdict.block,
      ...verdict.warn.filter(w => w.code.startsWith('headroom-') && !['headroom-unknown', 'headroom-gpu'].includes(w.code)
        && !(w.code === 'headroom-memory' && memoryAllows)), ...sessionsHold];
    say(formatVerdict({ ...verdict, block }, { planPath, runId }));
    if (block.length) { const fault = block.find(b => guardRefusal(b.detail)) ?? block[0]; return refuse(fault.code, fault.detail); }
    const pending = verdict.warn.find(w => w.code === 'base-pending');
    if (pending) return refuse(pending.code, pending.detail);
    if (baseline.plan_sha256 && sha256(readFileSync(path.resolve(main, planPath), 'utf8')) !== baseline.plan_sha256) return refuse('plan-invalid', 'landed plan changed from the program baseline; rebase an unstarted stage or supersede a started one');
    const claim = claims({ main, runs, runId, lane: baseline, firstUnit, verdict, sh, outsideTasks });
    if (claim) return refuse(claim.code, claim.detail);
    if (prior && !reusable) return refuse('launch-failed', 'run id belongs to an already used or different run');
    if (grantVerdict.limit) return refuse(grantVerdict.limit.code, grantVerdict.limit.detail);
    const env = { CHAIN_REPO_ROOT: main, CHAIN_RUNS_DIR: runs, CHAIN_PROGRAMS_DIR: path.dirname(dir) };
    if (!prior) {
      const args = [path.join(HERE, 'run.mjs'), 'init', facts.planPath, runId, '--first-unit', String(firstUnit), '--program', program];
      const kept = verdict.warn.filter(w => w.code === 'in-plan-dependency');
      if (verdict.drop.length || kept.length) {
        const body = path.join(mkdtempSync(path.join(tmpdir(), 'chain-start-')), 'drops.md');
        writeFileSync(body, [verdict.drop.length && dropParagraph(verdict.drop), kept.length && inPlanParagraph(kept)].filter(Boolean).join('\n\n'));
        args.push('--body-file', body);
      }
      const init = sh(process.execPath, args, { cwd: main, env });
      if (init.code !== 0) return refuse('launch-failed', `run init failed: ${init.stderr || init.stdout}`);
    }
    const grant = path.join(runs, runId, 'authorisation.md');
    if (!existsSync(grant)) {
      if (facts.authorisation.plan) copyFileSync(facts.authorisation.plan, grant);
      else if (yolo.yolo) writeFileSync(grant, yoloGrantRecord({ runId, planPath, migrations: yolo.migrations, since: yolo.since }));
      else if (facts.authorisation.standing) writeFileSync(grant, standingGrantRecord({ runId, planPath, text: readFileSync(facts.authorisation.standing, 'utf8') }));
    }
    if (!existsSync(grant)) return refuse('authorisation-missing', 'member run has no authorisation.md');
    const ctx = read(), limits = ctx.state.snapshot.limits;
    const args = ['-p', '--session-id', session, '--model', config.supervisorModel ?? 'opus', '--permission-mode', 'bypassPermissions', '--dangerously-skip-permissions',
      '--max-budget-usd', String(limits.supervisor_usd), `You are the supervisor of batch run \`${runId}\`, a member of program \`${program}\`. Read \`${facts.plan.supervisorBrief ?? config.briefs.supervisor}\` and follow it. You never do unit work.`];
    held = launch({ args, cwd: main, dir: path.join(runs, runId), log: path.join(runs, runId, `supervisor-${session}.log`),
      env: { ...env, CI: 'true', ORBIT_HEADLESS: '1', CHAIN_PROVIDER: 'claude', CHAIN_SESSION_FILE: '', CHAIN_SESSION_ID: session, CHAIN_RUN_ID: runId, ORBIT_HOME: path.dirname(HERE),
        PATH: `${path.join(HERE, '..', 'bin')}${path.delimiter}${process.env.PATH}` } });
    // Observe before the state lock; the held process still cannot run a model.
    const publicationReadings = facts.headroom?.readings ? { ...facts.headroom.readings, memory: memory(), at: at() } : null;
    return stateLock(fresh => {
      let invalid = eligibility(fresh);
      // Claims and init can take longer than grace. Observe memory again before releasing any model.
      if (!invalid && publicationReadings) {
        const headroom = recordAdmission(fresh, publicationReadings);
        if (headroom.codes.includes('headroom-memory')) invalid = { code: 'headroom-memory', detail: 'memory admission held at supervisor publication' };
      }
      if (invalid) {
        appendProgramEvent(fresh, 'start-refused', { attempt, ...location, run_id: runId, first_unit: firstUnit, ...invalid });
        refused = true; held.cancel(); say(`not started: ${invalid.code}: ${invalid.detail}`);
        return { fired: false, reason: invalid.code, attempt };
      }
      appendProgramEvent(fresh, 'run-started', { attempt, ...location, run_id: runId, plan: planPath, first_unit: firstUnit, supervisor_pid: held.pid, supervisor_session_id: session });
      held.release();
      say(`headless supervisor started: pid=${held.pid} session=${session}`);
      return { fired: true, runId, smoke: false, attempt, pid: held.pid, session_id: session };
    });
  } catch (e) { return refuse('launch-failed', e.message); }
  finally { release?.(); }
}
