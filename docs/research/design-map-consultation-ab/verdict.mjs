// The consultation A/B's verdict under the re-test rule (docs/research/design-map-test-validity.md, stage 3), as
// RS-MVNHYCNU96A6 registered it before any launch. `ops/design_map_study.mjs` freezes, launches and records
// exposures but computes no outcome, so this script is the registered `report` step: it reads an outcomes record,
// recounts each arm, applies the rule in its registered order and renders the Decision block.
//
//   node verdict.mjs                          recount outcomes.json and check the report carries its Decision block
//   node verdict.mjs --outcomes <file>        recount another record and print its block (no report check)
//   node verdict.mjs [...] --markdown         print the block only
//   node verdict.mjs --json                   print the recount as JSON
//
// The interval is the one of power.mjs's retestDelivery: a one-sided 90 percent normal interval of the difference
// of two shares with the unpooled standard error (z = 1.2816). The rule's inputs and order are fixed here; a change
// after an outcome is a new study.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RULE = Object.freeze({
  seed_registered: 20261025, // what the task registered; the tooling has no --seed (freezeAssignment)
  min_merged_per_arm: 25,
  max_exposure_failure_share: 1 / 5,
  min_applied_share: 1 / 5, // a half used by fewer B units than this: null, not applicable
  cost_ratio: 1.15, // B's median tokens may not exceed this multiple of A's
  z: 1.2816, // one-sided 90 percent
  defect_window_days: 14,
  calendar_cap_days: 60,
  halves: ['project', 'design'],
});

const HALVES = RULE.halves;
const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => JSON.parse(readFileSync(file, 'utf8'));

const median = xs => {
  const v = xs.filter(x => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const share = (k, n) => (n ? k / n : null);
const pct = x => (x === null ? 'n/a' : `${(100 * x).toFixed(1)}%`);
const num = x => (x === null || x === undefined ? 'n/a' : String(x));

/** A unit's record is complete when every outcome the rule reads is recorded (null means not yet observed). */
export function complete(u) {
  return u.merged === true && typeof u.defect === 'boolean' && typeof u.exposure_ok === 'boolean' && Number.isFinite(u.tokens)
    && (u.arm !== 'B' || HALVES.every(h => typeof u.applied?.[h] === 'boolean'));
}

/** One-sided 90 percent lower bound of share x minus share y, with the unpooled normal standard error. */
export function lowerBound(x, nx, y, ny, z = RULE.z) {
  if (!nx || !ny) return null;
  const se = Math.sqrt((x * (1 - x)) / nx + (y * (1 - y)) / ny);
  return x - y - z * se;
}

export function recount(record) {
  const units = Array.isArray(record.units) ? record.units : [];
  const arms = {};
  for (const arm of ['A', 'B']) {
    const all = units.filter(u => u.arm === arm);
    const merged = all.filter(u => u.merged === true);
    const done = merged.filter(complete);
    const defects = done.filter(u => u.defect).length;
    const exposed = all.filter(u => typeof u.exposure_ok === 'boolean');
    const failures = exposed.filter(u => !u.exposure_ok).length;
    arms[arm] = {
      enrolled: all.length, merged: merged.length, complete: done.length, defects,
      defect_share: share(defects, done.length),
      exposure_checked: exposed.length, exposure_failures: failures, exposure_failure_share: share(failures, exposed.length),
      median_tokens: median(done.map(u => u.tokens)), median_cost_usd: median(done.map(u => u.cost_usd)),
      median_findings: median(done.map(u => u.findings)), median_ci_attempts: median(done.map(u => u.ci_attempts)),
      first_pass_share: share(done.filter(u => u.first_pass === true).length, done.filter(u => typeof u.first_pass === 'boolean').length),
      by_kind: Object.fromEntries([...new Set(done.map(u => u.kind))].sort().map(k => {
        const rows = done.filter(u => u.kind === k);
        return [k, { units: rows.length, defects: rows.filter(u => u.defect).length }];
      })),
    };
  }
  const b = units.filter(u => u.arm === 'B' && u.merged === true && complete(u));
  const use = Object.fromEntries(HALVES.map(h => {
    const applied = b.filter(u => u.applied?.[h] === true).length;
    return [h, { applied, of: b.length, share: share(applied, b.length) }];
  }));
  const A = arms.A, B = arms.B;
  const enough = A.complete >= RULE.min_merged_per_arm && B.complete >= RULE.min_merged_per_arm;
  const exposureOk = ['A', 'B'].every(a => arms[a].exposure_failure_share !== null && arms[a].exposure_failure_share <= RULE.max_exposure_failure_share);
  const harmBound = enough ? lowerBound(B.defect_share, B.complete, A.defect_share, A.complete) : null; // B − A
  const benefitBound = enough ? lowerBound(A.defect_share, A.complete, B.defect_share, B.complete) : null; // A − B
  const costRatio = A.median_tokens ? B.median_tokens / A.median_tokens : null;
  const withinCost = costRatio !== null && costRatio <= RULE.cost_ratio;
  const defectGain = benefitBound !== null && benefitBound > 0;
  let step, reason;
  if (!enough) { step = 'inconclusive'; reason = `fewer than ${RULE.min_merged_per_arm} merged units with complete records in an arm (A ${A.complete}, B ${B.complete})`; }
  else if (!exposureOk) { step = 'inconclusive'; reason = `an exposure check failed in more than one unit in five (A ${pct(A.exposure_failure_share)}, B ${pct(B.exposure_failure_share)})`; }
  else if (harmBound > 0) { step = 'remove'; reason = 'harm: B\'s defect share is higher with the one-sided 90 percent interval of B minus A above zero'; }
  else if (costRatio > RULE.cost_ratio && !defectGain) { step = 'remove'; reason = `cost: B's median tokens exceed ${RULE.cost_ratio} × A's with no defect gain`; }
  else if (defectGain && withinCost) { step = 'required'; reason = 'benefit: B\'s defect share is lower with the one-sided 90 percent interval of A minus B above zero, within cost'; }
  else { step = 'optional'; reason = 'used, no harm, no shown benefit: no effect claim'; }
  const halves = Object.fromEntries(HALVES.map(h => {
    const u = use[h];
    if (record.halves?.[h]?.eligible === false) return [h, { verdict: 'not enrolled', reason: record.halves[h].reason ?? 'stopped before stage 3' }];
    if (step === 'inconclusive') return [h, { verdict: 'inconclusive', reason }];
    if (u.share === null || u.share < RULE.min_applied_share) return [h, { verdict: 'remove', reason: `null, not applicable to product work: applied by ${u.applied} of ${u.of} B units` }];
    return [h, { verdict: step, reason }];
  }));
  return { rule: RULE, status: record.status ?? null, program: record.program ?? null, seed: record.seed ?? null, arms, use, halves,
    step: { verdict: step, reason, harm_lower_bound: harmBound, benefit_lower_bound: benefitBound, cost_ratio: costRatio } };
}

const fix = x => (x === null ? 'n/a' : x.toFixed(3));

export function renderMarkdown(r) {
  const lines = [];
  lines.push(`Program: ${r.program ?? 'none enrolled'}. Status: ${r.status ?? 'n/a'}. Seed registered: ${r.seed?.registered ?? RULE.seed_registered}; seed the tooling used: ${num(r.seed?.tooling ?? null)}.`, '');
  lines.push('| Arm | Enrolled | Merged | Complete | Defects | Defect share | Exposure failures | Median tokens | Median cost (USD) | Median findings | Median CI attempts | First-pass CI |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const arm of ['A', 'B']) {
    const a = r.arms[arm];
    lines.push(`| ${arm} | ${a.enrolled} | ${a.merged} | ${a.complete} | ${a.defects} | ${pct(a.defect_share)} | ${a.exposure_failures} / ${a.exposure_checked} | ${num(a.median_tokens)} | ${num(a.median_cost_usd)} | ${num(a.median_findings)} | ${num(a.median_ci_attempts)} | ${pct(a.first_pass_share)} |`);
  }
  lines.push('', '| Half | Applied by B units | Verdict | Why |', '|---|---:|---|---|');
  for (const h of HALVES) lines.push(`| ${h} map | ${r.use[h].applied} / ${r.use[h].of} | **${r.halves[h].verdict}** | ${r.halves[h].reason} |`);
  lines.push('', `Step as B received it: **${r.step.verdict}** (${r.step.reason}). One-sided 90 percent lower bounds: harm (B − A) ${fix(r.step.harm_lower_bound)}; benefit (A − B) ${fix(r.step.benefit_lower_bound)}; B/A median tokens ${fix(r.step.cost_ratio)}.`);
  return lines.join('\n');
}

const main = () => {
  const argv = process.argv.slice(2);
  const at = argv.indexOf('--outcomes');
  const file = at === -1 ? join(root, 'outcomes.json') : argv[at + 1];
  assert.ok(file && !file.startsWith('--'), '--outcomes needs a file');
  const r = recount(read(file));
  if (argv.includes('--json')) { console.log(JSON.stringify(r, null, 2)); return; }
  const markdown = renderMarkdown(r);
  console.log(markdown);
  if (argv.includes('--markdown') || at !== -1) return;
  const report = readFileSync(join(root, '..', 'design-map-consultation-ab.md'), 'utf8');
  assert.ok(report.includes(markdown), 'the report\'s Decision block differs from the committed outcomes record');
  console.log('\nPASS: the committed outcomes record, its recount and the report agree.');
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
