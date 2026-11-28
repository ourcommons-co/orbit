#!/usr/bin/env node
// The sentences check's score, by the rules registered in docs/research/morse-sentences.md before any label. Everything is
// recomputed offline from the committed set, labels and answers. With no flag it fits the thresholds and prints the fitting
// half; --open writes the held-out result once.
// Usage: node experiments/jev/impact/sentences-score.mjs [--open docs/research/morse-sentences/result.json]
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { jevUsd } from '../../../lib/router/jev-meter.mjs';
import { wilson } from '../results.mjs';
import { fitThreshold, openOnce } from './score.mjs';

const HARD = ['same-file', 'same-rule'], SHARE = 0.22, LOW_SHARE = 0.1;
const DIR = 'docs/research/morse-sentences';

/** Precision if a `share` of the sentences that reach an agent matter. */
export const projected = ({ recall, falseTells, share }) => {
  const right = recall * share, wrong = falseTells * (1 - share);
  return right + wrong ? right / (right + wrong) : 0;
};

/** The chance a row of `yes` outranks one of `no`, ties half. */
export const auc = (yes, no) => yes.reduce((s, x) => s + no.reduce((t, y) => t + (x > y ? 1 : x === y ? 0.5 : 0), 0), 0) / (yes.length * no.length);

/** Counts at a threshold, over rows whose labellers agreed ({ kind, verdict, q }). Non-impacts are the hard kinds only. */
export function tally(all, threshold) {
  const rows = all.filter((r) => r.verdict !== 'unknown'), told = (xs) => xs.filter((r) => r.q >= threshold).length;
  const real = rows.filter((r) => r.verdict === 'impact'), none = rows.filter((r) => r.verdict === 'none'), hard = none.filter((r) => HARD.includes(r.kind)), far = none.filter((r) => r.kind === 'elsewhere');
  const recall = real.length ? told(real) / real.length : 0, false_tells = hard.length ? told(hard) / hard.length : 0;
  const false_tells_wilson = wilson(told(hard), hard.length) ?? [0, 1];
  return { threshold, impacts: real.length, found: told(real), recall, recall_wilson: wilson(told(real), real.length) ?? [0, 1], hard: hard.length, told_hard: told(hard), false_tells, false_tells_wilson,
    elsewhere: { of: far.length, told: told(far) }, alters_not_impact: { of: none.length - hard.length - far.length, told: told(none) - told(hard) - told(far) }, correct: told(real) + none.length - told(none),
    projected: projected({ recall, falseTells: false_tells, share: SHARE }), projected_worst: projected({ recall, falseTells: false_tells_wilson[1], share: SHARE }), projected_at_0_10: projected({ recall, falseTells: false_tells, share: LOW_SHARE }) };
}

/** The registered verdict. A missed bar is a fail; too little to read is too-few, whatever the numbers. */
export function sentencesVerdict({ jev, haiku, control, counts }) {
  if (counts.impacts < 35 || counts.hard < 70 || counts.stops >= 2 || counts.unanswered > 0.05) return 'too-few';
  const ahead = { recall: jev.recall, share: SHARE };
  const met = jev.recall >= 0.9 && jev.recall_wilson[0] >= 0.75
    && projected({ ...ahead, falseTells: jev.false_tells }) >= 0.75 && projected({ ...ahead, falseTells: jev.false_tells_wilson[1] }) >= 0.6
    && jev.recall >= haiku.recall - 0.05 && jev.cost_per_correct < haiku.cost_per_correct;
  if (!met) return 'fail';
  return control.real - control.swapped <= 0.1 ? 'void' : 'pass';
}

function main(argv) {
  const { values } = parseArgs({ args: argv, options: { open: { type: 'string' } } });
  if (values.open && existsSync(values.open)) throw new Error(`${values.open}: the held-out half was already opened`);
  const read = (name) => JSON.parse(readFileSync(`${DIR}/${name}.json`, 'utf8'));
  const set = read('set'), labels = read('labels'), files = { jev: read('jev'), swapped: read('jev-swapped'), haiku: read('haiku') };
  if (labels.unknown_rate > 0.2) throw new Error(`${(labels.unknown_rate * 100).toFixed(1)}% unknown: the sentences cannot be labelled, and nothing is scored`);
  const verdictOf = new Map(labels.labels.map((l) => [l.id, l.verdict]));
  const sets = Object.fromEntries(Object.entries(files).map(([k, f]) => { const q = new Map(f.answers.map((a) => [a.id, a.q])); return [k, set.rows.filter((r) => q.has(r.id)).map((r) => ({ ...r, verdict: verdictOf.get(r.id), q: q.get(r.id) }))]; }));
  const half = (rows, h) => rows.filter((r) => r.half === h), known = (rows) => rows.filter((r) => r.verdict !== 'unknown');
  const thresholds = { jev: fitThreshold(half(known(sets.jev), 'fit')), haiku: fitThreshold(half(known(sets.haiku), 'fit')) };
  const spend = { jev: jevUsd(files.jev.usage.input_tokens), jev_swapped: jevUsd(files.swapped.usage.input_tokens), haiku: files.haiku.usage.cost_usd };
  const scored = (h) => {
    const of = (k) => { const rows = half(sets[k], h), t = tally(rows, thresholds[k]); return { ...t, cost_per_correct: t.correct ? spend[k] * (rows.length / sets[k].length) / t.correct : Infinity }; };
    const ranks = (rows) => { const at = half(rows, h), q = (kinds) => at.filter((r) => kinds.includes(r.kind)).map((r) => r.q); return auc(q(['alters']), q(HARD)); };
    return { jev: of('jev'), haiku: of('haiku'), control: { real: ranks(sets.jev), swapped: ranks(sets.swapped) } };
  };
  if (!values.open) { console.log(JSON.stringify({ thresholds, spend, fit: scored('fit') }, null, 2)); return; }
  const held = scored('held'), asked = half(set.rows, 'held').filter((r) => verdictOf.get(r.id) !== 'unknown');
  const missing = (k) => 1 - asked.filter((r) => sets[k].some((x) => x.id === r.id)).length / asked.length;
  const counts = { impacts: held.jev.impacts, hard: held.jev.hard, stops: Math.max(files.jev.stops.length, files.swapped.stops.length), unanswered: Math.max(missing('jev'), missing('swapped'), missing('haiku')) };
  const result = { version: 1, opened: new Date().toISOString(), verdict: sentencesVerdict({ ...held, counts }), counts, thresholds, spend, fit: scored('fit'), held };
  openOnce(values.open, result);
  console.log(JSON.stringify(result, null, 2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
