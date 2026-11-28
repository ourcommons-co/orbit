#!/usr/bin/env node
// T-MVRUOQDU6TZU. Pure and offline: recomputes every figure in design-map-jev-rerank-fresh.md from the committed
// fresh set, RS-MVROX0P4GQBJ's rankings and pooled judgments, the frozen candidate windows, the Jev results and
// replay, and the supplementary judgments of entries only a Jev arm surfaced.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha, ndcg, hit, mcnemarExact, CUTOFF } from '../design-map-retrieval-fresh/metrics.mjs';
import { designQueries, WINDOWS } from './candidates.mjs';
import { supplementaryTurns, checkPrompts } from './judge.mjs';
import { recompute } from '../../../experiments/jev/design-map-rerank-fresh.mjs';

export const PATHS = Object.freeze({
  set: 'docs/research/design-map-retrieval-fresh/queries.json',
  rankings: 'docs/research/design-map-retrieval-fresh/rankings.json',
  judgments: 'docs/research/design-map-retrieval-fresh/judgments.json',
  supplementary: 'docs/research/design-map-jev-rerank-fresh/judgments-jev.json',
});
/** Two Jev windows are each tested against the baseline: Bonferroni keeps the family-wise level at 0.05. */
export const ALPHA = 0.05 / WINDOWS.length;
export const P95_GATE_MS = 2000;
export const ARMS = ['baseline', ...WINDOWS.map(w => `jev-${w}`)];

const root = new URL('../../../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const digest = path => sha(readFileSync(new URL(path, root)));
export const JEV_RESULTS = 'experiments/jev/results/design-map-rerank-fresh.json';

/** The supplementary judgments must name the committed inputs they were judged from, and the reused judge. */
export function checkProvenance(supplementary, judgments = read(PATHS.judgments)) {
  const expected = { judge_model: judgments.judge_model, rubric_sha256: judgments.rubric_sha256, set_sha256: digest(PATHS.set),
    rankings_sha256: digest(PATHS.rankings), judgments_sha256: digest(PATHS.judgments), jev_results_sha256: digest(JEV_RESULTS) };
  for (const [k, v] of Object.entries(expected)) if (supplementary[k] !== v) throw new Error(`supplementary judgments: ${k} is not the committed input's`);
}
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

/** Scores every arm on the 60 design-scoped queries against the committed pool plus the supplementary grades. */
export function summarize({ set = read(PATHS.set), rankings = read(PATHS.rankings), judgments = read(PATHS.judgments),
  supplementary = read(PATHS.supplementary), jev = recompute(), provenance = true } = {}) {
  if (!jev.complete) return { complete: false, stop: jev.stop };
  if (provenance) checkProvenance(supplementary, judgments);
  const turns = supplementaryTurns(set, rankings, judgments, jev);
  const extra = new Map(supplementary.queries.map(r => [r.id, r]));
  // Registered: incomplete judgments adopt nothing, and the verdict is inconclusive.
  const missing = turns.filter(t => t.unjudged.length && !extra.has(t.id)).map(t => t.id);
  if (missing.length) return { complete: false, stop: `incomplete judgments: no turn for ${missing.join(', ')}` };
  const ranked = new Map(rankings.queries.map(q => [q.id, q])), judged = new Map(judgments.queries.map(q => [q.id, q]));
  let agree = 0, rejudged = 0;
  const shift = { up: 0, down: 0 };
  const rows = designQueries(set).map((q, i) => {
    const turn = turns[i], original = new Map(judged.get(q.id).grades.map(g => [g.code, g.grade])), labels = new Map(original);
    const s = extra.get(q.id);
    if (turn.unjudged.length) {
      if (s.query_sha256 !== sha(q.query)) throw new Error(`supplementary turn for ${q.id} judged another query`);
      if (JSON.stringify(s.unjudged) !== JSON.stringify(turn.unjudged)) throw new Error(`supplementary turn for ${q.id} judged other new entries`);
      if (JSON.stringify(s.grades.map(g => g.code)) !== JSON.stringify(turn.codes)) throw new Error(`supplementary turn for ${q.id} is not in the registered order`);
      for (const { code, grade } of s.grades) {
        if (![0, 1, 2].includes(grade)) throw new Error(`invalid grade for ${q.id}`);
        if (original.has(code)) { rejudged++; if (original.get(code) === grade) agree++; else shift[grade > original.get(code) ? 'up' : 'down']++; }
        else labels.set(code, grade);
      }
    } else if (s) throw new Error(`supplementary turn for ${q.id}, which had no unjudged entry`);
    const lists = { baseline: ranked.get(q.id).arms.baseline, ...Object.fromEntries(WINDOWS.map(w => [`jev-${w}`, jev.arms[w].rows[i].top10])) };
    // Only the top five is judged for a Jev arm, so only the top five is passed: nDCG@5 reads no further.
    const score = list => { const top = list.slice(0, CUTOFF); return { ndcg5: ndcg(top, labels), hit5: hit(top, labels),
      hit5_related: hit(top, labels, 1), useful5: top.filter(code => labels.get(code) === 2).length }; };
    // Unregistered sensitivity: every grade from the one turn that judged the query's whole extended pool together.
    const single = s ? new Map(s.grades.map(g => [g.code, g.grade])) : original;
    const oneTurn = list => { const top = list.slice(0, CUTOFF); return { ndcg5: ndcg(top, single), hit5: hit(top, single) }; };
    // A Jev top five whose fifth and sixth Nouls tie was cut by fused order, as registered.
    const tied = Object.fromEntries(WINDOWS.map(w => { const v = jev.arms[w].rows[i].scores.filter(x => x !== null).sort((a, b) => b - a); return [w, v[CUTOFF - 1] === v[CUTOFF]]; }));
    return { id: q.id, unjudged: turn.unjudged.length, useful_in_pool: [...labels.values()].filter(g => g === 2).length,
      baseline_original: { ndcg5: ndcg(lists.baseline.slice(0, CUTOFF), original), hit5: hit(lists.baseline, original) },
      one_turn: Object.fromEntries(ARMS.map(a => [a, oneTurn(lists[a])])), tied,
      ...Object.fromEntries(ARMS.map(a => [a, score(lists[a])])) };
  });
  const arm = a => ({ ndcg5: mean(rows.map(r => r[a].ndcg5)), hit5: rows.filter(r => r[a].hit5).length,
    hit5_related: rows.filter(r => r[a].hit5_related).length, useful_in_top5: rows.reduce((s, r) => s + r[a].useful5, 0) });
  const compare = (a, b) => {
    const gained = rows.filter(r => r[a].hit5 && !r[b].hit5).length, lost = rows.filter(r => !r[a].hit5 && r[b].hit5).length;
    return { gained, lost, mcnemar_p: mcnemarExact(gained, lost), ndcg5_better: rows.filter(r => r[a].ndcg5 > r[b].ndcg5).length,
      ndcg5_worse: rows.filter(r => r[a].ndcg5 < r[b].ndcg5).length };
  };
  return { complete: true, n: rows.length, arms: Object.fromEntries(ARMS.map(a => [a, arm(a)])),
    vs_baseline: Object.fromEntries(WINDOWS.map(w => [w, compare(`jev-${w}`, 'baseline')])), deeper: compare(`jev-${WINDOWS[1]}`, `jev-${WINDOWS[0]}`),
    baseline_original: { ndcg5: mean(rows.map(r => r.baseline_original.ndcg5)), hit5: rows.filter(r => r.baseline_original.hit5).length },
    unjudged: { entries: rows.reduce((s, r) => s + r.unjudged, 0), queries: rows.filter(r => r.unjudged).length,
      grades: [0, 1, 2].map(g => supplementary.queries.flatMap(s => s.grades.filter(x => s.unjudged.includes(x.code) && x.grade === g)).length) },
    rejudged: { entries: rejudged, agree, ...shift }, no_useful_in_pool: rows.filter(r => r.useful_in_pool === 0).length,
    judge_cost_usd: supplementary.all_attempts_cost_usd, jev: Object.fromEntries(WINDOWS.map(w => [w, jev.arms[w].figures])),
    tied_at_cut: Object.fromEntries(WINDOWS.map(w => [w, rows.filter(r => r.tied[w]).length])),
    one_turn: { arms: Object.fromEntries(ARMS.map(a => [a, { ndcg5: mean(rows.map(r => r.one_turn[a].ndcg5)), hit5: rows.filter(r => r.one_turn[a].hit5).length }])),
      vs_baseline: Object.fromEntries(WINDOWS.map(w => { const a = `jev-${w}`, gained = rows.filter(r => r.one_turn[a].hit5 && !r.one_turn.baseline.hit5).length,
        lost = rows.filter(r => !r.one_turn[a].hit5 && r.one_turn.baseline.hit5).length; return [w, { gained, lost, mcnemar_p: mcnemarExact(gained, lost) }]; })) },
    rows };
}

/** The registered rule, per window; both qualifying, the deeper window only on more hits. */
export function decide(summary) {
  if (!summary.complete) return { verdict: 'inconclusive', reason: summary.stop, windows: {} };
  const windows = Object.fromEntries(WINDOWS.map(w => {
    const a = summary.arms[`jev-${w}`], b = summary.arms.baseline, c = summary.vs_baseline[w];
    const checks = { hit5_higher: a.hit5 > b.hit5, mcnemar_below_alpha: c.mcnemar_p < ALPHA, ndcg5_higher: a.ndcg5 > b.ndcg5,
      p95_under_gate: summary.jev[w].end_to_end_ms.p95 < P95_GATE_MS, all_pairs_scored: summary.jev[w].unscored === 0 };
    return [w, { checks, qualifies: Object.values(checks).every(Boolean) }];
  }));
  const qualifying = WINDOWS.filter(w => windows[w].qualifies);
  const pick = qualifying.length === 2
    ? (summary.arms[`jev-${WINDOWS[1]}`].hit5 > summary.arms[`jev-${WINDOWS[0]}`].hit5 ? WINDOWS[1] : WINDOWS[0]) : qualifying[0] ?? null;
  return { verdict: pick ? `adopt jev-${pick}` : 'keep MiniLM', windows };
}

const f3 = x => x.toFixed(3), ms = x => x.toFixed(0);
export function renderTables(summary, decision) {
  if (!summary.complete) return `Inconclusive: the Jev run stopped (${summary.stop}).`;
  const n = summary.n, a = summary.arms, lines = [
    '| Arm | nDCG@5 | hit@5 | Gained | Lost | McNemar p | hit@5, grade ≥ 1 | Useful in top five |', '|---|---:|---:|---:|---:|---:|---:|---:|',
    `| baseline (hybrid + MiniLM stub) | ${f3(a.baseline.ndcg5)} | ${a.baseline.hit5}/${n} | | | | ${a.baseline.hit5_related}/${n} | ${a.baseline.useful_in_top5} |`];
  for (const w of WINDOWS) {
    const x = a[`jev-${w}`], c = summary.vs_baseline[w];
    lines.push(`| jev, window ${w} | ${f3(x.ndcg5)} | ${x.hit5}/${n} | ${c.gained} | ${c.lost} | ${f3(c.mcnemar_p)} | ${x.hit5_related}/${n} | ${x.useful_in_top5} |`);
  }
  lines.push('', '| Jev window | Requests | Unscored | First stage p95 ms | Fan-out p50 ms | Fan-out p95 ms | End-to-end p50 ms | End-to-end p95 ms | Request p95 ms | In flight | Provider USD | USD per query |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const w of WINDOWS) {
    const j = summary.jev[w];
    lines.push(`| ${w} | ${j.requests} | ${j.unscored} | ${ms(j.first_stage_ms.p95)} | ${ms(j.fan_out_ms.p50)} | ${ms(j.fan_out_ms.p95)} | ${ms(j.end_to_end_ms.p50)} | ${ms(j.end_to_end_ms.p95)} | ${ms(j.request_ms.p95)} | ${j.max_in_flight} | ${j.provider_cost_usd.toFixed(4)} | ${j.usd_per_query.toFixed(5)} |`);
  }
  const u = summary.unjudged, r = summary.rejudged, d = summary.deeper;
  lines.push('', `Unjudged entries in a Jev arm's top five: ${u.entries}, over ${u.queries} of ${n} queries; graded 0/1/2: ${u.grades.join('/')}. ` +
    `Pooled entries re-graded alongside them: ${r.entries}, same grade on ${r.agree} (${r.up} higher, ${r.down} lower). ` +
    `Baseline on the committed pool alone: nDCG@5 ${f3(summary.baseline_original.ndcg5)}, hit@5 ${summary.baseline_original.hit5}/${n}. ` +
    `Window ${WINDOWS[1]} against window ${WINDOWS[0]}: ${d.gained} gained, ${d.lost} lost (McNemar p ${f3(d.mcnemar_p)}). ` +
    `Queries with no useful entry in the extended pool: ${summary.no_useful_in_pool}. Supplementary judge cost: USD ${summary.judge_cost_usd.toFixed(2)}.`,
  '', WINDOWS.map(w => { const c = summary.vs_baseline[w]; return `Window ${w}: nDCG@5 higher than the baseline on ${c.ndcg5_better} queries, lower on ${c.ndcg5_worse}; a Noul tie between ranks 5 and 6, cut by fused order, on ${summary.tied_at_cut[w]}.`; }).join(' '),
  '', '| One-turn labels (unregistered sensitivity) | nDCG@5 | hit@5 | Gained | Lost | McNemar p |', '|---|---:|---:|---:|---:|---:|',
  `| baseline | ${f3(summary.one_turn.arms.baseline.ndcg5)} | ${summary.one_turn.arms.baseline.hit5}/${n} | | | |`,
  ...WINDOWS.map(w => { const x = summary.one_turn.arms[`jev-${w}`], c = summary.one_turn.vs_baseline[w];
    return `| jev, window ${w} | ${f3(x.ndcg5)} | ${x.hit5}/${n} | ${c.gained} | ${c.lost} | ${f3(c.mcnemar_p)} |`; }),
  '', '| Rule condition | ' + WINDOWS.map(w => `window ${w}`).join(' | ') + ' |', '|---|' + WINDOWS.map(() => '---|').join(''),
  ...Object.keys(decision.windows[WINDOWS[0]].checks).map(k => `| ${k} | ${WINDOWS.map(w => decision.windows[w].checks[k] ? 'yes' : 'no').join(' | ')} |`),
  `| **qualifies** | ${WINDOWS.map(w => `**${decision.windows[w].qualifies ? 'yes' : 'no'}**`).join(' | ')} |`, '', `Verdict: **${decision.verdict}**.`);
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--map');
  if (at !== -1) {
    const checked = checkPrompts(resolve(process.argv[at + 1]), { set: read(PATHS.set), rankings: read(PATHS.rankings), judgments: read(PATHS.judgments), supplementary: read(PATHS.supplementary) });
    console.error(`prompts: ${checked} supplementary turns match the frozen map`);
  }
  const summary = summarize(), decision = decide(summary);
  console.log(renderTables(summary, decision));
  const { rows, ...rest } = summary;
  console.log('\n' + JSON.stringify({ ...rest, decision }, null, 2));
}
