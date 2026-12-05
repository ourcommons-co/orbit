// Shared launch boundary for authorized unattended jobs, including jobs without backlog tasks.
import { checkUpgrades } from './check-upgrades.mjs';
import { providerEnv } from './provider-key.mjs';
import { spawn } from 'node:child_process';
import { isMain } from '../is-main.mjs';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withLock, writeAtomic } from '../../plugin/lib/state.mjs';
import { route } from './controller.mjs';
import { practicalInput } from './practical.mjs';
import { readActivation, activationGates, activatesHarness } from './activation.mjs';
import { jsonLines } from '../../chain/codex.mjs';
import { sessionObservation } from './session-observation.mjs';
import { POLICY_VERSION, practicalPolicy, profileFor } from './profiles.mjs';
import { launchContext, authMode, logLaunch, logLaunchEnd } from './launch-log.mjs';
import { privateRouterDir } from './gates.mjs';
import { siteRoute } from './launch-site.mjs';
import { reservePaid, settlePaid } from './budget.mjs';
import { registerParent, revokeParent } from './children.mjs';
import { childCaps } from '../launch-caps.mjs';

function withCaps(args, caps) {
  const end = args.includes('--') ? args.indexOf('--') : args.length;
  return [...args.slice(0, end), ...caps.args, ...args.slice(end)];
}

export function runDecision({ dir, run, role, fixed, summary, scope, acceptance, readOnly = true,
  context = launchContext(dir), env = process.env, now = Date.now(), ownModel = false, snapshot = null, permission = 'workspace-write' }) {
  if (context.mode === 'fixed' || !practicalPolicy(context.config.router?.policy)) return { decision: null, activation: null };
  const activation = readActivation(context.main, { env, now });
  if (!activation) return { decision: null, activation: null };
  if (ownModel) return { decision: null, activation };
  const request = { run: { id: run, authorized: true }, caller: { authorized: true, session: run }, role, boundary: 'unattended',
    declared: readOnly && role === 'extract' && acceptance?.length ? { consequence: 'low', reversibility: 'reversible', verifiability: 'independent' } : {},
    requires: { tools: ['read', ...(readOnly ? [] : ['shell', 'edit'])], permissions: [readOnly ? 'read-only' : permission] } };
  if (snapshot) request.plan = { running: true, revision: run, snapshot };
  const requestHash = createHash('sha256').update(JSON.stringify({ role, summary, scope, acceptance, readOnly, fixed, snapshot, permission })).digest('hex');
  const file = join(privateRouterDir(context.main), 'decisions', `${createHash('sha256').update(run).digest('hex')}.json`);
  return withLock(`${file}.lock`, () => {
    let prior = null;
    try { prior = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (prior?.request_hash && prior.request_hash !== requestHash) return { activation, decision: { outcome: 'held', choice: null, reasons: [{ code: 'run-contract-changed', detail: 'this run identity already has a different contract; explicit replan requires a new identity' }] } };
    const binding = prior?.binding ?? prior?.choice;
    if (binding) request.binding = binding;
    // The launcher owns its sandbox/role; changing harness needs a launcher that translates that boundary. Narrowing
    // inside practicalInput keeps the work's eligible classes to those this harness serves (T-MX8DNU86CVZR).
    const input = practicalInput({ request, ctx: { holds: [], qualifications: [], availability: {}, now }, sources: {} },
      { main: context.main, env, now, advice: !binding && !snapshot, harness: fixed.harness, task: { title: summary, acceptance_criteria: acceptance },
        context: { role, summary, scope, readOnly, operation: role === 'extract' ? 'extract' : null } });
    // practicalInput reads a missing harness as every harness; a launcher without one still gets no candidate.
    input.ctx.candidates = input.ctx.candidates.filter(c => c.harness === fixed.harness);
    const decision = route(request, input.ctx);
    decision.characterization = input.request.work;
    decision.policy ??= { version: POLICY_VERSION, source: prior ? 'binding' : 'eligibility' };
    decision.dispatch = { run, boundary: 'unattended' };
    decision.binding = binding ?? decision.choice;
    decision.request_hash = requestHash;
    writeAtomic(file, `${JSON.stringify(decision)}\n`);
    return { decision, activation };
  });
}

/** Called immediately before starting a worker, including explicit paid overrides during an activation. */
export function admitPaidLaunch({ context, executed, activation, id, env = process.env, recovery = false, now = Date.now() }) {
  if (context.mode !== 'automatic' || !activation) return null;
  // A harness the activation leaves out (Mirror without Reflection) is unactivated: its fixed launch is the operator's
  // own and reserves nothing, as under no activation.
  if (!activatesHarness(activation, executed.harness)) return null;
  const profile = profileFor(executed);
  const auth = authMode(executed.harness, env);
  const paid = profile?.paid || auth !== 'login';
  if (!paid) return null;
  const provider = executed.provider ?? { claude: 'anthropic', codex: 'openai', antigravity: 'google' }[executed.harness] ?? 'reflection';
  const result = reservePaid({ id, project: context.main, provider, profile: profile?.id ?? null,
    bound: activation.bounds[provider], env, recovery, now });
  if (result.status !== 'reserved') throw new Error(`router budget: ${result.reason}`);
  return id;
}

// Fresh unattended sessions publish their native id in the JSON result or exec stream.
// Coordinators with inherited stdio already name their fresh Claude session explicitly.
function observedAtExit(harness, args, stdout, location) {
  if (harness === 'codex') {
    const start = args.includes('--json') && [...jsonLines(stdout)].find(row => row.type === 'thread.started');
    return sessionObservation(harness, start?.thread_id, location);
  }
  if (harness !== 'claude' || args.includes('--no-session-persistence')) return null;
  const index = args.indexOf('--session-id');
  let session = index >= 0 ? args[index + 1] : null;
  if (!session) {
    try { session = JSON.parse(stdout).session_id; } catch { /* no native session identity */ }
  }
  return sessionObservation(harness, session, location);
}

/** Adapter settings are added before the prompt. Existing sandbox flags and the launcher's permission checks remain. */
export function prepareUnattended({ dir, run = randomUUID(), role, fixed, args, env = process.env, readOnly = true,
  summary, scope = [], acceptance = [], ownModel = false, assignmentFile = null }) {
  const context = launchContext(dir), id = randomUUID();
  if (!ownModel && context.mode === 'automatic' && practicalPolicy(context.config.router?.policy)) checkUpgrades(context.main, { env });
  const permission = args.some(a => ['--dangerously-skip-permissions', '--dangerously-bypass-approvals-and-sandbox', 'bypassPermissions'].includes(a)) ? 'unrestricted-write' : 'workspace-write';
  const { decision, activation } = runDecision({ dir, run, role, fixed, summary, scope, acceptance, readOnly, context, env, ownModel, permission });
  if (!decision) {
    const caps = childCaps(fixed.harness, context.config, { args });
    env = { ...env, ...caps.env };
    const reservation = admitPaidLaunch({ context, executed: fixed, activation, id, env });
    if (activation) logLaunch({ context, fixed, result: { executed: fixed }, decision: null, ownModel, site: 'unattended', run, env, id });
    return { args: withCaps(args, caps), env, decision: null, finish({ paid_usd = null, usage = null, observed = null, outcome = 'unknown' } = {}) {
      if (reservation) settlePaid(reservation, paid_usd, { env, tokens: usage });
      if (activation) logLaunchEnd({ main: context.main, id, usage, observed, requested: fixed, outcome, paid_usd: reservation ? paid_usd : null, subscription_estimate_usd: !reservation && authMode(fixed.harness, env) === 'login' ? paid_usd : null });
    } };
  }
  const file = assignmentFile ?? join(privateRouterDir(context.main), `assignment-${id}.json`);
  const result = siteRoute({ dir, main: context.main, flags: args, config: context.config, fixed, decision, gates: activationGates(context.main, fixed.harness, activation),
    writable: !readOnly, assignmentFile: file, activation, env });
  for (const r of result.reasons) if (['build-unqualified', 'build-timeout'].includes(r.code) && !result.refused) process.stderr.write(`router: ${r.code}: ${r.detail}\n`);
  if (result.refused) throw new Error(`router: ${result.reasons.map(r => `${r.code}: ${r.detail}`).join('; ')}`);
  const caps = childCaps(fixed.harness, context.config, { routed: result.routed, args });
  const childEnv = { ...providerEnv(result.routed ? result.executed.provider : null, env, { main: context.main }), ...caps.env, ...result.env };
  const reservation = admitPaidLaunch({ context, executed: result.executed, activation, id, env: childEnv });
  let parent = null;
  if (result.routed && activation) {
    parent = registerParent({ main: context.main, dir, id, choice: result.executed, readOnly, activation });
    childEnv.ORBIT_ROUTER_PARENT = parent;
    if (result.assignment) result.assignment.children = { parent };
  }
  if (result.assignment) writeAtomic(file, `${JSON.stringify(result.assignment)}\n`);
  logLaunch({ context, fixed, result, decision, site: 'unattended', run, env: childEnv, id });
  let routedArgs = [...result.args], originalArgs = [...args];
  // Claude's last --settings replaces earlier settings. Merge the hook into the existing sandbox, never erase it.
  const oldSettings = originalArgs.indexOf('--settings'), addedSettings = routedArgs.indexOf('--settings');
  if (fixed.harness === 'claude' && oldSettings >= 0 && addedSettings >= 0) {
    const text = originalArgs[oldSettings + 1];
    const old = JSON.parse(text.startsWith('{') ? text : readFileSync(text, 'utf8'));
    const added = JSON.parse(routedArgs[addedSettings + 1]);
    const hooks = { ...old.hooks };
    for (const [name, rows] of Object.entries(added.hooks ?? {})) hooks[name] = [...(hooks[name] ?? []), ...rows];
    routedArgs[addedSettings + 1] = JSON.stringify({ ...old, ...added, hooks });
    originalArgs.splice(oldSettings, 2);
  }
  return { args: [...withCaps(originalArgs, caps), ...routedArgs], env: childEnv, decision,
    finish({ paid_usd = null, usage = null, observed = null, outcome = 'unknown', stdout = '', cwd = dir } = {}) {
      if (result.routed) {
        if (typeof observed === 'string') observed = { model: observed, effort: null };
        observed ??= observedAtExit(fixed.harness, args, stdout, { main: context.main, cwd, env: childEnv });
      }
      if (parent) revokeParent(parent);
      if (reservation) settlePaid(reservation, paid_usd, { env, tokens: usage });
      logLaunchEnd({ main: context.main, id, usage, observed, requested: result.executed, outcome, paid_usd: reservation ? paid_usd : null, subscription_estimate_usd: !reservation && authMode(fixed.harness, env) === 'login' ? paid_usd : null });
    } };
}

// Detached coordinators need a monitor that survives the publishing controller. Route only after its hold releases.
if (isMain(import.meta.url) && process.argv[2] === 'launch') {
  try {
    const input = JSON.parse(process.argv[3]);
    const prepared = prepareUnattended({ ...input, env: process.env });
    const child = spawn(input.fixed.harness, prepared.args, { cwd: input.dir, env: prepared.env, stdio: 'inherit' });
    for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
    let ended = false;
    const finish = (code, error = null) => {
      if (ended) return;
      ended = true;
      prepared.finish({ outcome: code === 0 ? 'exited-successfully' : 'failed' });
      if (error) process.stderr.write(`router coordinator: ${error.message}\n`);
      process.exitCode = code ?? 1;
    };
    child.once('error', error => finish(127, error));
    child.once('close', code => finish(code));
  } catch (error) { process.stderr.write(`router coordinator: ${error.message}\n`); process.exitCode = 1; }
}
