#!/usr/bin/env node
// Assemble experiments/jev/results/retrieval.json (orbit.jev.results/1) for RS-MUY1K1B03Y5Y from the committed
// raw model outputs in results/listwise/, then compute and store the metrics the report states. Run it again
// after any recorded input changes; `cli.mjs evaluate --replay results/retrieval.json` checks the stored metrics.
// usage: node experiments/jev/build-results.mjs [--out <file>]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadCorpus, loadGold, sha256 } from './corpus.mjs';
import { RECIPE } from './lexical.mjs';
import { RUBRIC_SHA256, RUBRIC_VERSION } from './rubric.mjs';
import { buildInput, renderInput, LISTWISE_PROMPT_SHA256, LISTWISE_VERSION } from './listwise.mjs';
import { computeBundleMetrics, loadJevReplays, LISTWISE_RUNS, PARTITIONS, RESULTS_SCHEMA } from './results.mjs';
import { DOWNSTREAM_CASES, DOWNSTREAM_VERSION, ARMS as DOWNSTREAM_ARMS, brief, shortlists } from './downstream.mjs';
import { PINNED_MODEL } from './typesafe.mjs';

const HERE = import.meta.dirname;
const RAW = join(HERE, 'results', 'listwise');
/** The model the Claude Code `haiku` subagent alias resolved to on 2026-10-08. */
export const LISTWISE_MODEL = 'claude-haiku-4-5-20251001';
/** The reader every downstream arm used, read from each subagent transcript. */
export const READER_MODEL = 'claude-sonnet-5-5';
const RESULTS = join(HERE, 'results');

export async function buildBundle() {
  const dir = join(HERE, '..', '..', 'tests', 'fixtures', 'jev');
  const corpus = loadCorpus(dir);
  const { gold, goldSha256 } = loadGold(dir, corpus.manifest);
  const evaluation = JSON.parse(readFileSync(join(HERE, 'evaluation.json'), 'utf8'));
  const prices = JSON.parse(readFileSync(join(HERE, 'prices.json'), 'utf8')).models;
  const freeze = JSON.parse(readFileSync(join(RAW, 'freeze.json'), 'utf8'));
  const usage = JSON.parse(readFileSync(join(RAW, 'usage.json'), 'utf8'));
  const partitions = Object.fromEntries(PARTITIONS.map((p) => [p, gold.queries.filter((q) => q.split === p).map((q) => q.id)]));
  const downstreamRuns = JSON.parse(readFileSync(join(RESULTS, 'downstream', 'runs.json'), 'utf8'));
  const downstreamOutputs = JSON.parse(readFileSync(join(RESULTS, 'downstream', 'outputs.json'), 'utf8'));
  const jevFreeze = JSON.parse(readFileSync(join(RESULTS, 'jev', 'freeze.json'), 'utf8'));
  const replays = ['development', 'held-out'].map((p) => ({ path: `jev/${p}.json`, sha256: sha256(readFileSync(join(RESULTS, 'jev', `${p}.json`))) }));
  const runs = {};
  const inputs = {};
  for (const [run, parts] of Object.entries(LISTWISE_RUNS)) {
    const outputs = {};
    for (const p of parts) {
      for (const fam of [...new Set(gold.queries.filter((q) => q.split === p).map((q) => q.family))]) {
        const fq = gold.queries.filter((q) => q.family === fam);
        const { input, keys } = buildInput(corpus, fq, { order: run, limit: evaluation.candidate_limit });
        inputs[`${fam}/${run}`] = sha256(renderInput(input));
        const raw = JSON.parse(readFileSync(join(RAW, `${p}-${fam}-${run}.json`), 'utf8'));
        for (const [key, id] of Object.entries(keys)) outputs[id] = raw[key] ?? null;
      }
    }
    runs[run] = { model: LISTWISE_MODEL, prompt_sha256: LISTWISE_PROMPT_SHA256, outputs };
  }
  const bundle = {
    schema: RESULTS_SCHEMA,
    task: 'RS-MUY1K1B03Y5Y',
    recorded: '2026-10-08',
    provenance: 'Lexical arm computed from the frozen recipe. Jev arm: live jev-1.13.0 responses recorded on 2026-10-08 with the operator-provided key (results/jev/, checked by SHA-256). Listwise arm: Claude Code Haiku subagents (subscription) once per family with the frozen prompt (results/listwise/). Downstream: Claude Code Sonnet subagents (subscription), one per case and arm (results/downstream/). Fault replays: offline scripted transports through the live client.',
    sources: {
      repository_revision: corpus.manifest.repository_revision, manifest_sha256: corpus.manifestSha256, retrieval_sha256: goldSha256,
      rubric_sha256: RUBRIC_SHA256, rubric_version: RUBRIC_VERSION, lexical_recipe: RECIPE, evaluation: evaluation.name,
      label_review: corpus.manifest.review.id,
    },
    models: {
      jev: { pinned: PINNED_MODEL, resolved: PINNED_MODEL, status: 'measured', reason: null, rubric_version: RUBRIC_VERSION, detail: 'Every response named jev-1.13.0. Key: operator-created, read from the macOS Keychain for each command only; never written to a file or output.' },
      listwise: { model: LISTWISE_MODEL, access: 'Claude Code subagent (model alias haiku), existing subscription; no API key', prompt_version: LISTWISE_VERSION, prompt_sha256: LISTWISE_PROMPT_SHA256, recipe_difference: 'Listwise: one call per query family scores all candidates of five queries together (0-100 relevance and contrary). Jev would score each query/candidate pair separately with four typed questions. Not the Jev recipe and not a Jev measurement.' },
    },
    prices: [
      ...prices,
      { model: LISTWISE_MODEL, input_usd_per_mtok: 1, output_usd_per_mtok: 5, as_of: '2026-10-08', source: 'Anthropic first-party list price for Claude Haiku 4.5 (model table cached 2026-09-25 in the claude-api reference read on 2026-10-08). Used only for an API-equivalent estimate: nothing was billed per token.' },
      { model: READER_MODEL, input_usd_per_mtok: 2, output_usd_per_mtok: 10, cache_read_usd_per_mtok: 0.2, cache_write_usd_per_mtok: 2.5, as_of: '2026-10-08', source: 'Anthropic first-party list price for Claude Sonnet 5.5 (USD 2 input, 10 output, 0.20 cache read per million tokens; cache writes taken at the 5-minute rate, 1.25x input), claude-api reference read 2026-10-08. API-equivalent only: the readers ran on the subscription.' },
    ],
    settings: {
      candidate_limit: evaluation.candidate_limit, shortlist_k: evaluation.shortlist_k, confident_margin: evaluation.confident_margin,
      jev: { max_attempts: 2, concurrency_cap: 2, timeout_ms: 120000, ceilings: { requests: 2000, usd: 5 } },
      listwise: { calls: 'one subagent per family and candidate order', candidate_order: 'lexical (primary); reversed (held-out order-sensitivity run)', tie_break: 'section ID, code-point order', invalid_output: 'lexical order kept for that case', temperature: 'harness default (not settable)', tools: 'Read the input file, Write the output file' },
      ordering_and_cache: 'Listwise: all development calls ran first (in parallel), then the policy was committed, then all 16 held-out calls ran in parallel. Jev: a 20-pair pilot, the development partition (397 pairs), a freeze commit, then the held-out partition (775 pairs), concurrency 2, no retries needed. Downstream: usage-1 as a smoke test, then batches of 5, 5 and 9 cases with all three arms of a case launched together. Each reader was a fresh subagent; provider-side prompt caching was not controlled, and its buckets are recorded per run.',
      downstream: { version: DOWNSTREAM_VERSION, reader: READER_MODEL, max_tool_calls: 12, tools: 'Read; Bash limited by instruction to read-only ls, grep, cat, sed -n inside the case corpus; Write for the output', corpus: 'one file per eligible section, originating task left out, file line numbers equal original line numbers' },
    },
    freeze: { ...freeze, held_out_inputs_built_after_commit: '046702c', jev: { ...jevFreeze, committed_before_held_out: 'e4956fa' }, downstream: { cases_and_builder_committed: 'b6d443f', brief_versions: { 'prior-work-downstream/2': '1b30528', 'prior-work-downstream/3': '759c69b' } } },
    listwise_inputs_sha256: inputs,
    partitions,
    exclusions: [
      { what: 'Jev pilot (cache-1, 20 pairs)', why: 'a credential and shape check before the development run; recorded in the budget, not in any partition result (the development run re-scored the same pairs)' },
      { what: 'Downstream briefs /1 (15 runs) and /2 (3 runs)', why: '/1 named tools the subagent harness lacked; /2 led readers to cite file lines. Both abandoned before scoring; their spend is in the budget' },
      { what: 'Downstream on the other 20 held-out cases and on development cases', why: 'the request ceiling: 20 predeclared held-out cases were the minimum the task sets' },
      { what: 'Listwise arm downstream', why: 'not part of the predeclared three-arm comparison' },
      { what: 'Citation probe (budget 2)', why: 'separate study; not opened, so its ten case IDs stay uncontaminated' },
      { what: 'Development listwise reversed-order run', why: 'order sensitivity was predeclared for held-out only' },
    ],
    runs: { listwise: runs, jev: { replays } },
    usage,
    budget: {
      ceilings: { usd: 5, requests: 2000, scope: 'all paid providers, all arms, stages and retries; subscription requests counted too' },
      requests: {
        jev: { pilot: 20, development: 397, held_out: 775, retries: 0, total: 1192 },
        subagents: { listwise: downstreamRuns.listwise_requests, downstream_abandoned_v1: downstreamRuns.abandoned['prior-work-downstream/1'].requests, downstream_abandoned_v2: downstreamRuns.abandoned['prior-work-downstream/2'].requests, downstream_counted: Object.values(downstreamRuns.runs).reduce((t, r) => t + r.requests, 0) },
        basis: 'Jev: client ledger. Subagents: distinct model response IDs in each transcript (exact; parallel tool calls share one response).',
      },
      jev_cash: { charged_usd: null, api_equivalent_usd: 0.064046, input_tokens: 1524917, note: 'Charged to the operator\'s prepaid TypeSafe balance (USD 4.60 before the run). Reported usage at the dated price is USD 0.064; the provider\'s bill or balance is the only source for the cash figure, which this run could not read.' },
      other_paid_providers_usd: 0,
      subscription: 'Listwise (Haiku) and downstream (Sonnet) readers ran on the existing Claude Code subscription: no per-token cash. Token totals are in usage and downstream.runs; API-equivalent figures are estimates, never charges.',
    },
    downstream: {
      status: 'complete', version: DOWNSTREAM_VERSION, reader_model: READER_MODEL, cases: DOWNSTREAM_CASES,
      selection: 'predeclared by tag before any downstream output (commit b6d443f): each held-out family\'s -1 and -4 case, both held-out no-match cases and the two remaining adversarial cases',
      shortlists: await shortlists(corpus, gold, loadJevReplays({ runs: { jev: { replays } } }, RESULTS)),
      brief_sha256: Object.fromEntries(DOWNSTREAM_CASES.flatMap((id) => { const q = gold.queries.find((x) => x.id === id); return DOWNSTREAM_ARMS.map((arm) => [`${id}/${arm}`, null]); })),
      outputs: downstreamOutputs, runs: downstreamRuns.runs, abandoned: downstreamRuns.abandoned, audit: downstreamRuns.audit, measurement_source: downstreamRuns.source,
    },
    decision: { choice: 'reject', summary: 'Frozen held-out gates: added material errors pass and critical decisions pass, gold recall is inconclusive (40/40, Wilson lower bound 0.912), and economics fails: against agent search the Jev arm read 38% more and cost 5% less, short of the 25% rule. No integration; a better shortlist than lexical is not a saving over the existing agent search on this workload.' },
  };
  for (const id of DOWNSTREAM_CASES) {
    const q = gold.queries.find((x) => x.id === id);
    for (const arm of DOWNSTREAM_ARMS) bundle.downstream.brief_sha256[`${id}/${arm}`] = sha256(brief({ query: q.query, arm, corpusDir: `<dir>/corpus/${id}`, outFile: `<dir>/out/${id}-${arm}.json`, shortlist: arm === 'agent' ? [] : bundle.downstream.shortlists[id][arm] }));
  }
  const jevReplay = loadJevReplays(bundle, RESULTS);
  bundle.reported = JSON.parse(JSON.stringify(await computeBundleMetrics(bundle, { evaluation, corpus, gold, jevReplay })));
  return bundle;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: v } = parseArgs({ options: { out: { type: 'string', default: join(HERE, 'results', 'retrieval.json') } } });
  const bundle = await buildBundle();
  writeFileSync(v.out, `${JSON.stringify(bundle, null, 1)}\n`);
  console.log(`wrote ${v.out}`);
}
