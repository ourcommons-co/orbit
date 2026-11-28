#!/usr/bin/env node
// RS-MVROX0P4GQBJ. Pure and offline: builds the frozen query set from a query-log snapshot, and recomputes
// every figure in design-map-retrieval-fresh.md from the committed set, rankings and pooled judgments.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const ARMS = ['baseline', 'combined'];
export const MIN_QUERIES = 60;
export const CUTOFF = 5;
export const POOL_DEPTH = 10;
export const ALPHA = 0.05;
// A session that builds or tests the map: any of its queries is about the maps, their index or their models.
export const MAP_WORK = /design[-_ ]?map|project[-_ ]?map|knowledge (?:bank|base)|\breadmap|\bembedder|\brerank/i;
export const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const searchTools = new Set(['cli-search', 'search']);
const domainList = value => value === undefined ? [] : Array.isArray(value) ? [...value] : [value];

/** Where a logged search looked: the CLI's --map (design when absent), MCP's source (all when absent). */
export function scopeOf(row) {
  const p = row.parameters ?? {};
  const scope = row.tool === 'search' ? p.source ?? 'all' : p.map ?? 'design';
  if (!['design', 'project', 'all'].includes(scope)) throw new Error(`unknown scope: ${scope}`);
  return scope;
}

/** The frozen set: successful searches, map-work and repeat-only sessions dropped, first occurrence kept. */
export function buildSet(rows) {
  const ok = rows.filter(r => searchTools.has(r.tool) && !r.error && typeof r.query === 'string' && r.query.trim());
  const sessions = new Map();
  for (const r of ok) { if (!sessions.has(r.session_id)) sessions.set(r.session_id, []); sessions.get(r.session_id).push(r); }
  const excluded = new Map(), seenBefore = new Set();
  for (const [id, list] of sessions) {
    const keys = list.map(r => normalize(r.query));
    if (list.some(r => MAP_WORK.test(r.query))) excluded.set(id, 'map-work');
    else if (keys.every(k => seenBefore.has(k))) excluded.set(id, 'repeat-only');
    keys.forEach(k => seenBefore.add(k));
  }
  const kept = ok.filter(r => !excluded.has(r.session_id)), seen = new Set(), queries = [];
  let duplicates = 0;
  for (const r of kept) {
    const key = normalize(r.query);
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);
    const domain = domainList(r.parameters?.domain);
    queries.push({ id: `F${String(queries.length + 1).padStart(3, '0')}`, query: r.query.trim(), scope: scopeOf(r),
      ...(domain.length ? { domain } : {}), tool: r.tool, logged_hybrid: r.tool === 'search' || !!r.parameters?.hybrid });
  }
  const reasons = [...excluded.values()];
  return {
    counts: {
      log_rows: rows.length, successful_searches: ok.length, failed_searches: rows.filter(r => searchTools.has(r.tool) && r.error).length,
      sessions: sessions.size, excluded_sessions: { 'map-work': reasons.filter(r => r === 'map-work').length,
        'repeat-only': reasons.filter(r => r === 'repeat-only').length },
      excluded_rows: ok.length - kept.length, duplicates, kept_sessions: sessions.size - excluded.size, queries: queries.length,
    },
    enough: queries.length >= MIN_QUERIES, queries,
  };
}

// Pooled graded relevance: 2 useful (an agent would act on or cite it), 1 related, 0 not useful.
const gain = grade => 2 ** grade - 1;
export function dcg(grades, k = CUTOFF) {
  return grades.slice(0, k).reduce((sum, g, i) => sum + gain(g) / Math.log2(i + 2), 0);
}
/** nDCG@k against the ideal ordering of every pooled judgment for the query; zero when nothing is relevant. */
export function ndcg(ranked, labels, k = CUTOFF) {
  const ideal = dcg([...labels.values()].sort((a, b) => b - a), k);
  return ideal === 0 ? 0 : dcg(ranked.map(code => grade(labels, code)), k) / ideal;
}
function grade(labels, code) {
  if (!labels.has(code)) throw new Error(`unjudged entry in scored window: ${code}`);
  return labels.get(code);
}
export const hit = (ranked, labels, min = 2, k = CUTOFF) => ranked.slice(0, k).some(code => grade(labels, code) >= min);

const logChoose = (n, i) => { let s = 0; for (let j = 1; j <= i; j++) s += Math.log(n - i + j) - Math.log(j); return s; };
/** Exact two-sided McNemar: binomial(b+c, 1/2) on the discordant pairs. */
export function mcnemarExact(b, c) {
  const n = b + c, low = Math.min(b, c);
  if (n === 0) return 1;
  let tail = 0;
  for (let i = 0; i <= low; i++) tail += Math.exp(logChoose(n, i) - n * Math.LN2);
  return Math.min(1, 2 * tail);
}

const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
function arm(rows, id) {
  return { n: rows.length, ndcg5: mean(rows.map(r => r[id].ndcg5)), hit5: rows.filter(r => r[id].hit5).length,
    hit5_related: rows.filter(r => r[id].hit5_related).length, useful_in_top5: rows.reduce((s, r) => s + r[id].useful5, 0) };
}
function compare(rows) {
  const b = rows.filter(r => !r.baseline.hit5 && r.combined.hit5).length, c = rows.filter(r => r.baseline.hit5 && !r.combined.hit5).length;
  const better = rows.filter(r => r.combined.ndcg5 > r.baseline.ndcg5).length, worse = rows.filter(r => r.combined.ndcg5 < r.baseline.ndcg5).length;
  return { n: rows.length, baseline: arm(rows, 'baseline'), combined: arm(rows, 'combined'),
    hit5_gained: b, hit5_lost: c, mcnemar_p: mcnemarExact(b, c), ndcg5_better: better, ndcg5_worse: worse, ndcg5_tied: rows.length - better - worse };
}

/** Per-query scores and the summary every report figure comes from. */
export function summarize(set, rankings, judgments) {
  const ranked = new Map(rankings.queries.map(q => [q.id, q])), judged = new Map(judgments.queries.map(q => [q.id, q]));
  if (set.queries.length !== ranked.size || set.queries.length !== judged.size) throw new Error('set, rankings and judgments differ in size');
  const rows = set.queries.map(q => {
    const r = ranked.get(q.id), j = judged.get(q.id);
    if (!r || !j) throw new Error(`missing rankings or judgments for ${q.id}`);
    if (r.query !== q.query || j.query_sha256 !== sha(q.query)) throw new Error(`query text differs for ${q.id}`);
    const pool = poolOf(r);
    const labels = new Map(j.grades.map(g => [g.code, g.grade]));
    if (labels.size !== pool.length || !pool.every(code => labels.has(code))) throw new Error(`judgments do not cover the pool of ${q.id}`);
    if (![...labels.values()].every(g => [0, 1, 2].includes(g))) throw new Error(`invalid grade for ${q.id}`);
    const score = id => ({ ndcg5: ndcg(r.arms[id], labels), hit5: hit(r.arms[id], labels), hit5_related: hit(r.arms[id], labels, 1),
      useful5: r.arms[id].slice(0, CUTOFF).filter(code => labels.get(code) === 2).length });
    return { id: q.id, scope: q.scope, pool: pool.length, useful_in_pool: [...labels.values()].filter(g => g === 2).length,
      overlap5: r.arms.baseline.slice(0, CUTOFF).filter(code => r.arms.combined.slice(0, CUTOFF).includes(code)).length,
      baseline: score('baseline'), combined: score('combined') };
  });
  const byScope = Object.fromEntries(['design', 'project', 'all'].map(s => [s, compare(rows.filter(r => r.scope === s))]));
  return { overall: compare(rows), byScope, judged_entries: rows.reduce((s, r) => s + r.pool, 0),
    no_useful_in_pool: rows.filter(r => r.useful_in_pool === 0).length,
    identical_top5: rows.filter(r => { const a = ranked.get(r.id).arms; return a.baseline.slice(0, CUTOFF).join() === a.combined.slice(0, CUTOFF).join(); }).length,
    rows };
}
/** Every arm's top ten, deduplicated: the pooled entries the judge grades. */
export function poolOf(ranking) {
  return [...new Set(ARMS.flatMap(id => ranking.arms[id].slice(0, POOL_DEPTH)))];
}

/** The registered rule: all four conditions, or the production defaults stay. */
export function decide(summary) {
  const o = summary.overall, p = summary.byScope.project;
  const checks = {
    ndcg5_higher: o.combined.ndcg5 > o.baseline.ndcg5,
    hit5_higher: o.combined.hit5 > o.baseline.hit5,
    mcnemar_below_alpha: o.mcnemar_p < ALPHA,
    project_no_fall: p.combined.ndcg5 >= p.baseline.ndcg5 && p.combined.hit5 >= p.baseline.hit5,
  };
  return { checks, adopt: Object.values(checks).every(Boolean) };
}

const fixed = (x, d = 3) => x.toFixed(d);
const pct = (k, n) => `${k}/${n}`;
export function renderTables(summary, decision) {
  const lines = ['| Scope | Queries | Baseline nDCG@5 | Combined nDCG@5 | Baseline hit@5 | Combined hit@5 | Gained | Lost | McNemar p |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for (const [name, s] of [['all queries', summary.overall], ...Object.entries(summary.byScope).filter(([, v]) => v.n).map(([k, v]) => [`${k} scope`, v])])
    lines.push(`| ${name} | ${s.n} | ${fixed(s.baseline.ndcg5)} | ${fixed(s.combined.ndcg5)} | ${pct(s.baseline.hit5, s.n)} | ${pct(s.combined.hit5, s.n)} | ${s.hit5_gained} | ${s.hit5_lost} | ${fixed(s.mcnemar_p)} |`);
  const o = summary.overall;
  lines.push('', '| Diagnostic (all queries) | Baseline | Combined |', '|---|---:|---:|',
    `| hit@5, an entry graded 1 or 2 | ${pct(o.baseline.hit5_related, o.n)} | ${pct(o.combined.hit5_related, o.n)} |`,
    `| useful entries (grade 2) in the top five, summed | ${o.baseline.useful_in_top5} | ${o.combined.useful_in_top5} |`,
    '', `nDCG@5 per query: combined higher on ${o.ndcg5_better}, lower on ${o.ndcg5_worse}, tied on ${o.ndcg5_tied}. ` +
    `Judged entries: ${summary.judged_entries}; queries with no useful entry in the pool: ${summary.no_useful_in_pool}; ` +
    `identical top five in both arms: ${summary.identical_top5}.`,
    '', '| Rule condition | Holds |', '|---|---|',
    ...Object.entries(decision.checks).map(([k, v]) => `| ${k} | ${v ? 'yes' : 'no'} |`),
    `| **adopt the combined arm** | **${decision.adopt ? 'yes' : 'no'}** |`);
  return lines.join('\n');
}

const read = file => JSON.parse(readFileSync(file, 'utf8'));
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'set' && args.length === 2) {
    const bytes = readFileSync(args[0]), rows = bytes.toString('utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    const set = { version: 1, task: 'RS-MVROX0P4GQBJ', log_snapshot_sha256: sha(bytes),
      log_span: { first: rows[0]?.ts?.slice(0, 10), last: rows.at(-1)?.ts?.slice(0, 10) }, ...buildSet(rows) };
    writeFileSync(args[1], JSON.stringify(set, null, 2) + '\n');
    console.log(JSON.stringify({ ...set.counts, enough: set.enough, set_sha256: sha(readFileSync(args[1])) }, null, 2));
  } else if (cmd === 'report' && args.length === 3) {
    const summary = summarize(...args.map(read)), decision = decide(summary);
    console.log(renderTables(summary, decision));
    console.log('\n' + JSON.stringify({ set_sha256: sha(readFileSync(args[0])), rankings_sha256: sha(readFileSync(args[1])),
      judgments_sha256: sha(readFileSync(args[2])), overall: summary.overall, byScope: summary.byScope, decision }, null, 2));
  } else {
    console.error('usage: metrics.mjs set LOG_SNAPSHOT QUERIES_JSON | report QUERIES_JSON RANKINGS_JSON JUDGMENTS_JSON');
    process.exitCode = 2;
  }
}
