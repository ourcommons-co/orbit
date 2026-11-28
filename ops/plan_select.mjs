// plan_select.mjs: score candidate drain plans by Monte-Carlo rollouts over Orbit's own outcomes (T-MW4MLLC07S2F;
// docs/DRAIN.md, "The projected plans"; docs/plans/target-architecture.md section 9). No model plans and no tokens are
// spent: Φ is built from the run records, each candidate order × retry policy runs 64 rollouts of a worker simulation, and
// the plans are ranked by Pr(all land within the budget and the wall clock).
//
// Shadow only: `orbit drain` writes the top three to drain.json and no launch reads them. Pure past readHistory; every
// random draw comes from a generator keyed on (seed, rollout, what is drawn), so a seed fixes the result, and two plans
// compared under one seed meet the same outcomes for the same task, attempt and route.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HARNESSES } from '../chain/harnesses.mjs';

export const ROLLOUTS = 64, WORKERS = 2, TOP = 3;
/** Below this many observations of a (kind, route), its estimates shrink toward the route-wide ones. */
export const SHRINK_BELOW = 5;
export const RETRY_1 = 'Retry-1', RETRY_2_OTHER_FAMILY = 'Retry-2-other-family';
const POLICIES = [RETRY_1, RETRY_2_OTHER_FAMILY];
// Used only when no run anywhere has recorded the figure: about one observed run (log-normal, by median).
const NO_EVIDENCE = { duration: { mu: Math.log(45 * 60_000), sigma: 0.5 }, cost: { mu: Math.log(4), sigma: 0.5 } };
const SHUFFLES = 4;

// ── the random draws ──

const hashOf = (text) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

/** A seed from a name, so a drain's id gives the same rollouts on every read. */
export const seedFrom = hashOf;

/** mulberry32 over the hash of what the draw is for: uniform in [0, 1). */
function generator(...key) {
  let state = hashOf(key.join('\0'));
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const normal = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

// Marsaglia and Tsang; a shape below 1 is boosted by one and scaled back.
function gamma(rng, shape) {
  if (shape < 1) return gamma(rng, shape + 1) * (1 - rng()) ** (1 / shape);
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normal(rng), v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(1 - rng()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

const beta = (rng, a, b) => { const x = gamma(rng, a); return x / (x + gamma(rng, b)); };
const logNormal = (rng, { mu, sigma }) => Math.exp(mu + sigma * normal(rng));

// ── the observations ──

/** A route's key: harness and model. The [1m] context variant of a model is the same model at the same price. */
export const routeOf = (harness, model) => `${harness}/${String(model ?? HARNESSES[harness]?.default_model ?? 'unknown').replace(/\[1m\]$/, '')}`;
const familyOf = (route) => route.slice(0, route.indexOf('/'));
const number = (v) => (Number.isFinite(v) && v >= 0 ? v : null);

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const readLines = (file) => { try { return readFileSync(file, 'utf8').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); } catch { return []; } };

/** What the state folder holds: runs (listRuns' rows with their evidence.json read in) and every drain's attempt rows. */
export function readHistory(state, runs) {
  const root = join(state, 'drain');
  return {
    runs: runs.map((r) => {
      const e = readJson(join(r.log, 'evidence.json')) ?? {};
      return { id: r.id, task: r.task, provider: r.provider ?? e.provider, state: r.state, started: r.started, ended: e.ended ?? null, model: e.model ?? null, cost_usd: e.cost_usd ?? null };
    }),
    attempts: existsSync(root) ? readdirSync(root).flatMap((name) => readLines(join(root, name, 'attempts.jsonl'))) : [],
  };
}

/**
 * One row per ended run ({ task, kind, route, success, cost_usd, duration_ms }), then one per task with actuals and no run
 * here, which gives its cost and its route and no success: only landed work records actuals, so counting those would
 * call every route certain. A drain's attempt says how its run came out; any other run succeeded when it was its task's
 * last and the task is DONE. rows are every task row on the base. Figures a record lacks are null, never zero.
 */
export function observationsOf({ runs, attempts, rows }) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const outcome = new Map(attempts.filter((a) => a.run).map((a) => [a.run, a.outcome]));
  const latest = new Map();
  for (const r of runs) if (String(r.started ?? '') > String(latest.get(r.task)?.started ?? '')) latest.set(r.task, r);
  const fromRuns = runs.filter((r) => (r.state === 'exited' || r.state === 'crashed') && r.provider).map((r) => {
    const said = outcome.get(r.id), row = byId.get(r.task);
    const ms = Date.parse(r.ended) - Date.parse(r.started);
    return { task: r.task, kind: row?.kind ?? null, route: routeOf(r.provider, r.model),
      success: said === 'landed' || (said === 'ended' ? false : row?.status === 'DONE' && latest.get(r.task) === r),
      cost_usd: number(r.cost_usd), duration_ms: number(ms) };
  });
  const seen = new Set(runs.map((r) => r.task));
  const fromActuals = rows.filter((r) => r.actuals?.harness && !seen.has(r.id)).map((r) => (
    { task: r.id, kind: r.kind ?? null, route: routeOf(r.actuals.harness, r.actuals.model), success: null, cost_usd: number(r.actuals.cost_usd), duration_ms: null }));
  return [...fromRuns, ...fromActuals];
}

// ── Φ ──

function logStats(values) {
  const logs = values.filter((v) => v > 0).map(Math.log), n = logs.length;
  if (!n) return { n, mu: 0, sigma: null };
  const mu = logs.reduce((a, b) => a + b, 0) / n;
  return { n, mu, sigma: n < 2 ? null : Math.sqrt(logs.reduce((a, b) => a + (b - mu) ** 2, 0) / (n - 1)) };
}

function tally(rows) {
  const judged = rows.filter((r) => r.success !== null);
  return { seen: rows.length, n: judged.length, wins: judged.filter((r) => r.success).length,
    cost: logStats(rows.map((r) => r.cost_usd).filter((v) => v !== null)), duration: logStats(rows.map((r) => r.duration_ms).filter((v) => v !== null)) };
}

const shortOf = (n) => Math.max(0, SHRINK_BELOW - n);
// A rate with one prior win and one prior loss: strictly between 0 and 1, so it can weigh a Beta.
const rateOf = (t) => (t.wins + 1) / (t.n + 2);

/** Log-normal parameters pulled toward parent's by as many pseudo-observations as own is short of SHRINK_BELOW. */
function shrink(own, parent) {
  const w = shortOf(own.n);
  return { n: own.n, mu: (own.n * own.mu + w * parent.mu) / (own.n + w),
    sigma: own.sigma === null ? parent.sigma : (own.n * own.sigma + w * parent.sigma) / (own.n + w) };
}

/**
 * Φ over the observations: { estimate(kind, route), routes, observations }. An estimate is { n, alpha, beta, duration,
 * cost } with a Beta posterior for success and log-normal { mu, sigma } for duration in ms and cost in USD. Below
 * SHRINK_BELOW the Beta is weighted to total SHRINK_BELOW with the route-wide rate (a route never run takes every route's)
 * and the log-normals pull the same way; from there on it is the (kind, route)'s own record with a uniform prior. cost
 * is null on a harness that is not dollar-metered: such a run records no dollars and adds nothing to a drain's spend.
 */
export function buildPhi(observations) {
  const pool = tally(observations);
  const poolCost = shrink(pool.cost, NO_EVIDENCE.cost), poolDuration = shrink(pool.duration, NO_EVIDENCE.duration);
  const groups = (key) => {
    const out = new Map();
    for (const o of observations) { const k = key(o); out.set(k, [...(out.get(k) ?? []), o]); }
    return new Map([...out].map(([k, rows]) => [k, tally(rows)]));
  };
  const routes = groups((o) => o.route), cells = groups((o) => `${o.kind}\0${o.route}`);
  const empty = tally([]), cache = new Map();
  const estimate = (kind, route) => {
    const key = `${kind ?? null}\0${route}`;
    if (cache.has(key)) return cache.get(key);
    const r = routes.get(route) ?? empty, c = cells.get(key) ?? empty;
    const routeRate = r.n ? rateOf(r) : rateOf(pool);
    const w = shortOf(c.n), losses = c.n - c.wins;
    const metered = HARNESSES[familyOf(route)]?.metering === 'dollars';
    const out = { n: c.n,
      alpha: w ? c.wins + w * routeRate : c.wins + 1, beta: w ? losses + w * (1 - routeRate) : losses + 1,
      duration: shrink(c.duration, shrink(r.duration, poolDuration)),
      cost: metered ? shrink(c.cost, shrink(r.cost, poolCost)) : null };
    cache.set(key, out);
    return out;
  };
  return { estimate, routes, observations: observations.length };
}

/** The route a third attempt moves to: another harness's most observed route, else the first other harness's default. */
export function otherFamilyRoute(phi, route) {
  const family = familyOf(route);
  const [best] = [...phi.routes].filter(([r]) => familyOf(r) !== family).sort(([a, x], [b, y]) => y.seen - x.seen || a.localeCompare(b));
  return best?.[0] ?? routeOf(Object.keys(HARNESSES).find((h) => h !== family));
}

// ── one rollout ──

/** The outcomes of one rollout: world(task, attempt, route) is { success, duration_ms, cost_usd }, the same on every ask. */
function worldOf(phi, seed, rollout) {
  const rates = new Map();
  return (task, attempt, route) => {
    const e = phi.estimate(task.kind, route), key = `${task.kind ?? null}\0${route}`;
    // One rate per (kind, route) in a rollout: a wrong estimate is wrong for every task it covers.
    if (!rates.has(key)) rates.set(key, beta(generator(seed, rollout, 'rate', key), e.alpha, e.beta));
    const rng = generator(seed, rollout, task.id, attempt, route);
    return { success: rng() < rates.get(key), duration_ms: logNormal(rng, e.duration), cost_usd: e.cost ? logNormal(rng, e.cost) : 0 };
  };
}

const attemptsAllowed = (policy) => (policy === RETRY_1 ? 2 : 3);

/**
 * One drain under a world, as the loop runs one: each free worker takes the first task in the order whose dependencies
 * have landed; a failed attempt puts the task back at its rank, and one out of attempts strands what waits on it. A task's
 * state and attempts say where it stands now: `running` holds a worker for what is left of its attempt, `waiting-pr` holds
 * none and is decided at once, and attempts counts the runs it has had. Returns { all_land, wall_ms, cost_usd, landed }.
 */
export function simulate({ tasks, order, policy, route, otherRoute, workers = WORKERS, world }) {
  const byId = new Map(tasks.map((t) => [t.id, t])), rank = new Map(order.map((id, i) => [id, i]));
  const allowed = attemptsAllowed(policy), routeAt = (i) => (i < 2 ? route : otherRoute);
  const landed = new Set(), failed = new Set(), used = new Map(tasks.map((t) => [t.id, t.attempts ?? 0]));
  const pending = new Set(order), running = [];
  let now = 0, cost = 0;
  const settle = (task, success) => {
    if (success) { landed.add(task.id); pending.delete(task.id); return; }
    if (used.get(task.id) >= allowed) { failed.add(task.id); pending.delete(task.id); } else pending.add(task.id);
  };
  const begin = (task, elapsed = 0) => {
    const i = used.get(task.id), o = world(task, i, routeAt(i));
    used.set(task.id, i + 1);
    pending.delete(task.id);
    running.push({ task, o, end: now + Math.max(0, o.duration_ms - elapsed) });
  };
  // An attempt under way is the task's last counted one; a launch not yet recorded as one has none counted.
  const current = (t) => { used.set(t.id, Math.max(0, used.get(t.id) - 1)); return used.get(t.id); };
  for (const t of tasks) {
    if (t.state === 'running') { current(t); begin(t, t.elapsed_ms ?? 0); }
    else if (t.state === 'waiting-pr') { const i = current(t); used.set(t.id, i + 1); settle(t, world(t, i, routeAt(i)).success); }
  }
  const ready = (t) => t.depends_on.every((d) => !byId.has(d) || landed.has(d));
  for (;;) {
    for (const id of order) {
      if (running.length >= workers) break;
      if (pending.has(id) && ready(byId.get(id))) begin(byId.get(id));
    }
    if (!running.length) break;
    running.sort((a, b) => a.end - b.end || rank.get(a.task.id) - rank.get(b.task.id));
    const next = running.shift();
    now = next.end; cost += next.o.cost_usd;
    settle(next.task, next.o.success);
  }
  return { all_land: landed.size === tasks.length, wall_ms: now, cost_usd: cost, landed: [...landed] };
}

// ── the plans ──

const round = (v, places) => Number(v.toFixed(places));

/** One plan's score over the rollouts: Pr(all land within the limits), expected cost and wall clock. */
export function scorePlan({ tasks, order, policy, phi, route, otherRoute, workers = WORKERS, limits = {}, seed, rollouts = ROLLOUTS }) {
  const { budget_usd: budget = null, wall_clock_hours: hours = null, spent_usd: spent = 0, elapsed_hours: elapsed = 0 } = limits;
  let within = 0, cost = 0, wall = 0;
  for (let r = 0; r < rollouts; r++) {
    const o = simulate({ tasks, order, policy, route, otherRoute, workers, world: worldOf(phi, seed, r) });
    const total = spent + o.cost_usd, took = elapsed + o.wall_ms / 3_600_000;
    if (o.all_land && (budget === null || total <= budget) && (hours === null || took <= hours)) within++;
    cost += o.cost_usd; wall += o.wall_ms;
  }
  return { pr: within / rollouts, expected_cost_usd: cost / rollouts, expected_wall_ms: wall / rollouts };
}

/** Deduplicated candidates: [{ source, order }], where order is every schedulable task, then those already under way. */
function candidateOrders({ tasks, baseline, proposals, phi, route, seed }) {
  const started = new Set(tasks.filter((t) => t.state === 'running' || t.state === 'waiting-pr').map((t) => t.id));
  const ids = tasks.map((t) => t.id).filter((id) => !started.has(id));
  const known = new Set(ids);
  const seen = new Set(), out = [];
  const add = (source, order) => {
    const named = [...new Set(order)].filter((id) => known.has(id));
    const full = [...named, ...ids.filter((id) => !named.includes(id)), ...started];
    const key = full.join('\0');
    if (!seen.has(key)) { seen.add(key); out.push({ source, order: full }); }
  };
  add('most-unblocking', baseline);
  for (const [source, order] of Object.entries(proposals)) if (order) add(source, order);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const est = (id) => phi.estimate(byId.get(id).kind, route);
  const median = (id) => Math.exp(est(id).duration.mu);
  const success = (id) => est(id).alpha / (est(id).alpha + est(id).beta);
  const by = (score) => [...ids].sort((a, b) => score(a) - score(b));
  add('shortest-first', by(median));
  add('longest-first', by((id) => -median(id)));
  add('riskiest-first', by(success));
  // The longest expected path from a task through what waits on it.
  const waiters = new Map(tasks.map((t) => [t.id, tasks.filter((o) => o.depends_on.includes(t.id))]));
  const path = new Map();
  const pathOf = (id, trail = new Set()) => {
    if (path.has(id)) return path.get(id);
    if (trail.has(id)) return 0;
    const next = new Set(trail).add(id);
    const v = median(id) + Math.max(0, ...waiters.get(id).map((w) => pathOf(w.id, next)));
    path.set(id, v);
    return v;
  };
  add('critical-path', by((id) => -pathOf(id)));
  for (let n = 1; n <= SHUFFLES; n++) {
    const rng = generator(seed, 'shuffle', n), order = [...ids];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    add(`shuffle-${n}`, order);
  }
  return out;
}

const better = (a, b) => b.pr - a.pr || a.expected_cost_usd - b.expected_cost_usd || a.expected_wall_ms - b.expected_wall_ms || a.routes.length - b.routes.length;

/**
 * Score every candidate order × retry policy and keep the top three. tasks are those that can still land here:
 * [{ id, kind, depends_on, state, attempts, elapsed_ms }]. baseline is the launch order (scored with Retry-1 as `baseline`,
 * what today's loop does); proposals name other orders, { source: [ids] or null }. limits: { budget_usd, wall_clock_hours,
 * spent_usd, elapsed_hours }, a null limit not counting. Ranked by Pr, then expected cost, wall clock, fewer routes.
 */
export function selectPlans({ tasks, baseline, proposals = {}, observations, provider = 'claude', model = null, workers = WORKERS, limits = {}, seed, rollouts = ROLLOUTS }) {
  if (!Array.isArray(tasks) || !Array.isArray(baseline) || !Array.isArray(observations)) throw new Error('tasks, baseline and observations must be lists');
  if (!Number.isInteger(workers) || workers < 1) throw new Error(`workers must be a whole number above 0, not ${workers}`);
  if (!Number.isInteger(rollouts) || rollouts < 1) throw new Error(`rollouts must be a whole number above 0, not ${rollouts}`);
  if (!Number.isInteger(seed)) throw new Error(`seed must be a whole number, not ${seed}`);
  const phi = buildPhi(observations), route = routeOf(provider, model), otherRoute = otherFamilyRoute(phi, route);
  const common = { tasks, phi, route, otherRoute, workers, limits, seed, rollouts };
  const routesOf = (policy) => (policy === RETRY_1 ? [route] : [route, otherRoute]);
  const orders = candidateOrders({ tasks, baseline, proposals, phi, route, seed });
  const scored = orders.flatMap(({ source, order }) => POLICIES.map((policy) => ({ source, order, retry: policy, routes: routesOf(policy), ...scorePlan({ ...common, order, policy }) })));
  const show = ({ expected_wall_ms: ms, expected_cost_usd: usd, ...plan }) => ({ ...plan, pr: round(plan.pr, 4), expected_cost_usd: round(usd, 2), expected_wall_hours: round(ms / 3_600_000, 3) });
  const ranked = scored.map((plan, i) => [plan, i]).sort(([a, i], [b, j]) => better(a, b) || i - j).map(([plan]) => plan);
  return { seed, rollouts, workers, route, other_family_route: otherRoute, observations: phi.observations, limits, candidates: scored.length,
    cost_unknown_routes: [route, otherRoute].filter((r) => !phi.estimate(null, r).cost),
    plans: ranked.slice(0, TOP).map(show), baseline: show(scored.find((p) => p.source === 'most-unblocking' && p.retry === RETRY_1)) };
}
