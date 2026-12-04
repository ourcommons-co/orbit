// eligibility.mjs: the Router's hard checks before any choice (docs/ROUTER.md; the design baseline
// docs/superpowers/specs/2026-11-02-model-routing-design.md, "Override, eligibility and choice", steps 1 and 3, and
// R01, R03, R04, R12). Handout (ownership, dependencies, competing work), the declared boundary, the work's
// characterization, admission and the eligibility filter. Pure: the caller supplies the task rows, the holds, the roster
// rows (chain/harnesses.mjs), the qualification and exception records, the ledger rows (ops/backlog_ledger.mjs) and the
// availability it knows, so this module reads no file, launches nothing and calls no predictor. Every refusal is a
// `{ code, detail }` reason; unknown stays unknown and never reads as a pass.
import { dependencySatisfied } from '../../ops/hand_out.mjs';
import { HARNESSES, MODELS, isHarness, acceptsModel } from '../../chain/harnesses.mjs';
import { gateReport } from '../../ops/backlog_ledger.mjs';
import { nativeEfforts, practicalPolicy, profileFor } from './profiles.mjs';

/** The declared routing boundaries and the scope each covers. Anything else is not a routing boundary. */
export const BOUNDARIES = Object.freeze({ manual: 'root', headless: 'root', unattended: 'run', 'batch-plan': 'plan', 'batch-replan': 'plan', child: 'child' });

/** The role whose exact prescribed command an authorized caller may run without a reasoning worker. */
export const COMMAND_ROLE = 'run-command';

/** The one consequence scale: what work requires, what a qualification and a fallback cover. Lowest first. */
export const CONSEQUENCES = Object.freeze(['low', 'high']);
/** Does a record covering `held` cover work requiring `required`? Anything off the scale covers nothing. */
export const coversConsequence = (held, required) => CONSEQUENCES.includes(held) && CONSEQUENCES.includes(required) && CONSEQUENCES.indexOf(held) >= CONSEQUENCES.indexOf(required);

/** The characterization fields an authorized caller declares, with the values that may lower the required consequence. */
export const DECLARED = Object.freeze({
  consequence: Object.freeze({ values: CONSEQUENCES, low: 'low' }),
  ambiguity: Object.freeze({ values: ['low', 'high'], low: 'low' }),
  reversibility: Object.freeze({ values: ['reversible', 'irreversible'], low: 'reversible' }),
  verifiability: Object.freeze({ values: ['independent', 'worker-only', 'none'], low: 'independent' }),
});

const OPEN_FOR_DISPATCH = ['TODO', 'IN_PROGRESS'];
export const reason = (code, detail) => ({ code, detail });
export const configKey = c => `${c.harness}/${c.model}@${c.effort ?? 'default'}`;
const sameModel = (a, b) => a.harness === b.harness && a.model === b.model;
const sameConfig = (a, b) => sameModel(a, b) && (a.effort ?? null) === (b.effort ?? null);
const list = v => (Array.isArray(v) ? v : []);
/** The launcher admissions readHolds (ops/router.mjs) marks on a launcher's hold, each waived at the handout. */
const ADMITTED_LAUNCHERS = new Set(['pm', 'drain']);

/**
 * Step 1, before routing: the task's ownership, dependency and competing-work checks. `rows` is a Map of backlog rows by
 * id; `holds` lists `{ task, holder, launcher?, admitted? }` for live work on a task, or is null when the caller could not read it, which
 * refuses: unread is not "no competing work". The caller's own hold (`request.caller.session`) is not competing work.
 * A launcher's hold is the session asking: refused as `agent-launcher`, unless the caller marked it `admitted: 'pm'`, a PM
 * session's dispatch under the main checkout's pm.allowDispatch, or `admitted: 'drain'`, the dispatch of a drain a PM
 * session started under its pm.allowDrain (ops/router.mjs readHolds), which is no refusal at all.
 * IN_PROGRESS requires that same-task hold and an authorized, identified caller; a model binding alone proves no ownership.
 * Returns the refusal reasons, empty when the handout holds.
 */
export function handoutReasons(request, { rows = new Map(), holds = [] } = {}) {
  if (request?.run) {
    if (!request.run.id || request.run.authorized !== true) return [reason('run-unauthorized', 'a run request needs its existing launch grant')];
    if (holds === null) return [reason('holds-unknown', 'live run ownership could not be read')];
    return list(holds).filter(h => h.run === request.run.id && h.holder !== request.caller?.session)
      .map(h => reason('competing-work', `${request.run.id} is held by ${h.holder}`));
  }
  const task = request?.task;
  if (!task?.id) return [reason('task-unknown', 'the request names no backlog task')];
  const out = [];
  if (!OPEN_FOR_DISPATCH.includes(task.status)) out.push(reason('task-not-open', `${task.id} is ${task.status ?? 'without a status'}`));
  if (task.status === 'IN_PROGRESS') {
    const session = request.caller?.session;
    const continuing = request.caller?.authorized === true && typeof session === 'string' && session.trim() !== ''
      && list(holds).some(h => h.task === task.id && h.holder === session);
    if (!continuing) out.push(reason('task-in-progress', `${task.id} is IN_PROGRESS without verified caller ownership for continuation`));
  }
  if (task.owner !== 'agent') out.push(reason('task-owner', `${task.id} is owned by ${task.owner ?? 'nobody'}, not an agent`));
  for (const dep of list(task.depends_on)) {
    const row = rows instanceof Map ? rows.get(dep) : rows[dep];
    if (!row) out.push(reason('dependency-unknown', `${task.id} depends on ${dep}, which no row has`));
    else if (!dependencySatisfied(task, row.status)) out.push(reason('dependency-unmet', `${task.id} depends on ${dep}, which is ${row.status}`));
  }
  if (holds === null) out.push(reason('holds-unknown', `live work on ${task.id} could not be read`));
  for (const h of list(holds).filter(h => h.task === task.id && h.holder !== request.caller?.session)) {
    if (h.launcher === true && ADMITTED_LAUNCHERS.has(h.admitted)) continue;
    out.push(h.launcher === true
      ? reason('agent-launcher', `an agent session cannot launch this: ${h.holder} is the session asking, not competing work; hand the operator the list`)
      : reason('competing-work', `${task.id} is held by ${h.holder}`));
  }
  return out;
}

/**
 * The caller's authority and the declared boundary. A child request is covered only through a boundary qualification
 * record (`{ harness, mechanism, build, status: 'qualified' }`) for the harness build the caller observed (`builds`);
 * otherwise its coverage is `unsupported`, which no receipt may present as applied. Returns `{ coverage, reasons }`.
 */
export function boundaryCheck(request, { builds = {}, boundaryQualifications = [] } = {}) {
  if (request?.caller?.authorized !== true) return { coverage: null, reasons: [reason('caller-unauthorized', 'routing needs an authorized caller')] };
  const scope = Object.hasOwn(BOUNDARIES, request.boundary ?? '') ? BOUNDARIES[request.boundary] : null;
  if (scope === null) return { coverage: null, reasons: [reason('boundary-undeclared', `${JSON.stringify(request.boundary ?? null)} is not a declared routing boundary`)] };
  if (scope !== 'child') return { coverage: scope, reasons: [] };
  const { harness = null, mechanism = null } = request.child ?? {};
  const build = builds[harness] ?? null;
  const qualified = build !== null && list(boundaryQualifications).some(q => q.status === 'qualified' && q.harness === harness && q.mechanism === mechanism && q.build === build);
  return qualified ? { coverage: 'child', reasons: [] }
    : { coverage: 'unsupported', reasons: [reason('child-boundary-unqualified', `no qualification for ${harness ?? '?'} ${mechanism ?? '?'} children on build ${build ?? 'unknown'}`)] };
}

/** A child boundary qualification covers only its declared harness, never another candidate's harness. */
export function childHarnessReason(request, config) {
  return request?.boundary === 'child' && config.harness !== request.child?.harness
    ? reason('child-harness-mismatch', `${config.harness ?? '?'} cannot run through the declared ${request.child?.harness ?? '?'} child boundary`)
    : null;
}

/**
 * The work's characterization from the authorized caller's declared fields (`request.declared`) and role. Task text,
 * kind, points and length are never read: a field the caller did not declare is kept in `unknowns`, and any unknown
 * or high field requires `high` consequence coverage. Only the command role with a complete command contract
 * (`request.action.command`) takes the deterministic path; a request that asks for judgment keeps a reasoning worker.
 */
export function characterize(request) {
  const declared = request?.declared ?? {};
  const fields = {}, unknowns = [];
  for (const [name, spec] of Object.entries(DECLARED)) {
    const v = declared[name];
    if (spec.values.includes(v)) fields[name] = v;
    else { fields[name] = 'unknown'; unknowns.push(name); }
  }
  const role = typeof request?.role === 'string' && request.role ? request.role : null;
  if (role === null) unknowns.push('role');
  const lowest = practicalPolicy(request?.policy_version)
    ? request.work?.facts?.consequence?.value === 'low' && request.work?.facts?.reversibility?.value === 'reversible' && request.work?.facts?.verification?.value === 'independent'
    : Object.entries(DECLARED).every(([name, spec]) => fields[name] === spec.low);
  const command = role === COMMAND_ROLE && typeof request?.action?.command === 'string' && request.action.command.trim() !== '';
  return { role, path: command ? 'command' : 'reasoning', ...fields, required_consequence: lowest ? 'low' : 'high', unknowns, provenance: 'caller-declared' };
}

/**
 * Admission of one configuration for one role (R12): the operator's incumbents, else the current evaluation gate
 * (`gateReport` over `ledger`), else a scoped authorized exception. An exception admits only its own configuration and
 * roles and is labelled `exception` with the gate's own verdict beside it, never as a gate pass. A configuration with
 * no ledger row and no record is registered only, which never admits. Missing refusal evidence leaves the gate
 * `insufficient` (BF-MVZ65CMGYVZM); nothing here relaxes it.
 */
export function admission(config, role, { incumbents = [], exceptions = [], ledger = [] } = {}) {
  if (list(incumbents).some(i => sameModel(i, config))) return { admitted: true, label: 'incumbent', gate: null };
  const own = list(ledger).some(r => sameModel(r, config));
  const incumbent = list(incumbents)[0];
  const report = own ? gateReport(ledger, `${config.harness}/${config.model}`, incumbent ? { incumbent: `${incumbent.harness}/${incumbent.model}` } : {}) : null;
  const gate = report ? { verdict: report.verdict, reason: report.reason } : null;
  if (gate?.verdict === 'pass') return { admitted: true, label: 'gate', gate };
  const exception = list(exceptions).find(e => sameModel(e, config) && typeof e.authorized_by === 'string' && e.authorized_by);
  if (exception && list(exception.roles).includes(role)) {
    return { admitted: true, label: 'exception', gate, exception: { reference: exception.reference ?? null, authorized_by: exception.authorized_by, roles: [...exception.roles] } };
  }
  if (exception) return { admitted: false, label: null, gate, reason: reason('exception-out-of-scope', `the exception for ${config.harness}/${config.model} covers ${list(exception.roles).join(', ') || 'no role'}, not ${role}`) };
  if (gate) return { admitted: false, label: null, gate, reason: reason(`gate-${gate.verdict}`, gate.reason) };
  return { admitted: false, label: null, gate: null, reason: reason('registered-only', `${config.harness}/${config.model} is registered with no admission evidence or exception`) };
}

/** The candidate configurations: each roster row at its native default effort, plus each qualified effort profile. */
export function candidates(roster = MODELS, qualifications = []) {
  const out = [];
  const add = c => { if (!out.some(o => sameConfig(o, c))) out.push(c); };
  for (const r of roster) add({ harness: r.harness, model: r.id, effort: null });
  for (const q of list(qualifications)) add({ harness: q.harness, model: q.model, effort: q.effort ?? null });
  return out;
}

function qualificationReasons(q, required, needs, now, incumbent) {
  const out = [];
  if (typeof q.expires_at === 'string' && !(Date.parse(q.expires_at) > now)) out.push(reason('qualification-expired', `qualification ${q.id ?? '?'} expired ${q.expires_at}`));
  if (!coversConsequence(q.consequence, required)) out.push(reason('consequence-not-covered', `qualified for ${q.consequence ?? 'no'} consequence; the work needs ${required}`));
  // Checked here too: the incumbent may have been withdrawn since the grant, or the store may be hand-written.
  else if (required === 'high' && q.authority === 'operator-exception' && !incumbent) out.push(reason('consequence-not-covered', `${q.id ?? 'an'} operator-exception qualification covers high consequence only for an incumbent`));
  const tools = needs.tools.filter(t => !list(q.tools).includes(t));
  if (tools.length) out.push(reason('tool-missing', `missing ${tools.join(', ')}`));
  const perms = needs.permissions.filter(p => !list(q.permissions).includes(p));
  if (perms.length) out.push(reason('permission-missing', `missing ${perms.join(', ')}`));
  return out;
}

/**
 * Step 3 for one unit of work: every candidate either eligible, with its admission and the qualification record that
 * admits it (its id, `authority` and `reference`), or excluded with every reason that applies. Nothing is scored here,
 * so a candidate excluded for a missing tool or qualification never reaches a predictor. `availability` maps a harness
 * to `available`, `exhausted` or unknown; unknown passes only with an approved bound (`approvedBounds`).
 */
export function eligibility(request, characterization, ctx = {}) {
  const { roster = MODELS, qualifications = [], availability = {}, approvedBounds = [], now = Date.now() } = ctx;
  const role = characterization.role;
  const needs = { tools: list(request?.requires?.tools), permissions: list(request?.requires?.permissions) };
  const eligible = [], excluded = [];
  for (const config of ctx.candidates ?? candidates(roster, qualifications)) {
    const reasons = [];
    const childMismatch = childHarnessReason(request, config);
    if (childMismatch) reasons.push(childMismatch);
    if (!isHarness(config.harness) || !acceptsModel(config.harness, config.model, roster)) reasons.push(reason('not-in-roster', `${config.harness}/${config.model} has no roster row`));
    else if (config.effort !== null && !(nativeEfforts(config.harness, config.model) ?? HARNESSES[config.harness].effort_values).includes(config.effort)) reasons.push(reason('effort-unsupported', `${HARNESSES[config.harness].title} takes no effort ${config.effort}`));
    const profile = profileFor(config);
    const rosterProvider = (m, p) => (m.provider ?? 'anthropic') === p || (m.harness === 'antigravity' && m.provider === 'google' && p === 'google-sub');
    if (config.provider && !roster.some(m => m.harness === config.harness && m.id === config.model && rosterProvider(m, config.provider))) reasons.push(reason('provider-unsupported', 'the model is not registered on this provider'));
    if (request.policy_version && profile && needs.permissions.some(p => !profile.permissions.includes(p))) reasons.push(reason('profile-permission', 'this execution profile cannot enforce the requested permission boundary'));
    for (const detail of ctx.profileExclusions?.[profile?.id] ?? []) reasons.push(reason('profile-unavailable', detail));
    const admitted = role === null ? { admitted: false, reason: reason('role-unknown', 'no declared role to admit or qualify for') } : admission(config, role, ctx);
    if (!admitted.admitted) reasons.push(admitted.reason);
    const incumbent = list(ctx.incumbents).some(i => sameModel(i, config));
    const records = list(qualifications).filter(q => sameConfig({ ...q, effort: q.effort ?? null }, config) && (!q.provider || !config.provider || q.provider === config.provider) && list(q.roles).includes(role));
    let record = null;
    if (!records.length) reasons.push(reason('unqualified-role', `no qualification of ${configKey(config)} for ${role ?? 'an unknown role'}`));
    else {
      const checked = records.map(q => ({ q, r: qualificationReasons(q, characterization.required_consequence, needs, now, incumbent) })).sort((a, b) => a.r.length - b.r.length);
      if (checked[0].r.length) reasons.push(...checked[0].r); else record = checked[0].q;
    }
    const state = availability[config.harness];
    if (state === 'exhausted') reasons.push(reason('unavailable', `${config.harness} has no capacity`));
    else if (state !== 'available' && !list(approvedBounds).includes(config.harness)) reasons.push(reason('availability-unknown', `${config.harness} quota or readiness is unknown with no approved bound`));
    if (reasons.length) excluded.push({ config, reasons });
    else eligible.push({ config, admission: admitted, qualification: record.id ?? null, authority: record.authority ?? null, reference: record.reference ?? null });
  }
  return { eligible, excluded };
}
