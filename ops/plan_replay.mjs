#!/usr/bin/env node
// plan_replay.mjs: the projected plans' qualifying test, offline over past drains (T-MW4MLLC07S2F; docs/DRAIN.md, "The
// projected plans"). For each ended drain, Φ is built without that drain's tasks, the selector picks a plan, and two things
// are compared with what happened:
//   beats       the selected order finishes sooner than the historical one, each scheduled over the attempts the drain
//               really had (their durations and outcomes), under the historical retry rule; a tie is not a win
//   calibration the mean Pr the selector gives the plan that ran, against the share of drains where it did land everything
//               within their recorded limits
// Qualified: at least 20 drains, beats on at least 60% of them, calibration within 15 percentage points.
//
//   node ops/plan_replay.mjs [--seed n] [--json]
// Exit 0 qualified, 1 not qualified (the report says why), 2 it could not run. Reads only; costs no tokens.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { mainCheckout } from '../plugin/lib/config.mjs';
import { isMain } from '../lib/is-main.mjs';
import { backlogOf, ledger } from './backlog_cli.mjs';
import { listRuns } from './dispatch_headless.mjs';
import { RETRY_1, buildPhi, observationsOf, otherFamilyRoute, readHistory, routeOf, scorePlan, seedFrom, selectPlans, simulate } from './plan_select.mjs';

export const REQUIRED = { drains: 20, beat_rate: 0.6, gap: 0.15 };
const HOUR = 3_600_000;
const round = (v, places = 3) => Number(v.toFixed(places));

/** A drain's launches as they happened, task to its attempts in order. Null when one has not settled. */
function attemptsByTask(attempts) {
  const out = new Map();
  for (const a of [...attempts].sort((x, y) => x.n - y.n)) {
    if (!['landed', 'ended'].includes(a.outcome)) { if (a.outcome === 'live' || a.outcome === 'launching') return null; continue; }
    const ms = Date.parse(a.ended) - Date.parse(a.at);
    if (!Number.isFinite(ms)) return null;
    out.set(a.task, [...(out.get(a.task) ?? []), { success: a.outcome === 'landed', duration_ms: Math.max(0, ms), cost_usd: 0, run: a.run }]);
  }
  return out;
}

/**
 * One past drain: { drain, tasks, historical, selected, retry, pr_historical, pr_selected, wall_hours_*, beats, tie,
 * realised }, or { drain, skipped } when it cannot be replayed. drain: { id, limits, ended, started }; attempts: its rows;
 * rows: every task row; history: readHistory's.
 */
export function replayDrain({ drain, attempts, rows, history, seed = seedFrom(drain.id) }) {
  if (!drain.ended) return { drain: drain.id, skipped: 'it has not ended' };
  const seen = attemptsByTask(attempts);
  if (!seen) return { drain: drain.id, skipped: 'an attempt has not settled' };
  if (!seen.size) return { drain: drain.id, skipped: 'it launched nothing' };
  const historical = [...seen.keys()], mine = new Set(historical), byId = new Map(rows.map((r) => [r.id, r]));
  // Φ without this drain's tasks: the selector must not have seen the outcomes it is judged on.
  const observations = observationsOf({ runs: history.runs.filter((r) => !mine.has(r.task)), attempts: history.attempts.filter((a) => !mine.has(a.task)), rows: rows.filter((r) => !mine.has(r.id)) });
  const tasks = historical.map((id) => ({ id, kind: byId.get(id)?.kind ?? null, depends_on: byId.get(id)?.depends_on ?? [], state: 'free', attempts: 0 }));
  const workers = drain.limits?.workers ?? 2, provider = drain.limits?.provider ?? 'claude';
  const limits = { budget_usd: drain.limits?.budget_usd ?? null, wall_clock_hours: drain.limits?.wall_clock_hours ?? null };
  const choice = selectPlans({ tasks, baseline: historical, observations, provider, workers, limits, seed });
  const [top] = choice.plans;
  const costOf = (run) => history.runs.find((r) => r.id === run)?.cost_usd ?? 0;
  const world = (task, i) => { const a = seen.get(task.id)[i]; return a ? { ...a, cost_usd: costOf(a.run) } : { success: false, duration_ms: 0, cost_usd: 0 }; };
  const replay = (order) => simulate({ tasks, order, policy: RETRY_1, route: 'observed', otherRoute: 'observed', workers, world });
  const then = replay(historical), now = replay(top.order);
  const phi = buildPhi(observations), route = routeOf(provider);
  const pr = scorePlan({ tasks, order: historical, policy: RETRY_1, phi, route, otherRoute: otherFamilyRoute(phi, route), workers, limits, seed }).pr;
  const spent = [...seen.values()].flat().reduce((n, a) => n + costOf(a.run), 0);
  const took = (Date.parse(drain.ended) - Date.parse(drain.started)) / HOUR;
  const realised = [...seen.values()].every((list) => list.at(-1).success) && (limits.budget_usd === null || spent <= limits.budget_usd) && (limits.wall_clock_hours === null || took <= limits.wall_clock_hours);
  return { drain: drain.id, tasks: tasks.length, historical, selected: top.order, retry: top.retry, pr_historical: pr, pr_selected: top.pr,
    wall_hours_historical: round(then.wall_ms / HOUR), wall_hours_selected: round(now.wall_ms / HOUR), beats: now.wall_ms < then.wall_ms, tie: now.wall_ms === then.wall_ms, realised };
}

/** The verdict over the replayed drains: every threshold's figure, qualified, and each reason it is not. */
export function qualify(results) {
  const done = results.filter((r) => !r.skipped), n = done.length;
  const share = (fn) => (n ? done.filter(fn).length / n : 0);
  const beatRate = share((r) => r.beats), realisedRate = share((r) => r.realised);
  const meanPr = n ? done.reduce((s, r) => s + r.pr_historical, 0) / n : 0;
  const gap = round(Math.abs(meanPr - realisedRate), 6);
  const why = [
    n < REQUIRED.drains && `only ${n} of the ${REQUIRED.drains} drains the test needs have ended`,
    beatRate < REQUIRED.beat_rate && `beats history on ${round(beatRate * 100, 1)}% of drains, under ${REQUIRED.beat_rate * 100}%`,
    gap > REQUIRED.gap && `Pr is ${round(gap * 100, 1)} pp from what landed, over ${REQUIRED.gap * 100} pp`,
  ].filter(Boolean);
  return { drains: n, skipped: results.length - n, beats: done.filter((r) => r.beats).length, ties: done.filter((r) => r.tie).length, beat_rate: round(beatRate),
    mean_pr: round(meanPr), realised_rate: round(realisedRate), gap_pp: round(gap * 100, 1), required: REQUIRED, qualified: !why.length, why };
}

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const readLines = (file) => { try { return readFileSync(file, 'utf8').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); } catch { return []; } };

function text({ results, verdict }) {
  const row = (r) => (r.skipped ? `  ${r.drain}: skipped, ${r.skipped}`
    : `  ${r.drain}: ${r.tasks} task(s), ${r.beats ? 'beats' : r.tie ? 'ties' : 'loses to'} history (${r.wall_hours_selected} h against ${r.wall_hours_historical} h), Pr ${r.pr_historical}, ${r.realised ? 'landed' : 'did not land'}`);
  return `${[
    `replay of ${verdict.drains} drain(s): ${verdict.qualified ? 'qualified' : 'not qualified'}`, ...results.map(row),
    `beats ${verdict.beats}, ties ${verdict.ties} (${verdict.beat_rate * 100}%, needs ${REQUIRED.beat_rate * 100}%); mean Pr ${verdict.mean_pr} against ${verdict.realised_rate} landed (${verdict.gap_pp} pp, needs at most ${REQUIRED.gap * 100})`,
    ...verdict.why.map((w) => `not qualified: ${w}`),
  ].join('\n')}\n`;
}

export function main(argv, env = process.env) {
  let o;
  try { ({ values: o } = parseArgs({ args: argv, options: { seed: { type: 'string' }, json: { type: 'boolean' } } })); }
  catch (e) { process.stderr.write(`plan_replay: ${e.message}\n`); return 2; }
  const seed = o.seed === undefined ? undefined : Number(o.seed);
  if (seed !== undefined && !Number.isInteger(seed)) { process.stderr.write('plan_replay: --seed takes a whole number\n'); return 2; }
  const main_ = mainCheckout(process.cwd());
  if (!main_) { process.stderr.write('plan_replay: run it inside a project adopted with .orbit/config.json\n'); return 2; }
  const state = env.ORBIT_STATE_DIR ?? join(main_, '.orbit'), root = join(state, 'drain');
  if (!existsSync(root)) { process.stderr.write(`plan_replay: no drains to replay: ${root} does not exist\n`); return 2; }
  const rows = ledger(backlogOf(main_, env)).all;
  const history = readHistory(state, listRuns(join(state, 'dispatch')));
  const results = readdirSync(root).filter((name) => existsSync(join(root, name, 'drain.json'))).map((name) => {
    const drain = readJson(join(root, name, 'drain.json'));
    if (!drain) return { drain: name, skipped: 'its drain.json cannot be read' };
    return replayDrain({ drain, attempts: readLines(join(root, name, 'attempts.jsonl')), rows, history, seed });
  });
  const verdict = qualify(results);
  process.stdout.write(o.json ? `${JSON.stringify({ results, verdict }, null, 2)}\n` : text({ results, verdict }));
  return verdict.qualified ? 0 : 1;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
