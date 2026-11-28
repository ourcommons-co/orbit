#!/usr/bin/env node
// T-MVSRHPC595QM. Pure and offline: the registered power calculation, and every figure in
// design-map-jev-rerank-larger.md recomputed from the committed set, windows, Jev results and replay, and pooled
// judgments.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha, ndcg, hit, mcnemarExact, CUTOFF } from '../design-map-retrieval-fresh/metrics.mjs';
import { SIZE, FLOOR } from './set.mjs';
import { pools, provenance, checkPrompts } from './judge.mjs';
import { recompute, loadInputs, PATHS as JEV } from '../../../experiments/jev/design-map-rerank-larger.mjs';

export const PATHS = Object.freeze({ ...JEV, judgments: 'docs/research/design-map-jev-rerank-larger/judgments.json' });
/** One Jev window is tested against the baseline, so no correction. */
export const ALPHA = 0.05;
export const TARGET_POWER = 0.8;
export const P95_GATE_MS = 2000;
/** T-MVRUOQDU6TZU's window 50 against the baseline, per 60 queries: the assumed discordant rates. */
export const ASSUMED = Object.freeze({ gained: 11, lost: 4, per: 60 });
export const ARMS = ['baseline', 'jev'];

const lf = [0]; for (let i = 1; i <= 2000; i++) lf[i] = lf[i - 1] + Math.log(i);
const logChoose = (n, k) => lf[n] - lf[k] - lf[n - k];
/**
 * Exact power of the registered hit@5 test over n queries: each query independently gained, lost or concordant at
 * the given rates, and the test passes when Jev gains more than it loses and the exact McNemar p is below alpha.
 */
export function power(n, { gained = ASSUMED.gained / ASSUMED.per, lost = ASSUMED.lost / ASSUMED.per, alpha = ALPHA } = {}) {
  const d = gained + lost, q = gained / d;
  let p = 0;
  for (let k = 1; k <= n; k++) {
    const pk = Math.exp(logChoose(n, k) + k * Math.log(d) + (n - k) * Math.log(1 - d));
    for (let g = Math.floor(k / 2) + 1; g <= k; g++) if (mcnemarExact(g, k - g) < alpha) p += pk * Math.exp(logChoose(k, g) + g * Math.log(q) + (k - g) * Math.log(1 - q));
  }
  return p;
}

/**
 * Session-clustered sensitivity: an exact sign-flip test that swaps the arms for a whole session's queries at once.
 * Each session contributes its gained less its lost queries; p is the share of the 2^sessions sign patterns whose sum
 * is at least as far from zero as the observed one. With one query per session it is the exact McNemar test.
 */
export function clusteredSignFlip(perSession) {
  const observed = Math.abs(perSession.reduce((a, b) => a + b, 0));
  let dist = new Map([[0, 1]]);
  for (const x of perSession.filter(v => v !== 0)) {
    const next = new Map();
    for (const [s, p] of dist) for (const t of [s + x, s - x]) next.set(t, (next.get(t) ?? 0) + p / 2);
    dist = next;
  }
  let p = 0;
  for (const [s, q] of dist) if (Math.abs(s) >= observed) p += q;
  return Math.min(1, p);
}

const root = new URL('../../../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

/** Scores both arms on every frozen query against its pooled one-turn grades. */
export function summarize({ set = read(PATHS.set), inputs, jev, judgments = read(PATHS.judgments), checkProvenance = true } = {}) {
  if (!set.runs) return { complete: false, stop: `the frozen set holds ${set.counts.eligible} eligible queries, below the registered floor of ${FLOOR}` };
  inputs ??= loadInputs(); jev ??= recompute();
  if (!jev.complete) return { complete: false, stop: `the Jev run stopped (${jev.stop})` };
  if (checkProvenance) {
    const expected = provenance();
    for (const [k, v] of Object.entries(expected)) if (judgments[k] !== v) throw new Error(`judgments: ${k} is not the committed input's`);
  }
  const turns = pools(inputs, jev), done = new Map(judgments.queries.map(r => [r.id, r]));
  // Registered: incomplete judgments adopt nothing, and the verdict is inconclusive.
  const missing = turns.filter(t => !done.has(t.id)).map(t => t.id);
  if (missing.length) return { complete: false, stop: `incomplete judgments: no turn for ${missing.join(', ')}` };
  if (done.size !== turns.length) throw new Error('judgments for queries outside the set');
  const rows = turns.map((t, i) => {
    const j = done.get(t.id), q = inputs.queries[i];
    if (j.query_sha256 !== sha(q.query)) throw new Error(`the turn for ${t.id} judged another query`);
    if (JSON.stringify(j.grades.map(g => g.code)) !== JSON.stringify(t.codes)) throw new Error(`the turn for ${t.id} is not its pool in the registered order`);
    if (!j.grades.every(g => [0, 1, 2].includes(g.grade))) throw new Error(`invalid grade for ${t.id}`);
    const labels = new Map(j.grades.map(g => [g.code, g.grade]));
    const score = list => ({ ndcg5: ndcg(list, labels), hit5: hit(list, labels), hit5_related: hit(list, labels, 1),
      useful5: list.filter(code => labels.get(code) === 2).length });
    // A Jev top five whose fifth and sixth Nouls tie was cut by fused order, as registered.
    const nouls = jev.rows[i].scores.filter(x => x !== null).sort((a, b) => b - a);
    return { id: t.id, session: q.session, pool: t.codes.length, useful_in_pool: [...labels.values()].filter(g => g === 2).length,
      overlap5: t.arms.jev.filter(code => t.arms.baseline.includes(code)).length, tied: nouls[CUTOFF - 1] === nouls[CUTOFF],
      baseline: score(t.arms.baseline), jev: score(t.arms.jev) };
  });
  const arm = a => ({ ndcg5: mean(rows.map(r => r[a].ndcg5)), hit5: rows.filter(r => r[a].hit5).length,
    hit5_related: rows.filter(r => r[a].hit5_related).length, useful_in_top5: rows.reduce((s, r) => s + r[a].useful5, 0) });
  const gainedRow = r => r.jev.hit5 && !r.baseline.hit5, lostRow = r => !r.jev.hit5 && r.baseline.hit5;
  const gained = rows.filter(gainedRow).length, lost = rows.filter(lostRow).length;
  const sessions = new Map();
  for (const r of rows) sessions.set(r.session, [...(sessions.get(r.session) ?? []), r]);
  const perSession = [...sessions.values()].map(list => list.filter(gainedRow).length - list.filter(lostRow).length);
  const sizes = [...sessions.values()].map(l => l.length);
  return { complete: true, n: rows.length, arms: Object.fromEntries(ARMS.map(a => [a, arm(a)])),
    vs_baseline: { gained, lost, mcnemar_p: mcnemarExact(gained, lost), ndcg5_better: rows.filter(r => r.jev.ndcg5 > r.baseline.ndcg5).length,
      ndcg5_worse: rows.filter(r => r.jev.ndcg5 < r.baseline.ndcg5).length },
    clustered: { sessions: sessions.size, multi_query_sessions: sizes.filter(s => s > 1).length, largest: Math.max(...sizes),
      discordant_sessions: perSession.filter(v => v !== 0).length, p: clusteredSignFlip(perSession) },
    power_at_n: power(rows.length), pooled_entries: rows.reduce((s, r) => s + r.pool, 0),
    grades: [0, 1, 2].map(g => judgments.queries.reduce((s, j) => s + j.grades.filter(x => x.grade === g).length, 0)),
    no_useful_in_pool: rows.filter(r => r.useful_in_pool === 0).length, identical_top5: rows.filter(r => r.overlap5 === CUTOFF).length,
    tied_at_cut: rows.filter(r => r.tied).length, judge_cost_usd: judgments.all_attempts_cost_usd, jev: jev.figures, rows };
}

/** The registered rule: Jev at window 50 qualifies only if every condition holds. */
export function decide(summary) {
  if (!summary.complete) return { verdict: 'inconclusive', reason: summary.stop, checks: {} };
  const a = summary.arms.jev, b = summary.arms.baseline;
  const checks = { hit5_higher: a.hit5 > b.hit5, mcnemar_below_alpha: summary.vs_baseline.mcnemar_p < ALPHA, ndcg5_higher: a.ndcg5 > b.ndcg5,
    p95_under_gate: summary.jev.end_to_end_ms.p95 < P95_GATE_MS, all_pairs_scored: summary.jev.unscored === 0 };
  return { verdict: Object.values(checks).every(Boolean) ? 'adopt jev-50' : 'keep MiniLM', checks };
}

const f3 = x => x.toFixed(3), ms = x => x.toFixed(0), pv = x => x < 0.001 ? x.toExponential(1) : x.toFixed(3);
export function renderTables(summary, decision) {
  if (!summary.complete) return `Inconclusive: ${summary.stop}. Verdict: **keep MiniLM**.`;
  const n = summary.n, a = summary.arms, c = summary.vs_baseline, j = summary.jev, k = summary.clustered;
  return ['| Arm | nDCG@5 | hit@5 | Gained | Lost | McNemar p | Session-clustered p | hit@5, grade ≥ 1 | Useful in top five |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
    `| baseline (hybrid + MiniLM stub) | ${f3(a.baseline.ndcg5)} | ${a.baseline.hit5}/${n} | | | | | ${a.baseline.hit5_related}/${n} | ${a.baseline.useful_in_top5} |`,
    `| jev, window 50 | ${f3(a.jev.ndcg5)} | ${a.jev.hit5}/${n} | ${c.gained} | ${c.lost} | ${pv(c.mcnemar_p)} | ${pv(k.p)} | ${a.jev.hit5_related}/${n} | ${a.jev.useful_in_top5} |`,
    '', '| Requests | Unscored | First stage p95 ms | Fan-out p50 ms | Fan-out p95 ms | End-to-end p50 ms | End-to-end p95 ms | Request p95 ms | In flight | Provider USD | USD per query |',
    '|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    `| ${j.requests} | ${j.unscored} | ${ms(j.first_stage_ms.p95)} | ${ms(j.fan_out_ms.p50)} | ${ms(j.fan_out_ms.p95)} | ${ms(j.end_to_end_ms.p50)} | ${ms(j.end_to_end_ms.p95)} | ${ms(j.request_ms.p95)} | ${j.max_in_flight} | ${j.provider_cost_usd.toFixed(4)} | ${j.usd_per_query.toFixed(5)} |`,
    '', `Pooled entries: ${summary.pooled_entries} over ${n} queries, graded 0/1/2: ${summary.grades.join('/')}. ` +
    `Queries with no useful entry in the pool: ${summary.no_useful_in_pool}. Identical top five in both arms: ${summary.identical_top5}. ` +
    `nDCG@5 higher than the baseline on ${c.ndcg5_better} queries, lower on ${c.ndcg5_worse}. ` +
    `A Noul tie between ranks 5 and 6, cut by fused order, on ${summary.tied_at_cut}. ` +
    `Sessions: ${k.sessions}, ${k.multi_query_sessions} with more than one query (largest ${k.largest}); ${k.discordant_sessions} with a net gain or loss. ` +
    `Power at ${n} queries and the assumed rates: ${f3(summary.power_at_n)}. Judge cost: USD ${summary.judge_cost_usd.toFixed(2)}.` +
    (j.segments ? ` Requests sent, both segments: ${j.requests_sent}. Fan-out p50/p95 by segment: ${j.segments.map(g => `${g.queries} queries ${ms(g.fan_out_ms.p50)}/${ms(g.fan_out_ms.p95)} ms`).join(', ')}.` : ''),
    '', '| Rule condition | Holds |', '|---|---|',
    ...Object.entries(decision.checks).map(([key, v]) => `| ${key} | ${v ? 'yes' : 'no'} |`),
    `| **qualifies** | **${decision.verdict === 'adopt jev-50' ? 'yes' : 'no'}** |`, '', `Verdict: **${decision.verdict}**.`].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === 'power') {
    for (const n of [60, 120, FLOOR - 1, FLOOR, SIZE]) console.log(`${n} queries: power ${f3(power(n))} at alpha ${ALPHA}`);
  } else {
    const at = args.indexOf('--map');
    if (at !== -1) console.error(`prompts: ${checkPrompts(resolve(args[at + 1]), read(PATHS.judgments))} turns match the frozen map`);
    const summary = summarize(), decision = decide(summary);
    console.log(renderTables(summary, decision));
    const { rows, ...rest } = summary;
    console.log('\n' + JSON.stringify({ set_sha256: sha(readFileSync(new URL(PATHS.set, root))), ...rest, decision }, null, 2));
  }
}
