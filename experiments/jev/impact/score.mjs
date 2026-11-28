#!/usr/bin/env node
// The Morse impact replay's score, by the rules registered in docs/research/morse-impact.md before any label. Everything
// is recomputed offline from the committed sample, labels and answers. With no flag it fits the thresholds and prints the
// fitting half; --open writes the held-out result once.
// Usage: node experiments/jev/impact/score.mjs [--open docs/research/morse-impact/result.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { jevUsd } from '../../../lib/router/jev-meter.mjs';
import { wilson } from '../results.mjs';

const SEED = 20261124, RESAMPLES = 2000;
const sum = (rows) => rows.reduce((s, r) => s + r.weight, 0);
const impacts = (rows) => rows.filter((r) => r.verdict === 'impact');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The highest threshold at which weighted recall over the rows' impacts is at least 0.95. */
export function fitThreshold(rows) {
  const real = impacts(rows), total = sum(real);
  const at = [...new Set(real.map((r) => r.q))].sort((a, b) => b - a).find((t) => sum(real.filter((r) => r.q >= t)) / total >= 0.95);
  if (at === undefined) throw new Error('no impact to fit on');
  return at;
}

/** Weighted recall and precision at a threshold, recall's Wilson interval on counts and its bootstrap over receivers. */
export function measure(all, threshold) {
  const rows = all.filter((r) => r.verdict !== 'unknown'), real = impacts(rows), told = rows.filter((r) => r.q >= threshold), found = impacts(told);
  const recallOf = (xs) => (sum(xs) ? sum(xs.filter((r) => r.q >= threshold)) / sum(xs) : null);
  const groups = [...Map.groupBy(rows, (r) => r.receiver.id).values()], rand = mulberry32(SEED), draws = [];
  for (let i = 0; i < RESAMPLES; i++) {
    const r = recallOf(impacts(Array.from(groups, () => groups[Math.floor(rand() * groups.length)]).flat()));
    if (r !== null) draws.push(r);
  }
  draws.sort((a, b) => a - b);
  const correct = found.length + rows.filter((r) => r.verdict === 'none' && r.q < threshold).length;
  return { pairs: rows.length, impacts: real.length, told: told.length, found: found.length, correct, recall: recallOf(real), recall_wilson: wilson(found.length, real.length),
    recall_boot: [draws[Math.floor(draws.length * 0.025)] ?? null, draws[Math.ceil(draws.length * 0.975) - 1] ?? null], precision: told.length ? sum(found) / sum(told) : 0 };
}

/** The registered verdict. A run that cannot be read (stopped after its resume, over 5% unanswered) is too-few. */
export function verdict({ jev, haiku, fileRule, stops = 0, unanswered = 0 }) {
  if (stops >= 2 || unanswered > 0.05) return 'too-few';
  const points = jev.recall >= 0.9 && jev.precision >= 0.75 && jev.found > fileRule.found && jev.cost_per_correct < haiku.cost_per_correct && jev.recall >= haiku.recall - 0.05;
  if (!points) return 'fail';
  return jev.recall_wilson[0] >= 0.75 && jev.recall_boot[0] >= 0.75 ? 'pass' : 'too-few';
}

/** Write the held-out result; a second opening is refused. */
export function openOnce(file, result) {
  try { writeFileSync(file, `${JSON.stringify(result, null, 1)}\n`, { flag: 'wx' }); } catch (e) {
    if (e.code === 'EEXIST') throw new Error(`${file}: the held-out half was already opened`);
    throw e;
  }
}

function main(argv) {
  const { values } = parseArgs({ args: argv, options: { open: { type: 'string' } } });
  const read = (name) => JSON.parse(readFileSync(`docs/research/morse-impact/${name}.json`, 'utf8'));
  const pairs = read('pairs'), labels = new Map(read('labels').labels.map((l) => [l.id, l.verdict])), jev = read('jev'), haiku = read('haiku');
  const withAnswers = (answers, of) => pairs.sample.map((p) => ({ ...p, verdict: labels.get(p.id), q: of(p, answers) })).filter((p) => p.q !== null);
  const byId = (answers) => new Map(answers.map((a) => [a.id, a.q]));
  const sets = { jev: withAnswers(byId(jev.answers), (p, m) => m.get(p.id) ?? null), haiku: withAnswers(byId(haiku.answers), (p, m) => m.get(p.id) ?? null), fileRule: withAnswers(null, (p) => (p.fileRule ? 1 : 0)) };
  const half = (rows, h) => rows.filter((r) => r.half === h);
  const thresholds = { jev: fitThreshold(half(sets.jev, 'fit')), haiku: fitThreshold(half(sets.haiku, 'fit')), fileRule: 0.5 };
  const spend = { jev: jevUsd(jev.usage.input_tokens), haiku: haiku.usage.cost_usd, fileRule: 0 };
  const scored = (h) => Object.fromEntries(Object.keys(sets).map((k) => {
    const rows = half(sets[k], h), m = measure(rows, thresholds[k]);
    return [k, { ...m, threshold: thresholds[k], cost_per_correct: m.correct ? (spend[k] * (rows.length / pairs.sample.length)) / m.correct : Infinity }];
  }));
  const fit = scored('fit');
  if (!values.open) { console.log(JSON.stringify({ thresholds, spend, fit }, null, 2)); return; }
  const held = scored('held'), slice = (key) => Object.fromEntries([...Map.groupBy(half(sets.jev, 'held'), key)].map(([k, rows]) => [k, (({ impacts: n, found, told, pairs: p }) => ({ pairs: p, impacts: n, found, told }))(measure(rows, thresholds.jev))]));
  const result = { version: 1, opened: new Date().toISOString(), thresholds, spend, stops: jev.stops, verdict: verdict({ ...held, stops: jev.stops.length, unanswered: 1 - jev.answers.length / pairs.sample.length }), fit, held,
    jev_by_stratum: slice((r) => r.stratum), jev_by_provider: slice((r) => r.receiver.provider), jev_by_source: slice((r) => r.receiver.source), jev_by_told: slice((r) => String(r.told)) };
  openOnce(values.open, result);
  console.log(JSON.stringify(result, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
