// Build a decision at the authorized dispatch boundary. Routing input failures never veto the fixed launch.
import { reason } from '../child-reason.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../is-main.mjs';
import { readPlan, writePlan } from '../durable-plan-store.mjs';
import { writeAtomic } from '../../plugin/lib/state.mjs';
import { launchContext } from './launch-log.mjs';
import { gateGaps } from './modes.mjs';
import { storeGates } from './gates.mjs';

const HERE = fileURLToPath(import.meta.url);
export const INPUT_WAIT_MS = 5000;
export const unavailableDecision = detail => ({ outcome: 'unavailable', choice: null, reasons: [{ code: 'no-decision', detail }] });

/** "Let Orbit decide" only (a named provider is pinned): a launch that can apply the decision changes harness. Shadow and missing gates keep the original. */
export function dispatchHarness(context, provider, decision, gates) {
  if (context.config?.router?.policy && decision?.dispatch?.boundary === 'manual') return provider;
  const chosen = decision?.choice?.harness;
  if (context.mode !== 'automatic' || !['selected', 'reused'].includes(decision?.outcome) || !['claude', 'codex', 'mirror', 'antigravity'].includes(chosen)) return provider;
  return gateGaps(gates ?? storeGates(context.main, chosen), { surface: chosen }).length ? provider : chosen;
}

function run(args, { dir, env, timeout = INPUT_WAIT_MS }) {
  const r = spawnSync('orbit', args, { cwd: dir, env, encoding: 'utf8', timeout, killSignal: 'SIGKILL', detached: true, maxBuffer: 1024 * 1024 });
  if (r.error && r.pid) { try { process.kill(-r.pid, 'SIGKILL'); } catch { /* already gone */ } }
  if (r.error?.code === 'ETIMEDOUT') throw new Error('input pending: Router command exceeded the 5-second dispatch bound');
  if (r.error || r.status !== 0) throw new Error(`${args.slice(0, 2).join(' ')}: ${reason(r)}`);
}

/** A dispatch owns its minimal plan; an existing unrelated plan is never replaced or silently rebound. */
function bindingPlan({ dir, env, task, scope, step, steps }) {
  const writer = { provider: 'orbit', session_id: `dispatch-${scope.kind}-${scope.id}` };
  const at = { cwd: dir, home: env.HOME };
  let plan;
  try { plan = readPlan(at).plan; }
  catch (e) {
    if (e.code !== 'missing') throw e;
    plan = writePlan('create', { writer, reason: 'authorized dispatch prepares routing',
      goal: { text: `Dispatch ${scope.id}`, source: { kind: scope.kind, ref: scope.id } }, bindings: [scope],
      steps: steps ?? [{ id: step, text: `Execute ${task}`, status: 'in_progress' }] }, { ...at, expectedRevision: 0 }).plan;
  }
  if (!plan.bindings.some(b => b.kind === scope.kind && b.id === scope.id)) throw new Error('active plan has another binding; routing input was not applied');
  const selectedStep = plan.steps.find(s => s.id === step) ?? (scope.kind === 'task' ? plan.steps.find(s => s.id === plan.current_step) ?? plan.steps.find(s => s.status === 'in_progress') : null);
  if (!selectedStep) throw new Error('active plan has no dispatch step');
  if (!plan.attachments.some(a => a.writer.provider === writer.provider && a.writer.session_id === writer.session_id)) {
    plan = writePlan('attach', { writer, binding: scope, reason: 'authorized dispatch attaches its routing writer' }, { ...at, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
  }
  return { writer, plan, step: selectedStep.id };
}

/** Caller owns the task/run authorization. Files are private and unique unless BATCH supplies its run decision path. */
export function buildDecision({ dir, task, role = 'implement', boundary = 'manual', harness = null, output = null, offlineWorkspace = false,
  scope = { kind: 'task', id: task }, snapshot = null, step = 'dispatch', steps = null, requires = { tools: ['read', 'shell', 'edit'], permissions: ['workspace-write'] }, env = process.env, context = launchContext(dir) }) {
  if (context.mode === 'fixed' || !task || (context.config.router?.policy && boundary === 'manual')) return { decision: null, file: null };
  if (!context.config.router?.policy) requires = { tools: [], permissions: [] }; // preserve the legacy request contract
  let file = output, decision;
  try {
    const started = Date.now();
    const folder = realpathSync(mkdtempSync(join(tmpdir(), 'orbit-router-')));
    file ??= join(folder, 'decision.json');
    const input = join(folder, 'input.json'), dispatch = join(folder, 'dispatch.json');
    // Establish the writer before the request; it also tells the hold scan which BATCH claim is our own.
    const prepared = spawnSync(process.execPath, [HERE, 'prepare', JSON.stringify({ dir, task, scope, step, steps })],
      { cwd: dir, env, encoding: 'utf8', timeout: INPUT_WAIT_MS, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 });
    if (prepared.error?.code === 'ETIMEDOUT') throw new Error('input pending: plan preparation exceeded the 5-second dispatch bound');
    if (prepared.error || prepared.status !== 0) throw new Error(reason(prepared));
    const bound = JSON.parse(prepared.stdout);
    writeAtomic(dispatch, `${JSON.stringify({ writer: bound.writer, refs: { acceptance_ref: `${scope.kind}:${scope.id}`, policy_ref: 'router:project' }, ...(snapshot ? { snapshot } : {}), reason: 'authorized dispatch requests a decision' })}\n`);
    run(['router', 'request', task, '--role', role, '--out', input, '--dispatch', dispatch, '--ledger-cached', '--boundary', boundary,
      ...(offlineWorkspace ? ['--offline-workspace'] : []), ...(requires.tools ?? []).flatMap(t => ['--tool', t]), ...(requires.permissions ?? []).flatMap(p => ['--permission', p]),
      ...(scope.kind === 'run' ? ['--session', `batch:${scope.id}`] : []), ...(harness ? ['--harness', harness] : [])], { dir, env, timeout: Math.max(1, INPUT_WAIT_MS - (Date.now() - started)) + (context.config.router?.policy ? 6000 : 0) });
    run(['plan', 'route', '--plan', bound.plan.plan_id, '--step', bound.step, '--binding', `${scope.kind}:${scope.id}`, '--input', input, '--out', file], { dir, env });
    decision = JSON.parse(readFileSync(file, 'utf8'));
    if (!decision || !Array.isArray(decision.reasons) || !['selected', 'reused', 'refused', 'held', 'unsupported', 'command'].includes(decision.outcome)
      || (['selected', 'reused'].includes(decision.outcome) && !decision.choice?.harness)) throw new Error('route returned an invalid decision');
  } catch (e) {
    decision = unavailableDecision(e.message);
  }
  // Mark generated handoffs so a later taskless BATCH unit cannot inherit this unit's choice.
  decision.dispatch = { task, boundary };
  if (file) {
    try { writeAtomic(file, `${JSON.stringify(decision)}\n`); }
    catch { file = null; }
  }
  return { decision, file };
}

// BACKLOG's shell bridge: fixed prints nothing, otherwise a decision file. The row named the harness, so the
// decision is asked for within it (T-MWAIWJYTWT4N): it chooses the model and never another harness.
if (isMain(import.meta.url)) {
  const [dir, task, provider] = process.argv.slice(2);
  if (dir === 'prepare') {
    try {
      const { writer, plan, step } = bindingPlan({ ...JSON.parse(task), env: process.env });
      process.stdout.write(JSON.stringify({ writer, plan: { plan_id: plan.plan_id }, step }));
    } catch (e) { process.stderr.write(e.message); process.exitCode = 1; }
  } else try {
    const context = launchContext(resolve(dir));
    if (context.mode !== 'fixed' || context.reasons.length) {
      const built = buildDecision({ dir, task, context, harness: provider });
      process.stdout.write(`decision=${built.file ?? ''}\n`);
      if (built.decision && !built.file) process.stderr.write('router: no-decision: could not write the dispatch decision\n');
    }
  } catch (e) { process.stderr.write(`router: no-decision: ${e.message}\n`); }
}
