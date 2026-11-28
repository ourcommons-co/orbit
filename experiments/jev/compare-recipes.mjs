#!/usr/bin/env node
// Offline comparison only: recorded responses and scripted transports, never a provider connection.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { loadCorpus, loadGold, sha256 } from './corpus.mjs';
import { retrieve } from './retrieve.mjs';
import { FROZEN_RECIPE, HARDENED_RECIPE, recipePolicy, recipeHash } from './recipe.mjs';
import { createBudget, createJevClient, priceFor, PINNED_MODEL } from './typesafe.mjs';
import { RUBRIC_SHA256 } from './rubric.mjs';
import { FAULT_SCENARIOS, faultTransport, loadJevReplays, reproduceBundle, scoreOrders } from './results.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ARTIFACT = join(HERE, 'results', 'hardening.json');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const ids = (rows) => rows.map((c) => c.section_id);

/** Recompute the new comparison without changing the historical bundle or claiming new model inference. */
export async function compareRecipes() {
  const evaluation = json(join(HERE, 'evaluation-v2.json'));
  if (evaluation.recipe !== HARDENED_RECIPE || evaluation.recipe_sha256 !== recipeHash(HARDENED_RECIPE)) throw new Error('hardened recipe contract changed');
  if (evaluation.model !== PINNED_MODEL || evaluation.rubric_sha256 !== RUBRIC_SHA256) throw new Error('comparison model or rubric changed');
  const dir = resolve(HERE, evaluation.corpus);
  const corpus = loadCorpus(dir);
  const { gold, goldSha256 } = loadGold(dir, corpus.manifest);
  if (!corpus.complete || corpus.manifestSha256 !== evaluation.manifest_sha256 || goldSha256 !== evaluation.retrieval_sha256) throw new Error('comparison corpus changed');
  const bundle = json(join(HERE, 'results', 'retrieval.json'));
  const replay = loadJevReplays(bundle, join(HERE, 'results'));
  const prices = json(join(HERE, 'prices.json'));
  const price = priceFor(prices);
  const comparison = {
    schema: 'orbit.jev.hardening/1', task: 'EN-MUZ4ALB2RK16',
    provenance: 'Offline replay of existing recorded responses and scripted faults. No new inference or cash charge; post-study recipe comparison, not a fresh held-out quality estimate.',
    sources: {
      manifest_sha256: corpus.manifestSha256, retrieval_sha256: goldSha256,
      historical_bundle_sha256: sha256(readFileSync(join(HERE, 'results', 'retrieval.json'))),
      evaluation_sha256: sha256(readFileSync(join(HERE, 'evaluation-v2.json'))),
      prices_sha256: sha256(readFileSync(join(HERE, 'prices.json'))),
      model: evaluation.model, rubric_sha256: evaluation.rubric_sha256,
    },
    recipes: [FROZEN_RECIPE, HARDENED_RECIPE].map((version) => ({ ...recipePolicy(version), sha256: recipeHash(version) })),
    partitions: {},
  };
  for (const split of ['development', 'held-out']) {
    const queries = gold.queries.filter((q) => q.split === split);
    const part = { case_ids: queries.map((q) => q.id), recipes: {} };
    for (const recipe of [FROZEN_RECIPE, HARDENED_RECIPE]) {
      const scenarios = {};
      for (const scenario of ['recorded', ...FAULT_SCENARIOS]) {
        // The serial run matches the original fault replay; two workers check the in-flight overshoot bound.
        for (const concurrency of scenario === 'recorded' ? [1] : [1, 2]) {
          const budget = createBudget({ maxRequests: 2000, maxInputTokens: 100_000_000, maxUsd: 5, price });
          const client = scenario === 'recorded'
            ? createJevClient({ mode: 'replay', replay, recipe })
            : createJevClient({ mode: 'live', recipe, apiKey: scenario === 'missing-credentials' ? null : 'offline-recipe-comparison',
              transport: faultTransport(scenario), budget, concurrency, sleep: async () => {}, now: () => 0 });
          const cases = [];
          const fallbackReasons = {};
          for (const q of queries) {
            const result = await retrieve({ corpus, query: q.query, excludeTaskIds: q.origin_task_id ? [q.origin_task_id] : [], client,
              mode: scenario === 'recorded' ? 'replay' : 'offline-fault', recipe, limit: evaluation.candidate_limit, k: evaluation.shortlist_k, now: () => 0 });
            cases.push({ gold: q, result });
            const reason = result.shortlist.fallback_reason;
            if (reason) fallbackReasons[reason] = (fallbackReasons[reason] ?? 0) + 1;
          }
          const order = (_id, r) => ids(r.shortlist.source === 'jev' ? r.jev.ranking : r.lexical.candidates);
          const metric = scoreOrders(cases, order);
          const ledger = client.ledger();
          scenarios[`${scenario}/workers-${concurrency}`] = {
            evidence_recall_at_5: metric.evidence_recall_at_5,
            critical_contrary: metric.critical_contrary,
            cases_reranked: cases.filter((c) => c.result.shortlist.source === 'jev').length,
            lexical_order_preserved: cases.filter((c) => isDeepStrictEqual(order(c.gold.id, c.result), ids(c.result.lexical.candidates))).length,
            fallback_reasons: fallbackReasons,
            absence_claims: cases.filter((c) => c.result.absence.claimed).length,
            requests_attempted: ledger.requests_attempted, retries: ledger.retries, requests_succeeded: ledger.requests_succeeded,
            statuses: ledger.statuses, budget: ledger.budget, failure_stop: ledger.failure_stop ?? null,
          };
        }
      }
      part.recipes[recipe] = scenarios;
    }
    comparison.partitions[split] = part;
  }
  return comparison;
}

export async function checkComparison() {
  const comparison = await compareRecipes();
  if (!isDeepStrictEqual(comparison, json(ARTIFACT))) throw new Error('hardening comparison differs from results/hardening.json');
  const evaluation = json(join(HERE, 'evaluation.json'));
  const dir = resolve(HERE, evaluation.corpus);
  const corpus = loadCorpus(dir);
  const { gold, goldSha256 } = loadGold(dir, corpus.manifest);
  const rep = await reproduceBundle(json(join(HERE, 'results', 'retrieval.json')), {
    evaluation, corpus, gold, goldSha256, bundleDir: join(HERE, 'results'),
  });
  if (!rep.reproduced) throw new Error(`historical reproduction changed: ${rep.differences.join(', ')}`);
  return { comparison_reproduced: true, historical_bundle_reproduced: true, live_requests: 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values: v } = parseArgs({ options: { check: { type: 'boolean' }, out: { type: 'string' } } });
    if (v.check && v.out) throw new Error('use --check or --out, not both');
    const result = v.check ? await checkComparison() : await compareRecipes();
    const output = `${JSON.stringify(result, null, 2)}\n`;
    if (v.out) writeFileSync(v.out, output); else process.stdout.write(output);
  } catch (e) { process.stderr.write(`${e.message}\n`); process.exitCode = 1; }
}
