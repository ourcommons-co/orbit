// Persisted child dispatches. A parent grant is created only by an authorized routed launcher.
import { readPlan, writePlan } from '../durable-plan-store.mjs';
import { plainData } from '../durable-plan.mjs';
import { buildIdentity } from './build-identity.mjs';
import { assignmentRecord } from './assignments.mjs';
import { readAttempts, recoveryDecision, beginAttempt, completeAttempt } from './attempts.mjs';
import { freezeAcceptance, verifyCompletion } from './completion.mjs';
import { stageRoute, stageReceipt } from '../durable-plan-dispatch.mjs';
import { isMain } from '../is-main.mjs';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { privateRouterDir } from './gates.mjs';
import { readStore } from './grants.mjs';
import { readActivation, activationGates } from './activation.mjs';
import { gateGaps } from './modes.mjs';
import { route } from './controller.mjs';
import { practicalInput } from './practical.mjs';
import { practicalPredictor } from './policy.mjs';
import { tupleHash, launchGuard, validFallback } from './fallback.mjs';
import { failurePacket } from './supervisor.mjs';
import { boundaryCheck } from './eligibility.mjs';
import { Allowance } from './reservations.mjs';
import { assertWriter, patchHash, writerBase } from './child-writer.mjs';
import { DispatchController } from './dispatch-keys.mjs';
import { VERSION_TIMEOUT_MS, versionTimedOut, versionTimeoutDetail } from '../harness-version.mjs';
import { POLICY_VERSION, agentAlias } from './profiles.mjs';
import { ASSIGNMENT_FLAG, launchReceipt, observedClaude } from './launch.mjs';
import { evaluate, contractHash } from './acceptance.mjs';
import { launchContext, logLaunch, logLaunchEnd } from './launch-log.mjs';
import { admitPaidLaunch } from './unattended.mjs';
import { settlePaid } from './budget.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const processBirth = pid => {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  const r = spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', timeout: 1500 });
  return r.status === 0 ? r.stdout.trim() || null : null;
};
const keyOk = key => typeof key === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(key);
const held = (code, detail) => ({ outcome: 'held', choice: null, reasons: [{ code, detail }] });
export const childBrief = spec => `${spec.summary}\n\nDeclared scope: ${JSON.stringify(spec.scope)}\nAcceptance contract: ${JSON.stringify(spec.acceptance)}\nUse only the granted tools and permissions. Your report is evidence, not independent acceptance.`;

/**
 * The section a routed parent's brief ends with: that it may hand read-only sub-work to Router children, and how.
 * `harness` is the parent's; only a Claude parent has the native route, and `native: false` leaves it out (an
 * interactive session, until its guard can pass ordinary subagents through). `limit` is its grant's child count;
 * `background` names how a background session's commands find the grant, which its environment does not carry.
 */
export function delegationBrief({ harness, limit = 2, native = harness === 'claude', passthrough = false, background = false }) {
  return ['', '## Delegating read-only sub-work', '',
    background ? `This background session is a Router parent (\`orbit router child\` finds its grant by this session): it may hand up to ${limit} bounded, read-only pieces of`
      : `This launch is a Router parent (\`ORBIT_ROUTER_PARENT\` is set): it may hand up to ${limit} bounded, read-only pieces of`,
    'work, one at a time, to cheaper models the Router chooses. Delegate reading you would otherwise do yourself:',
    'extracting or summarising named files, or investigating a question over named paths. Keep the edit, and anything',
    'you must judge, for yourself.', '',
    '1. `orbit router child template > child.json`, then fill `key`, `role` (investigate, extract or summarize),',
    '   `summary` (the exact bounded task), `scope` (relative paths) and `acceptance`. Keep `readOnly: true`. Never name a',
    '   model, effort or budget: the Router chooses within the grant.',
    '2. `orbit router child run --input child.json` launches a managed child and prints its final message, receipt',
    '   and acceptance verdict. Exit 0: its acceptance checks passed. Exit 3: held (no checkable acceptance, a refusal',
    '   or an unsupported route); read the reasons, and treat any message it printed as unverified.',
    ...(native && harness === 'claude' ? [
      '3. Native, Claude only: set `mechanism: native` (`orbit router child template --mechanism native`), run',
      '   `orbit router child request --input child.json`, then call the Agent tool with the description',
      ...(passthrough ? [
        '   `orbit-child:<key>` and the contract\'s `summary` as the prompt, exactly. Your other Agent calls are not',
        '   affected.', ...(background ? ['   In a background session the Agent call returns at once: wait for the child\'s completion notice',
          '   before you request the next child, which is refused while this one holds the slot.'] : [])] : [
        '   `orbit-child:<key>` and the contract\'s `summary` as the prompt, exactly. While this launch is routed, any other',
        '   Agent call is denied.'])] : []),
    '', 'A child\'s answer is evidence, not a verdict: check it before you rely on it.', ''].join('\n');
}
const testFiles = command => /^node --test (tests\/[A-Za-z0-9_./-]+\.test\.mjs)(?: (tests\/[A-Za-z0-9_./-]+\.test\.mjs))*$/.test(command ?? '')
  && !command.includes('..') ? command.split(' ').slice(2) : [];
const checkDigest = (dir, command) => {
  try { const files = testFiles(command); return files.length ? hash(files.map(file => [file, readFileSync(join(dir, file), 'utf8')])) : null; }
  catch { return null; }
};
export function readParent(file) {
  const p = JSON.parse(readFileSync(file, 'utf8'));
  if (p.version !== 1 || !p.id || !p.main || !p.dir || !p.children || !p.grant || !p.allowance) throw new Error('invalid child parent record');
  return p;
}
function change(file, fn) {
  return withLock(`${file}.lock`, () => {
    const p = readParent(file), result = fn(p);
    writeAtomic(file, `${JSON.stringify(p, null, 2)}\n`); return result;
  });
}

/**
 * Caps are conservative subsets of the launch's grant, never permissions inferred from task prose. A `background`
 * parent (a `claude --bg` task session) has no owner process: the job Claude Code's daemon keeps for the session owns
 * it once bindJob has recorded which one (docs/ROUTER.md, "Launch sites").
 */
export function registerParent({ main, dir, id, choice, readOnly = false, writableChildren = !readOnly, activation, ownerPid = process.pid, background = false, depth = 0, maxChildren = 2, concurrency = 1, env = process.env, now = Date.now() }) {
  if (!activation || activation.policy !== POLICY_VERSION || !keyOk(id)) throw new Error('routed parent requires an activation and launch identity');
  if (!Number.isInteger(depth) || depth < 0 || depth >= 2 || !Number.isInteger(maxChildren) || maxChildren < 1 || maxChildren > 2 || concurrency !== 1) throw new Error('invalid parent child caps');
  const parents = parentsDir(main);
  const file = join(parents, `${id}.json`);
  const grant = { version: 1, limit: maxChildren, unit: 'children', writable: !readOnly && writableChildren, reference: activation.reference };
  const owner = background ? { owner_pid: null, owner_start: null, background: true, owner_job: null, registered_at: new Date(now).toISOString() }
    : { owner_pid: ownerPid, owner_start: processBirth(ownerPid) };
  const state = { version: 1, id, main, dir: resolve(dir), choice, status: 'active', depth, readOnly, concurrency,
    grant, activation_hash: hash(activation), ...owner, expires_at: activation.expires_at, children: {}, controller: new DispatchController().save(), allowance: new Allowance(grant).save() };
  if (background) sweepParents(main, { env, now });
  return withLock(`${file}.lock`, () => {
    try { readParent(file); throw new Error('parent identity already registered'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    writeAtomic(file, `${JSON.stringify(state, null, 2)}\n`); return file;
  });
}
const parentsDir = main => {
  const dir = join(privateRouterDir(main), 'parents');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
};
/** Where a background parent's assignment lives: beside its record in the main checkout, not in the temp folder. */
export const backgroundAssignmentFile = (main, id) => join(parentsDir(main), `${id}.assignment.json`);
export const attachParent = (file, pid) => change(file, p => {
  if (!Number.isInteger(pid) || pid <= 0 || p.status !== 'active' || p.owner_pid !== null || p.background) throw new Error('parent owner cannot be replaced');
  process.kill(pid, 0);
  const birth = processBirth(pid);
  if (!birth) throw new Error('parent process identity unavailable');
  p.owner_pid = pid; p.owner_start = birth;
});

// Claude Code keeps each background session's job at ~/.claude/jobs/<short id>/state.json (the folder _agent_jobs in
// ops/agents.zsh reads): its sessionId, and respawnFlags, the launch's flags a daemon process resumes it from. The
// folder outlives an idle or finished process and the daemon's respawns; `claude rm` deletes it.
const jobsDir = env => join(env.HOME || homedir(), '.claude', 'jobs');
function readJob(env, id) {
  if (!keyOk(id)) return null;
  try { const j = JSON.parse(readFileSync(join(jobsDir(env), id, 'state.json'), 'utf8')); return j && typeof j === 'object' ? j : null; }
  catch { return null; }
}
/** True when a job's saved flags carry a hook that names `assignment` with the guard's own --assignment argument. */
function namesAssignment(flags, assignment) {
  if (!Array.isArray(flags)) return false;
  return flags.some((f, i) => flags[i - 1] === '--settings' && (() => {
    try {
      return Object.values(JSON.parse(f).hooks ?? {}).flat().flatMap(m => m?.hooks ?? []).some(h => Array.isArray(h?.args)
        && h.args.some((a, k) => a === ASSIGNMENT_FLAG && h.args[k + 1] === assignment));
    } catch { return false; }
  })());
}
const jobAlive = (p, env) => Boolean(p.owner_job) && readJob(env, p.owner_job.id)?.sessionId === p.owner_job.session;

/**
 * Bind a background parent to the job its launch started: the one job whose saved flags name this parent's
 * assignment file (unique to the launch). The wrapper calls it once `claude --bg` has returned; no hook claims a parent,
 * so a copy or fork of the session started later cannot take it. Throws when no single job matches.
 */
export function bindJob(file, assignment, { env = process.env } = {}) {
  let ids = [];
  try { ids = readdirSync(jobsDir(env)); } catch { /* no jobs folder: nothing matches */ }
  const jobs = ids.map(id => [id, readJob(env, id)]).filter(([, j]) => typeof j?.sessionId === 'string' && namesAssignment(j.respawnFlags, assignment));
  if (jobs.length !== 1) throw new Error(`${jobs.length ? 'more than one' : 'no'} background job names this launch's assignment`);
  const [[id, job]] = jobs;
  return change(file, p => {
    if (!p.background || p.status !== 'active' || p.owner_job) throw new Error('parent owner cannot be replaced');
    p.owner_job = { id, session: job.sessionId };
    return p.owner_job;
  });
}

function parentAlive(p, env) {
  if (p.background) return jobAlive(p, env);
  if (!Number.isInteger(p.owner_pid) || p.owner_pid <= 0) return false;
  try { process.kill(p.owner_pid, 0); return Boolean(p.owner_start) && processBirth(p.owner_pid) === p.owner_start; } catch { return false; }
}
/** The parent `session` may act for: a background parent's own job session. Another session, or none, gets nothing. */
export const ownsParent = (p, session) => !p.background || (Boolean(session) && p.owner_job?.session === session);
export const revokeParent = file => change(file, p => { p.status = 'revoked'; return p.status; });

// A launch whose wrapper died before it could bind its job has nothing to own it; after this long it never will.
const UNBOUND_MS = 10 * 60_000;
/**
 * Revoke every background parent that has ended for good: its job folder is gone (`claude rm`) or names another session,
 * it was never bound, or its activation expired. Registration and the session lookup run it, so a removed job's grant
 * does not outlive the next background launch or child request in the project. Returns the files it revoked.
 */
export function sweepParents(main, { env = process.env, now = Date.now() } = {}) {
  const dir = parentsDir(main), revoked = [];
  for (const name of readdirSync(dir).filter(n => /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.json$/.test(n) && !n.endsWith('.assignment.json'))) {
    const file = join(dir, name);
    let p; try { p = readParent(file); } catch { continue; }
    if (!p.background || p.status !== 'active') continue;
    const ended = !(Date.parse(p.expires_at) > now) || (p.owner_job ? !jobAlive(p, env) : !(Date.parse(p.registered_at) + UNBOUND_MS > now));
    if (ended) { try { revokeParent(file); revoked.push(file); } catch { /* changed under us: the next sweep sees it */ } }
  }
  return revoked;
}
/**
 * The parent file of the background session `session` in project `main`, or null: how `orbit router child` finds its
 * grant in a daemon-hosted process, which has none of the launch's environment (CLAUDE_CODE_SESSION_ID is Claude Code's
 * own). The lookup grants nothing: the record's job, activation and allowance still decide each child.
 */
export function findSessionParent(main, session, { env = process.env, now = Date.now() } = {}) {
  if (!main || typeof session !== 'string' || !session) return null;
  sweepParents(main, { env, now });
  const dir = parentsDir(main);
  const found = readdirSync(dir).filter(n => n.endsWith('.json') && !n.endsWith('.assignment.json')).map(n => join(dir, n)).filter(file => {
    try { const p = readParent(file); return p.background && p.status === 'active' && p.owner_job?.session === session && jobAlive(p, env); }
    catch { return false; }
  });
  return found.length === 1 ? found[0] : null;
}

function stalePredecessor(p, controller, dependencies, env) {
  for (const key of dependencies) {
    const c = p.children[key], ref = c.decision.plan;
    const plan = readPlan({ cwd: p.dir, home: env.HOME, planId: ref.plan_id }).plan;
    const step = plan.steps.find(s => s.id === ref.step_id);
    const assignment = plan.extensions.routing.assignments.filter(a => a.step_id === ref.step_id).at(-1);
    const released = controller.state.released[key];
    if (c.patch) {
      try { if (patchHash(c.patch) !== c.patch_hash) return key; }
      catch { return key; }
    }
    if (c.spec.mechanism === 'managed' && existsSync(join(privateRouterDir(p.main), 'holds', `${p.id}-${c.dispatch_key}.json`))) return key;
    if (plan.lifecycle === 'retired' || !step || step.status === 'deleted' || step.semantic_revision !== assignment?.step_revision
      || !controller.release(key, released, { inputRevision: c.input_revision,
        assignmentRevision: assignment?.decision_revision, receiptHash: hash(c.receipt) }).released) return key;
  }
  return null;
}

// Each child gets its own durable stage, under the explicit parent run binding. Existing steps remain intact.
function childStage(p, spec, input, env) {
  const at = { cwd: p.dir, home: env.HOME }, scope = { kind: 'run', id: p.id };
  const writer = { provider: 'orbit', session_id: `children-${p.id}` };
  const stepId = `child-${hash([p.id, spec.key]).slice(0, 24)}`;
  let plan;
  try { plan = readPlan(at).plan; }
  catch (e) {
    if (e.code !== 'missing') throw e;
    plan = writePlan('create', { writer, reason: 'authorized parent records child work',
      goal: { text: `Children of ${p.id}`, source: { kind: 'run', ref: p.id } }, bindings: [scope], steps: [] }, { ...at, expectedRevision: 0 }).plan;
  }
  if (!plan.attachments.some(a => a.writer.session_id === writer.session_id && a.writer.provider === writer.provider)) {
    plan = writePlan('attach', { writer, reason: 'authorized parent attaches child dispatch', binding: scope },
      { ...at, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
  }
  if (!plan.steps.some(s => s.id === stepId)) {
    plan = writePlan('update', { writer, reason: 'record the frozen child requirements', steps: [
      ...plan.steps.filter(s => s.status !== 'deleted').map(({ semantic_revision, ...s }) => s),
      { id: stepId, text: spec.summary, status: 'pending', requirements_ref: input.request.requirements_ref }
    ] }, { ...at, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
  }
  const refs = { acceptance_ref: input.request.requirements_ref, policy_ref: POLICY_VERSION };
  const decision = stageRoute({ ...at, planId: plan.plan_id, stepId, scope, writer, ...input, refs }).decision;
  if (decision.choice || !['binding-invalid', 'capable-profile-unavailable', 'no-eligible-candidate'].some(code => decision.reasons.some(r => r.code === code))) return decision;
  // A missing profile never grants an arbitrary replacement. Revalidate a recorded fallback through the controller.
  for (const fallback of input.ctx.fallbacks ?? []) {
    if (!validFallback(fallback, input.request, input.ctx).valid) continue;
    const config = input.ctx.candidates.find(c => c.harness === fallback.harness && c.model === fallback.model
      && (c.effort ?? null) === (fallback.effort ?? null));
    if (!config) continue;
    const replacement = route({ ...input.request, binding: config }, input.ctx);
    if (replacement.outcome !== 'reused') continue;
    plan = readPlan({ ...at, planId: plan.plan_id }).plan;
    const step = plan.steps.find(s => s.id === stepId);
    const assignment = assignmentRecord(replacement, step, { stepId, scope, role: spec.role, refs });
    plan = writePlan('revise', { writer, reason: 'record a still-qualified child fallback', assignments: [assignment] },
      { ...at, planId: plan.plan_id, expectedRevision: plan.revision }).plan;
    return { ...replacement, source: 'fallback', fallback,
      reasons: [...decision.reasons, { code: 'fallback-used', detail: `recorded fallback ${fallback.id ?? fallback.authority} is still qualified` }],
      plan: { plan_id: plan.plan_id, worktree: plan.identity.worktree, step_id: stepId,
        decision_revision: plan.extensions.routing.assignments.at(-1).decision_revision, binding: scope, writer } };
  }
  return { ...decision, outcome: 'held', reasons: [...decision.reasons,
    { code: 'no-authorized-fallback', detail: 'no recorded, available and still-qualified fallback covers this child' }] };
}

/** A contract starting point, with no routing authority or configuration overrides. */
export function childTemplate(mechanism = 'managed') {
  if (!['managed', 'native'].includes(mechanism)) throw new Error('child template --mechanism must be managed or native');
  return { key: '<key>', mechanism, harness: mechanism === 'managed' ? 'codex' : 'claude', role: 'review',
    summary: '<bounded task and expected answer>', readOnly: true, scope: ['<relative path>'],
    acceptance: [{ id: 'AC1', text: '<independently verifiable outcome>',
      check: { command: 'node --test tests/<existing-check>.test.mjs', expected_exit: 0 } }] };
}

/** No model, effort, budget or permission can be selected by the child itself. */
function validateChildSpec(spec) {
  if (!keyOk(spec?.key) || !['native', 'managed'].includes(spec.mechanism) || !['claude', 'codex', 'mirror'].includes(spec.harness)
    || !['implement', 'review', 'investigate', 'extract', 'summarize'].includes(spec.role)
    || typeof spec.summary !== 'string' || !spec.summary.trim() || spec.summary.length > 6000
    || typeof spec.readOnly !== 'boolean'
    || !Array.isArray(spec.acceptance) || spec.acceptance.length > 12
    || !spec.acceptance.every(c => keyOk(c?.id) && typeof c.text === 'string' && c.text.length > 0 && c.text.length <= 2000)
    || new Set(spec.acceptance.map(c => c.id)).size !== spec.acceptance.length
    || !Array.isArray(spec.scope) || !spec.scope.length || spec.scope.length > 64
    || !spec.scope.every(p => typeof p === 'string' && p.length > 0 && p.length <= 1024 && !p.startsWith('/') && !p.split('/').includes('..'))
    || ['model', 'effort', 'provider', 'budget', 'grant'].some(k => Object.hasOwn(spec, k))) throw new Error('invalid child request contract');
  if (spec.requirements_ref !== undefined) {
    plainData({ request: { requirements_ref: spec.requirements_ref } });
    if (typeof spec.requirements_ref !== 'string' || !spec.requirements_ref.trim() || spec.requirements_ref.length > 1024) {
      throw new Error('request.requirements_ref: expected nonempty text of at most 1024 characters');
    }
  }
}

/** Child handoff, in the same versioned request/context shape as unattended root work. */
export function childRouteInput(file, spec, { env = process.env, now = Date.now(), probe = spawnSync, versionTimeout = VERSION_TIMEOUT_MS } = {}) {
  validateChildSpec(spec);
  const parent = readParent(file), activation = readActivation(parent.main, { env, now });
  if (!activation || hash(activation) !== parent.activation_hash) throw new Error('parent activation is absent, expired or changed');
  const build = probe(spec.harness, ['--version'], { env, encoding: 'utf8', timeout: versionTimeout, maxBuffer: 8192 });
  const observedBuild = !build.error && build.status === 0 ? buildIdentity(build.stdout, spec.harness) : null;
  const buildStatus = observedBuild ? 'read' : versionTimedOut(build) ? 'timeout' : 'unknown';
  const recorded = existsSync(join(parent.main, '.orbit/router/boundary-qualifications.json')) ? readStore(parent.main, 'boundaryQualifications') : [];
  const fallbacks = existsSync(join(parent.main, '.orbit/router/fallbacks.json')) ? readStore(parent.main, 'fallbacks') : [];
  const input = practicalInput({ request: { run: { id: `${parent.id}:${spec.key}`, authorized: true }, caller: { authorized: true, session: parent.id },
    role: spec.role, boundary: 'child', child: { harness: spec.harness, mechanism: spec.mechanism, parent: parent.id },
    requirements_ref: spec.requirements_ref ?? `child:${parent.id}:${spec.key}`, declared: spec.declared ?? {},
    requires: { tools: ['read', ...(spec.readOnly ? [] : ['shell', 'edit'])], permissions: [spec.readOnly ? 'read-only' : 'workspace-write'] } },
    ctx: { holds: [], now, builds: { [spec.harness]: observedBuild }, boundaryQualifications: recorded, fallbacks },
    sources: { builds: { status: buildStatus, harness: spec.harness, build: observedBuild, ...(buildStatus === 'timeout' ? { detail: versionTimeoutDetail(spec.harness, versionTimeout) } : {}) },
      boundaryQualifications: { status: 'read', count: recorded.length + activation.grants.boundaryQualifications.length } } },
  { main: parent.main, env, now, advice: false, task: { title: spec.summary, acceptance_criteria: spec.acceptance },
    context: { role: spec.role, scope: spec.scope, readOnly: spec.readOnly, gitWorktree: true,
      complexity: spec.complexity, operation: ['extract', 'summarize'].includes(spec.role) ? spec.role : null } });
  input.ctx.candidates = input.ctx.candidates.filter(c => c.harness === spec.harness);
  delete input.ctx.predictor; // Reconstructed by stageRoute; functions cannot cross the command handoff.
  return input;
}

export function childRequest(file, spec, options = {}) {
  const parent = readParent(file);
  if (launchContext(parent.dir).mode === 'fixed') return { outcome: 'fixed', choice: null, reasons: [{ code: 'router-fixed', detail: 'fixed mode leaves child selection unchanged' }] };
  const decision = decideChildRequest(file, spec, options);
  if (decision.choice || decision.outcome === 'unsupported') return decision;
  return change(file, p => {
    const packet = failurePacket({ work: spec.key, parent: p.id, status: 'held', scope: 'child',
      failure: decision.reasons[0], exclusions: (decision.excluded ?? []).flatMap(e => e.reasons.map(r => r.detail)),
      recommendation: 'restore the missing authority, input or qualified capacity before requesting this child again',
      missing: decision.reasons.map(r => r.detail).join('; ') });
    p.holds ??= {};
    p.holds[spec.key] = { decision, packet };
    return { ...decision, hold: packet };
  });
}

/** A claim on a parent's slot is live while its process runs; a claim whose pid ended, or names a different process
 * now, is stale. Without a readable process start the pid alone decides, so a live claim is never taken over. */
const claimLive = c => {
  try { process.kill(c.pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
  if (!c.start) return true;
  const birth = processBirth(c.pid);
  return birth === null || birth === c.start;
};
/** Remove claim `token` from parent `p` (and an emptied claims record); returns the claim it removed, if any. */
function dropClaim(p, token) {
  const claim = token ? p.claims?.[token] : undefined;
  if (claim) delete p.claims[token];
  if (p.claims && !Object.keys(p.claims).length) delete p.claims;
  return claim;
}

function decideChildRequest(file, spec, { env = process.env, now = Date.now(), probe = spawnSync, reconcileOnly = false } = {}) {
  validateChildSpec(spec);
  const parent = readParent(file), activation = readActivation(parent.main, { env, now });
  if (!activation || hash(activation) !== parent.activation_hash) return held('parent-grant-unavailable', 'parent activation is absent, expired or changed');
  const input = childRouteInput(file, spec, { env, now, probe });
  // A probe killed at its bound read no build, which is not an unqualified one: hold the child and say why.
  if (input.sources.builds.status === 'timeout') return held('child-build-timeout', input.sources.builds.detail);
  input.ctx.predictor = practicalPredictor(input.request.work);
  const boundary = boundaryCheck(input.request, input.ctx);
  if (boundary.coverage === 'unsupported') return { outcome: 'unsupported', coverage: 'unsupported', choice: null, reasons: boundary.reasons };
  if (spec.mechanism === 'native' && (spec.harness !== 'claude' || parent.choice.harness !== 'claude')) return held('child-mechanism', 'only the Claude native boundary is supported');
  // The native boundary is qualified for read-only children, which run as READ_ONLY_AGENT: never wider than any parent.
  if (spec.mechanism === 'native' && spec.readOnly !== true) return held('child-permission-boundary', 'only read-only native children are qualified');
  if (!spec.readOnly && (parent.readOnly !== false || parent.grant.writable !== true || spec.harness !== 'codex'
    || !activation.grants.boundaryQualifications.some(q => q.harness === 'codex' && q.mechanism === 'managed'
      && q.build === input.ctx.builds.codex && q.status === 'qualified' && q.writable === true && q.reference))) {
    return held('child-writer-held', 'a managed writer requires a writable parent and a build-qualified isolated Codex writer');
  }
  // The parent lock is held only for the two short steps around discovery, never across it: a competing request waits
  // milliseconds for the lock, finds this request's claim on the slot and gets its child-concurrency answer, where it
  // used to wait out the lock's bound behind discovery and fail with `state lock busy` (BF-MX4E94DI6T9O).
  const token = `${process.pid}-${randomBytes(8).toString('hex')}`, start = processBirth(process.pid);
  const claimed = change(file, p => {
    for (const [t, c] of Object.entries(p.claims ?? {})) if (!claimLive(c)) delete p.claims[t];
    const admitted = admitChild(p, spec, { env, now, reconcileOnly, token });
    if (admitted.answer) { dropClaim(p, null); return admitted; }
    (p.claims ??= {})[token] = { key: spec.key, pid: process.pid, start, at: new Date().toISOString() };
    return { ...admitted, parent: structuredClone(p), basis: hash([admitted.previous ?? null, p.controller]) };
  });
  if (claimed.answer) return claimed.answer;
  let settled = false;
  try {
    const found = discoverChild(claimed.parent, spec, input, activation, claimed, { env, now });
    const result = change(file, p => {
      const mine = dropClaim(p, token);
      if (found.answer) return found.answer;
      if (!mine) return held('child-concurrency', 'this request no longer holds its claim on the parent slot');
      const admitted = admitChild(p, spec, { env, now, reconcileOnly, token });
      if (admitted.answer) return admitted.answer;
      if (hash([p.children[spec.key] ?? null, p.controller]) !== claimed.basis) return held('child-state-changed', 'the parent record changed while this child was routed; request it again');
      const { fingerprint, previous, controller } = claimed, { decision, artifact } = found;
      const reservationKey = previous ? `${spec.key}-recovery` : spec.key;
      const allowance = new Allowance(p.grant, p.allowance), reserved = allowance.reserve(reservationKey, 1);
      if (reserved.status !== 'reserved') return held('child-allowance', reserved.reasons[0]?.detail ?? 'child allowance exhausted');
      decision.characterization = input.request.work;
      decision.role = spec.role;
      decision.child = { parent: p.id, key: spec.key, requirements_ref: input.request.requirements_ref, tuple_hash: tupleHash(decision.choice), reservation: reservationKey };
      const guarded = launchGuard(decision, { ...input.ctx, request: input.request, fallback: decision.fallback,
        recorded: { tuple_hash: decision.child.tuple_hash, source: decision.source ?? 'router' }, now });
      if (!guarded.launch) return { ...held('child-launch-guard', 'the recorded child decision failed validation'), reasons: guarded.reasons };
      controller.register(reservationKey, { parent: { id: p.id, active: true }, decision });
      const contract = { id: `child:${p.id}:${spec.key}`, version: 1, owner: 'orbit-controller',
        behaviors: spec.acceptance.map(c => c.text), required_evidence: spec.acceptance.length ? spec.acceptance.map(c => c.id) : ['acceptance-not-specified'] };
      const check_digests = Object.fromEntries(spec.acceptance.map(c => [c.id, checkDigest(p.dir, c.check?.command)]));
      p.children[spec.key] = { fingerprint, spec, contract,
        ...(!spec.readOnly && { base_commit: previous?.base_commit ?? writerBase(p.dir, env) }),
        check_digests: previous?.check_digests ?? check_digests,
        frozen_acceptance: previous?.frozen_acceptance ?? freezeAcceptance(spec.acceptance, p.dir),
        artifact_key: artifact, history: previous ? [...(previous.history ?? []), previous] : [],
        decision, state: 'reserved', input_revision: 1, assignment_revision: decision.plan.decision_revision };
      p.controller = controller.save(); p.allowance = allowance.save();
      if (p.holds) delete p.holds[spec.key];
      return decision;
    });
    settled = true;
    return result;
  } finally {
    // A failed discovery or commit gives the slot back. Should that write fail too, the claim names this process and
    // is dropped as stale by the next request once the process has ended.
    if (!settled) { try { change(file, p => { dropClaim(p, token); }); } catch { /* see above */ } }
  }
}

/**
 * The cheap checks that admit a child request to the parent's slot, run under the parent lock: the parent still grants
 * work, the key is free or names this contract, the slot is free and its inputs are accepted. Returns { answer } with a
 * decision to give back, or { fingerprint, previous, controller, dependencies } to go on with. `token` names this request's own
 * claim, which does not count against the slot.
 */
function admitChild(p, spec, { env, now, reconcileOnly, token }) {
  if (p.background && p.status === 'active' && p.owner_job && !jobAlive(p, env)) p.status = 'revoked'; // its job was removed
  if (p.status !== 'active' || !parentAlive(p, env) || !(Date.parse(p.expires_at) > now)) return { answer: held('parent-revoked', 'the parent no longer grants child work') };
  if (p.depth >= 2) return { answer: held('child-depth', 'the parent depth cap is exhausted') };
  const fingerprint = hash(spec), previous = p.children[spec.key];
  if (previous && previous.fingerprint !== fingerprint) return { answer: held('child-key-conflict', 'the logical key already names another contract') };
  if (reconcileOnly && (!previous?.writer || previous.state !== 'launching')) return { answer: held('reconciliation-unavailable', 'no uncertain writer to reconcile') };
  if (previous && previous.state !== 'held') return { answer: previous.decision };
  const owning = Object.values(p.children).filter(c => (['reserved', 'launching', 'running'].includes(c.state) || c.ownership_uncertain)).length;
  const claiming = Object.keys(p.claims ?? {}).filter(t => t !== token).length;
  if (owning + claiming >= p.concurrency) return { answer: held('child-concurrency', 'another child owns the parent slot') };
  const controller = new DispatchController(p.controller);
  const dependencies = spec.depends_on ?? [];
  if (!Array.isArray(dependencies) || !dependencies.every(keyOk)) throw new Error('invalid child dependencies');
  const edges = controller.depend(spec.key, dependencies);
  if (!edges.ok) return { answer: held('dependency-cycle', edges.reasons[0].detail) };
  if (dependencies.some(key => !p.children[key]) || !controller.ready(spec.key)) return { answer: held('child-input-unaccepted', 'a required predecessor is missing or not independently accepted') };
  return { fingerprint, previous, controller, dependencies };
}

/**
 * Discovery: the plan reads and writes, the route and the gate check, which run git and can take seconds. It runs
 * outside the parent lock, under this request's claim on the slot, on the parent `p` as it was when the claim was made.
 * Returns { decision } to reserve, or { answer } to give back without a reservation.
 */
function discoverChild(p, spec, input, activation, { controller, dependencies, previous }, { env, now }) {
  const stale = stalePredecessor(p, controller, dependencies, env);
  if (stale) return { answer: held('stale-input', `accepted input ${stale} no longer matches the required stage and assignment revisions`) };
  let decision = childStage(p, spec, input, env);
  decision.coverage = 'child';
  const artifact = `${p.dir}:child:${p.id}:${spec.key}`;
  if (previous) {
    const baseline = route(input.request, input.ctx);
    const retry = recoveryDecision(baseline, readAttempts(p.main, artifact), activation,
      { gates: activationGates(p.main, spec.harness, activation, { now }) });
    if (!retry.choice || !retry.recovery) return { answer: retry };
    const ref = decision.plan;
    if (!ref) return { answer: held('child-plan-held', 'the original durable assignment is unavailable') };
    const at = { cwd: p.dir, home: env.HOME, planId: ref.plan_id };
    const plan = readPlan(at).plan, step = plan.steps.find(s => s.id === ref.step_id);
    const assignment = assignmentRecord(retry, step, { stepId: ref.step_id, scope: ref.binding, role: spec.role,
      refs: { acceptance_ref: input.request.requirements_ref, policy_ref: POLICY_VERSION, recovery_refs: [retry.recovery.predecessor] } });
    const revised = writePlan('revise', { writer: ref.writer, reason: 'authorized bounded child recovery', assignments: [assignment] },
      { ...at, expectedRevision: plan.revision }).plan;
    decision = { ...retry, coverage: 'child', plan: { ...ref,
      decision_revision: revised.extensions.routing.assignments.at(-1).decision_revision } };
  }
  if (!['selected', 'reused'].includes(decision.outcome)) return { answer: decision };
  if (gateGaps(activationGates(p.main, spec.harness, activation, { now }), { now, surface: spec.harness }).length) return { answer: held('child-gate', 'launch gates are not current') };
  return { decision, artifact };
}

/**
 * A launch and a completion each hold the parent lock only for two short steps, never across their slow work (the
 * harness version probe, the plan store's git calls, the child's acceptance checks): any other change on the parent
 * waits milliseconds for the lock and answers, where it used to wait out the lock's bound and fail with `state lock
 * busy` (T-MX8GCW9VAANI, as BF-MX4E94DI6T9O did for child requests). The first step admits the child and records a
 * claim on it, so a duplicate launch or completion is refused while this one runs; the slow work then runs on the
 * parent as it was then; the second step commits only if the claim is still this one's and the child, its
 * predecessors and the controller are unchanged. A claim left by a process that ended is taken over.
 */
const stepBasis = (p, key) => {
  const { step_claim: _claim, ...c } = p.children[key];
  return hash([c, p.controller, (c.spec.depends_on ?? []).map(k => p.children[k] ?? null)]);
};
function childStep(file, key, step, { admit, slow, commit }) {
  const token = `${process.pid}-${randomBytes(8).toString('hex')}`, start = processBirth(process.pid);
  const claimed = change(file, p => {
    const c = p.children[key];
    admit(p, c);
    if (c.step_claim && claimLive(c.step_claim)) throw new Error(`child ${c.step_claim.step} already in progress; reconcile before retry`);
    c.step_claim = { step, token, pid: process.pid, start, at: new Date().toISOString() };
    return { parent: structuredClone(p), basis: stepBasis(p, key) };
  });
  let settled = false;
  try {
    const prepared = slow(claimed.parent, claimed.parent.children[key]);
    const result = change(file, p => {
      const c = p.children[key];
      if (c?.step_claim?.token !== token) throw new Error(`child ${step} no longer holds its claim; reconcile before retry`);
      delete c.step_claim;
      if (stepBasis(p, key) !== claimed.basis) throw new Error(`the parent record changed during the child ${step}; reconcile before retry`);
      return commit(p, c, prepared);
    });
    settled = true;
    return result;
  } finally {
    // A failed step gives its claim back. Should that write fail too, the claim names this process and is taken over
    // as stale by the next step once the process has ended.
    if (!settled) {
      try { change(file, p => { if (p.children[key]?.step_claim?.token === token) delete p.children[key].step_claim; }); }
      catch { /* see above */ }
    }
  }
}

/** A launch becomes uncertain before the native call. Neither restart nor a lost response launches it twice. */
export function beginChild(file, key, { env = process.env, probe = spawnSync, writer = null, versionTimeout = VERSION_TIMEOUT_MS } = {}) {
  const live = (p, c) => p.status === 'active' && parentAlive(p, env) && Date.parse(p.expires_at) > Date.now() && c?.state === 'reserved';
  return childStep(file, key, 'launch', {
    admit: (p, c) => { if (!live(p, c)) throw new Error('child-decision-missing, revoked or already launched; reconcile before retry'); },
    slow: (p, c) => {
      const activation = readActivation(p.main, { env });
      if (!activation || hash(activation) !== p.activation_hash || gateGaps(activationGates(p.main, c.spec.harness, activation), { surface: c.spec.harness }).length) throw new Error('child activation or launch gates withdrawn');
      const input = childRouteInput(file, c.spec, { env, probe, versionTimeout });
      if (input.sources.builds.status === 'timeout') throw new Error(input.sources.builds.detail);
      if (input.ctx.builds[c.spec.harness] !== activation.builds[c.spec.harness]) throw new Error('child build changed before launch');
      input.request.binding = c.decision.choice;
      const controller = new DispatchController(p.controller);
      if (!controller.ready(key) || stalePredecessor(p, controller, c.spec.depends_on ?? [], env)) throw new Error('child input is stale or unaccepted');
      const ref = c.decision.plan;
      const revalidated = ref && stageRoute({ cwd: p.dir, home: env.HOME, planId: ref.plan_id, stepId: ref.step_id,
        scope: ref.binding, writer: ref.writer, ...input,
        refs: { acceptance_ref: c.decision.child.requirements_ref, policy_ref: POLICY_VERSION } }).decision;
      if (route(input.request, input.ctx).outcome !== 'reused' || revalidated?.outcome !== 'reused'
        || revalidated.plan?.decision_revision !== ref.decision_revision
        || tupleHash(revalidated.choice) !== c.decision.child.tuple_hash) throw new Error('child assignment no longer eligible');
      if (c.fingerprint !== hash(c.spec)) throw new Error('child contract was modified');
      if (c.decision.child.tuple_hash !== tupleHash(c.decision.choice)) throw new Error('child tuple was modified');
      const fallback = c.decision.source === 'fallback'
        ? input.ctx.fallbacks.find(f => f.harness === c.decision.choice.harness && f.model === c.decision.choice.model
          && (f.effort ?? null) === c.decision.choice.effort && f.authority === c.decision.fallback.authority) : null;
      const dispatchKey = c.decision.recovery ? `${key}-recovery` : key;
      const recorded = p.controller.decisions?.[dispatchKey] ?? c.decision;
      const guarded = launchGuard(c.decision, { ...input.ctx, request: input.request, fallback,
        recorded: { tuple_hash: recorded.child.tuple_hash, source: recorded.source ?? 'router' } });
      if (!guarded.launch) throw new Error(`child launch guard: ${guarded.reasons.map(r => r.detail).join('; ')}`);
      const branch = spawnSync('git', ['branch', '--show-current'], { cwd: p.dir, encoding: 'utf8' });
      if (branch.status !== 0 || !branch.stdout.trim()) throw new Error('child branch unavailable');
      return { activation, dispatchKey, context: launchContext(p.dir), branch: branch.stdout.trim() };
    },
    commit: (p, c, { activation, dispatchKey, context, branch }) => {
      if (!live(p, c)) throw new Error('child-decision-missing, revoked or already launched; reconcile before retry');
      const controller = new DispatchController(p.controller);
      const launch = controller.launch(dispatchKey, { parent: { id: p.id, active: true }, native: () => null });
      if (launch.launches !== 1) throw new Error('child dispatch key already used');
      p.controller = controller.save(); c.state = 'launching';
      const id = `child-${p.id}-${dispatchKey}`;
      if (!c.spec.readOnly) {
        if (!writer || c.spec.mechanism !== 'managed' || c.spec.harness !== 'codex') throw new Error('managed writer lease required');
        assertWriter(p, key, writer.token);
        c.writer = writer;
      }
      c.dispatch_key = dispatchKey; c.launch_id = id;
      c.paid_reservation = admitPaidLaunch({ context, executed: c.decision.choice, activation, id,
        recovery: Boolean(c.decision.recovery), env: { ...env, ...(c.spec.harness === 'codex' ? { CODEX_HOME: activation.homes[c.decision.choice.provider ?? 'openai'] } : {}) } });
      beginAttempt({ main: p.main, artifact: c.artifact_key, id, choice: c.decision.choice,
        acceptance: c.frozen_acceptance, branch, grant: activation.reference, recovery: c.decision.recovery });
      logLaunch({ context, fixed: p.choice, result: { executed: c.decision.choice, routed: true }, decision: c.decision,
        site: 'child', run: p.id, env, id });
      return structuredClone(c);
    }
  });
}

/** Only the owning native adapter supplies a session identity; absent responses stay uncertain. */
export const reconcileChild = (file, key, session) => change(file, p => {
  const c = p.children[key];
  if (!c || c.state !== 'launching' || !keyOk(session)) throw new Error('child identity cannot be reconciled');
  const controller = new DispatchController(p.controller);
  controller.reconcile(c.dispatch_key, [{ key: c.dispatch_key, session }]);
  p.controller = controller.save(); c.native_id = session; c.state = 'running';
});

/** Only independent evidence and a matching native receipt release the artifact to dependent work. */
export function finishChild(file, key, { observed, artifact, evidence = [], paid_usd = null, usage = null, patch = null, executionSucceeded = true, env = process.env, execute = spawnSync }) {
  return childStep(file, key, 'completion', {
    admit: (p, c) => { if (!c || !['launching', 'running'].includes(c.state)) throw new Error('child has no live attempt'); },
    // The outcome is decided on the child as it was admitted; the commit refuses it if the child changed meanwhile.
    slow: (p, c) => {
      const receipt = launchReceipt({ harness: c.decision.choice.harness, requested: c.decision.choice, observed });
      const acceptance = evaluate(c.contract, evidence);
      const identity = p.controller.launches[c.dispatch_key];
      const reconciled = identity?.state === 'running' && identity.session === c.native_id;
      const accepted = (c.spec.readOnly || Boolean(patch)) && reconciled && executionSucceeded && receipt.observation === 'confirmed' && acceptance.state === 'provisionally-accepted';
      // Staging the receipt is idempotent: a retried completion finds it already recorded.
      stageReceipt({ home: env.HOME, decision: c.decision, attemptId: c.launch_id,
        dispatchKey: c.dispatch_key, receiptRef: artifact ?? `child:${p.id}:${key}:unknown`, harness: c.spec.harness, observed });
      const verified = reconciled && acceptance.state === 'failed' && executionSucceeded && receipt.observation === 'confirmed'
        ? verifyCompletion({ dir: p.dir, acceptance: c.frozen_acceptance, env: { ...env, ORBIT_ROUTER_CHILD_ARTIFACT: artifact ?? '' }, execute })
        : { failure: null, pending_ci: null };
      return { receipt, acceptance, reconciled, accepted, verified };
    },
    commit: (p, c, { receipt, acceptance, reconciled, accepted, verified }) => {
      c.state = accepted ? 'accepted' : 'held'; c.ownership_uncertain = !reconciled;
      if (patch) { c.patch = patch; c.patch_hash = patchHash(patch); }
      c.artifact = artifact; c.receipt = receipt; c.acceptance = acceptance;
      const controller = new DispatchController(p.controller);
      if (accepted) {
        const versions = { inputRevision: c.input_revision, assignmentRevision: c.assignment_revision, receiptHash: hash(receipt) };
        controller.release(key, { ...versions, acceptance: acceptance.state }, versions);
      }
      p.controller = controller.save();
      const allowance = new Allowance(p.grant, p.allowance); allowance.settle(c.decision.child.reservation, 1); p.allowance = allowance.save();
      if (receipt.observation === 'mismatch') p.status = 'held';
      if (c.paid_reservation) settlePaid(c.paid_reservation, paid_usd, { env, tokens: usage });
      if (reconciled) completeAttempt({ main: p.main, artifact: c.artifact_key, id: c.launch_id, ...verified, usage: { tokens: usage, paid_usd } });
      logLaunchEnd({ main: p.main, id: c.launch_id, observed, requested: c.decision.choice, usage, paid_usd,
        outcome: accepted ? 'provisionally-accepted' : 'held' });
      return { state: c.state, artifact, ...(patch && { patch, base_commit: c.base_commit }), receipt, acceptance };
    }
  });
}

/** Independently rerun only pre-existing, unchanged Node acceptance checks, inside a shared wall-time bound. */
export function independentChildEvidence(file, key, artifact, { env = process.env, budgetMs = 2000, execute = spawnSync } = {}) {
  const p = readParent(file), c = p.children[key], deadline = Date.now() + budgetMs;
  if (!c) throw new Error('child decision missing');
  return c.spec.acceptance.slice(0, 12).map(ac => {
    let pass = null;
    const remaining = deadline - Date.now(), digest = c.check_digests[ac.id];
    if (remaining > 0 && ac.check?.expected_exit === 0 && digest && digest === checkDigest(p.dir, ac.check.command)) {
      const r = execute(process.execPath, ['--test', ...testFiles(ac.check.command)], { cwd: p.dir,
        env: { ...env, ORBIT_ROUTER_CHILD_ARTIFACT: artifact ?? '' }, timeout: remaining, maxBuffer: 256 * 1024,
        encoding: 'utf8', detached: true, killSignal: 'SIGKILL' });
      if (r.error && r.pid) { try { process.kill(-r.pid, 'SIGKILL'); } catch { /* stopped */ } }
      if (!r.error && r.status !== null) pass = r.status === 0;
    }
    return { kind: ac.id, source: 'independent', pass, contract_hash: contractHash(c.contract) };
  });
}

/** Native callers use the recorded logical key in description, never a model name in their prompt. */
/** The Orbit plugin agent (plugin/agents/read-only-child.md) whose own tools are only Read, Grep and Glob. */
export const READ_ONLY_AGENT = 'orbit:read-only-child';
// The native spawn is revalidated inside a PreToolUse hook with 5 s (launch.mjs), so its build probe keeps a bound well
// inside that instead of the shared 15 s. The parent is that same claude, already running, so its binary is warm.
const NATIVE_GUARD_VERSION_TIMEOUT_MS = 1500;

export function nativeChild(file, input, options = {}) {
  const key = /^orbit-child:([a-zA-Z0-9][a-zA-Z0-9._-]{0,95})$/.exec(input.description ?? '')?.[1]; // safety-allow: regex reads a logical key, no shell
  if (!key) return held('child-decision-missing', 'use the description orbit-child:<recorded key>');
  const p = readParent(file), c = p.children[key];
  if (!c || c.spec.mechanism !== 'native' || c.spec.harness !== 'claude') return held('child-decision-missing', 'there is no native decision for this logical key');
  if (input.prompt !== c.spec.summary) return held('child-contract-mismatch', 'the child prompt differs from its recorded bounded task');
  // Refuse before beginChild consumes the dispatch identity. A known alias drift is not a launched attempt:
  // release only an unused reservation, so the parent can request a managed child under another logical key.
  if (!agentAlias(c.decision.choice.model)) return change(file, parent => {
    const child = parent.children[key];
    if (child.state === 'reserved') {
      const allowance = new Allowance(parent.grant, parent.allowance);
      allowance.settle(child.decision.child.reservation, 0);
      parent.allowance = allowance.save();
      child.state = 'held';
    }
    return held('child-model-alias-unqualified', `the assigned model ${JSON.stringify(child.decision.choice.model)} has no Agent alias qualified for its exact release; use a managed child`);
  });
  // A read-only contract runs as the read-only agent whatever type was asked for: its tools, not its prompt, hold it.
  const subagentType = c.spec.readOnly === true ? READ_ONLY_AGENT : input.subagent_type ?? 'general-purpose';
  beginChild(file, key, { versionTimeout: NATIVE_GUARD_VERSION_TIMEOUT_MS, ...options });
  change(file, p => { p.children[key].native_type = subagentType; });
  return { ...c.decision, brief: childBrief(c.spec), subagentType };
}

// The SubagentStop hook has 5 seconds (launch.mjs): its checks share one deadline inside that, with room to start and
// write. A check cut short proves nothing, so the child holds rather than its failure being taken as verified.
export const NATIVE_STOP_BUDGET_MS = 3500;
const boundedBy = deadline => (cmd, args, opts) => {
  const left = deadline - Date.now();
  if (left <= 0) return { status: null, error: new Error('stop budget exhausted'), stdout: '', stderr: '' };
  const r = spawnSync(cmd, args, { ...opts, timeout: Math.min(opts.timeout ?? left, left), detached: true, killSignal: 'SIGKILL' });
  if (r.error && r.pid) { try { process.kill(-r.pid, 'SIGKILL'); } catch { /* stopped */ } }
  return r;
};

/** A single foreground native slot makes start/stop correlation explicit; unrelated internal agents are ignored. */
export function nativeLifecycle(file, event, { env = process.env, budgetMs = NATIVE_STOP_BUDGET_MS } = {}) {
  if (!['SubagentStart', 'SubagentStop'].includes(event?.hook_event_name) || !keyOk(event.agent_id)) return null;
  if (event.hook_event_name === 'SubagentStart') return change(file, p => {
    const pending = Object.values(p.children).filter(c => c.state === 'launching' && c.spec.mechanism === 'native' && c.native_type === event.agent_type);
    if (pending.length !== 1) return null;
    const child = pending[0], controller = new DispatchController(p.controller);
    controller.reconcile(child.dispatch_key, [{ key: child.dispatch_key, session: event.agent_id }]);
    p.controller = controller.save();
    child.native_id = event.agent_id; child.state = 'running'; return { state: 'running' };
  });
  const p = readParent(file), entry = Object.entries(p.children).find(([, c]) => c.state === 'running' && c.native_id === event.agent_id);
  if (!entry) return null;
  const [key, child] = entry;
  let observed = null, executionSucceeded = false;
  // The path comes from the harness hook, not from the child's answer or a search for the most recent transcript.
  if (typeof event.agent_transcript_path === 'string') {
    try {
      const rows = readFileSync(event.agent_transcript_path, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
      const ownsPrompt = rows.some(r => r.message?.role === 'user' && (typeof r.message.content === 'string'
        ? r.message.content : (r.message.content ?? []).filter(b => b.type === 'text').map(b => b.text).join('\n')) === childBrief(child.spec));
      if (ownsPrompt) {
        observed = observedClaude(rows, readActivation(p.main, { env })?.builds.claude);
        const result = rows.findLast(r => r.type === 'result');
        const lastAssistant = rows.findLast(r => r.message?.role === 'assistant');
        executionSucceeded = result ? result.is_error === false
          : lastAssistant?.message?.stop_reason === 'end_turn' && lastAssistant?.isApiErrorMessage !== true;
      }
    } catch { /* unreadable or uncorrelated evidence stays unknown */ }
  }
  const artifact = event.agent_transcript_path ?? null, deadline = Date.now() + budgetMs;
  const evidence = independentChildEvidence(file, key, artifact, { env, budgetMs: Math.min(2000, budgetMs) });
  return finishChild(file, key, { observed, artifact, evidence, executionSucceeded, env, execute: boundedBy(deadline) });
}

if (isMain(import.meta.url) && process.argv[2] === 'attach-parent') {
  try { attachParent(process.argv[3], Number(process.argv[4])); }
  catch (error) { process.stderr.write(`${error.message}\n`); process.exitCode = 1; }
}
// A background session's wrapper binds its parent to the job `claude --bg` started (ops/agents.zsh _agent_launch).
// The job's state.json is written as `claude --bg` starts the session; a bounded wait covers a slow write.
export const BIND_WAIT_MS = 3000;
if (isMain(import.meta.url) && process.argv[2] === 'bind-job') {
  const until = Date.now() + BIND_WAIT_MS;
  for (;;) {
    try { bindJob(process.argv[3], process.argv[4]); break; }
    catch (error) {
      if (/^no background job/.test(error.message) && Date.now() < until) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); continue; }
      process.stderr.write(`router: ${error.message}\n`); process.exitCode = 1; break;
    }
  }
}
// An interactive session's wrapper revokes its parent when the session ends, a background one's when `claude --bg`
// fails or its job cannot be bound (ops/agents.zsh _agent_launch).
if (isMain(import.meta.url) && process.argv[2] === 'revoke-parent') {
  try { revokeParent(process.argv[3]); }
  catch (error) { process.stderr.write(`${error.message}\n`); process.exitCode = 1; }
}
