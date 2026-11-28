#!/usr/bin/env node
// Seeded Monte Carlo checks of the decision rules reviewed in docs/research/design-map-test-validity.md:
// how often each rule passes under no effect and under a real effect of the size it was meant to detect.
// Offline and deterministic: `node docs/research/design-map-test-validity/power.mjs` prints the report's figures.

const TRIALS = 200000;
let state = 20261028 >>> 0;
const random = () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
};
const binomial = (n, p) => {
  let k = 0;
  for (let i = 0; i < n; i++) if (random() < p) k++;
  return k;
};
const share = (count) => Number((count / TRIALS).toFixed(3));

// Consultation A/B (docs/research/design-map-consultation.md, Decision rule 1): "keep required" needs A to have at
// least three defect events and B's defect share at most two thirds of A's.
function consultation(n, pA, pB) {
  let keep = 0;
  let fewEvents = 0;
  for (let i = 0; i < TRIALS; i++) {
    const a = binomial(n, pA);
    const b = binomial(n, pB);
    if (a < 3) fewEvents++;
    else if (b <= (2 / 3) * a) keep++;
  }
  return { keep: share(keep), inconclusive_few_events: share(fewEvents) };
}

// Critic eval gate 4 (docs/research/design-map-measurement.md): B has supported findings on at least three more of
// the 20 flawed notes than A. Each arm's per-note detection is modelled as independent with its own rate.
function critic(pA, pB) {
  let pass = 0;
  for (let i = 0; i < TRIALS; i++) if (binomial(20, pB) - binomial(20, pA) >= 3) pass++;
  return share(pass);
}

// Project-knowledge keep rule (docs/research/project-knowledge-value.md): correct answers rise by at least 25
// points over 40 questions, with the normal 95% interval of the difference excluding zero.
function projectKnowledge(pClosed, pSearch) {
  let pass = 0;
  for (let i = 0; i < TRIALS; i++) {
    const c = binomial(40, pClosed) / 40;
    const s = binomial(40, pSearch) / 40;
    const se = Math.sqrt((c * (1 - c)) / 40 + (s * (1 - s)) / 40);
    if (s - c >= 0.25 && s - c - 1.96 * se > 0) pass++;
  }
  return share(pass);
}

// Re-test stage 2 (this report's Re-test design): over 30 reserved questions per half, retrieval adds at least six
// net correct answers. Arms are modelled as independent, which is conservative for a paired design.
function retestQuestions(pClosed, pRetrieval) {
  let pass = 0;
  for (let i = 0; i < TRIALS; i++) if (binomial(30, pRetrieval) - binomial(30, pClosed) >= 6) pass++;
  return share(pass);
}

// Re-test stage 3 (this report's Re-test design): B's defect share is lower than A's with the one-sided 90% normal
// interval of the difference above zero.
function retestDelivery(n, pA, pB) {
  let pass = 0;
  for (let i = 0; i < TRIALS; i++) {
    const a = binomial(n, pA) / n;
    const b = binomial(n, pB) / n;
    const se = Math.sqrt((a * (1 - a)) / n + (b * (1 - b)) / n);
    if (a - b > 0 && a - b - 1.2816 * se > 0) pass++;
  }
  return share(pass);
}

// Exact binomial helpers for the closed-form cases and the paired (McNemar) tests.
const choose = (n, k) => {
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - i + 1)) / i;
  return c;
};
const pmf = (n, k, p) => choose(n, k) * p ** k * (1 - p) ** (n - k);
const cdf = (n, k, p) => {
  let sum = 0;
  for (let i = 0; i <= k; i++) sum += pmf(n, i, p);
  return sum;
};
// Two-sided exact McNemar test on the discordant pairs (gained only by one arm, gained only by the other).
const mcnemar = (gained, lost) => Number(Math.min(1, 2 * cdf(gained + lost, Math.min(gained, lost), 0.5)).toFixed(3));

// Smallest difference in two proportions detectable at 80% power, two-sided alpha 0.05 (normal approximation).
const detectable = (n, p) => (1.96 + 0.8416) * Math.sqrt((2 * p * (1 - p)) / n);

const base = 7 / 40; // the delivery baseline's later-bug citation share
const report = {
  consultation_ab: {},
  critic_gate4: {},
  project_knowledge_keep: {},
  retest_questions: {},
  retest_delivery: {},
  detectable_difference_points: {},
};
for (const [pClosed, pRetrieval] of [[0.4, 0.4], [0.4, 0.6], [0.4, 0.7], [0.2, 0.5]]) {
  report.retest_questions[`closed${pClosed}_retrieval${pRetrieval}`] = retestQuestions(pClosed, pRetrieval);
}
for (const pA of [base, 0.35]) {
  for (const [label, pB] of [['no_effect', pA], ['one_third_cut', (pA * 2) / 3], ['half_cut', pA / 2]]) {
    report.retest_delivery[`n30_base${pA.toFixed(3)}_${label}`] = retestDelivery(30, pA, pB);
  }
}
for (const n of [25, 30]) {
  report.consultation_ab[`n${n}_no_effect`] = consultation(n, base, base);
  report.consultation_ab[`n${n}_one_third_cut`] = consultation(n, base, (base * 2) / 3);
  report.consultation_ab[`n${n}_half_cut`] = consultation(n, base, base / 2);
}
for (const [pA, pB] of [[0.9, 0.9], [0.9, 1], [0.55, 0.55], [0.55, 0.7], [0.55, 0.8]]) {
  report.critic_gate4[`A${pA}_B${pB}`] = critic(pA, pB);
}
for (const pSearch of [0.25, 0.33, 0.4, 0.5]) {
  report.project_knowledge_keep[`closed0.075_search${pSearch}`] = projectKnowledge(0.075, pSearch);
}
for (const n of [25, 30, 60, 100]) {
  report.detectable_difference_points[`n${n}_base0.175`] = Number((detectable(n, base) * 100).toFixed(1));
}
const round3 = (x) => Number(x.toFixed(3));
report.exact = {
  // Pilot DM-2: a net gain of 3 notes with 3 flawed notes needs the profile to find all 3 and the default none.
  'pilot_dm2_default0.1_profile1': round3(1 ** 3 * 0.9 ** 3),
  'pilot_dm2_default0.1_profile0.8': round3(0.8 ** 3 * 0.9 ** 3),
  // RFC headroom gate: proceed only with fewer than 8 of 10 exact.
  'rfc_gate_proceeds_true0.9': round3(cdf(10, 7, 0.9)),
  'rfc_gate_proceeds_true0.8': round3(cdf(10, 7, 0.8)),
  // Project-knowledge wrong-answer ceiling: at most 2 of 40 wrong with search when closed-book has none.
  'project_wrong_ceiling_holds_true0.05': round3(cdf(40, 2, 0.05)),
};
report.paired_mcnemar_p = {
  project_knowledge_correct_9_vs_2: mcnemar(9, 2),
  combined_dev_hit10_27_vs_8: mcnemar(27, 8),
  five_field_dev_hit10_11_vs_2: mcnemar(11, 2),
  long075_dev_hit10_11_vs_7: mcnemar(11, 7),
  weighted_dev_hit10_8_vs_6: mcnemar(8, 6),
  combined_project_hit10_1_vs_2: mcnemar(1, 2),
  batch4_growth_hit10_1_vs_11: mcnemar(1, 11),
};
console.log(JSON.stringify(report, null, 2));
