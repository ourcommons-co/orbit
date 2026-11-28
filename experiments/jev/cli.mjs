#!/usr/bin/env node
// Manually invoked experiment: read-only prior-work retrieval with an optional Jev reranker, and the citation-support
// probe (citations-cli.mjs). See README.md.
// It reads the allowlisted corpus and writes only to stdout, --out and --record; it changes no task or source.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadCorpus, loadGold, sha256, CorpusError } from './corpus.mjs';
import { retrieve } from './retrieve.mjs';
import { prepareOutDir, runEvaluation, EvaluationInputError } from './evaluate.mjs';
import { reproduceBundle, BundleError, RESULTS_SCHEMA } from './results.mjs';
import { RUBRIC_SHA256 } from './rubric.mjs';
import { FROZEN_RECIPE, HARDENED_RECIPE, recipePolicy, recipeHash } from './recipe.mjs';
import { citations } from './citations-cli.mjs';
import { createBudget, createJevClient, loadReplay, priceFor, replayKey, PINNED_MODEL, JevError } from './typesafe.mjs';
import { proxyFetch } from '../../lib/proxy-fetch.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CORPUS = join(HERE, '..', '..', 'tests', 'fixtures', 'jev');
const DEFAULT_EVALUATION = join(HERE, 'evaluation.json');

export const HELP = `Usage: node experiments/jev/cli.mjs <command> [options]

Read-only prior-work retrieval over an allowlisted corpus manifest, with an optional Jev reranker.
Manual experiment only: it edits no task, memory or source file and is wired into no Orbit command.

Commands
  retrieve   Rank the corpus for one query and print the result as JSON.
  evaluate   Run the frozen evaluation cases and write run.json, cases.json, usage.json, metrics.json.
  citations  Check explicit claim/source pairs: source and quote by code, support optionally by Jev
             (node experiments/jev/cli.mjs citations --help).

Common options
  --mode <lexical|replay|live>   lexical (retrieve default): frozen lexical recipe only.
                                 replay: score the same lexical list from --replay records; never networks.
                                 live: call TypeSafe POST /v1/systemone (needs the live options below).
  --replay <file>                Replay records (mode replay).
  --corpus <dir>                 Directory holding manifest.json and corpus/ (default tests/fixtures/jev).
  --limit <n>                    Lexical candidate limit (retrieve; default 20).
  --k <n>                        Shortlist size (retrieve; default 5).
  --help                         Show this text.

retrieve
  --query <text> | --query-file <file>   The idea or question to look for prior work on.
  --exclude-task <ID>                    Leave a task out (its own record); repeatable.
  --recipe <prior-work-rerank/1|prior-work-rerank/2>   Default /2; /1 is offline comparison only.

evaluate
  --evaluation <file>    Evaluation contract (default experiments/jev/evaluation.json); --config is the same.
  --out <dir>            New or empty output directory (required, except for a result bundle).
  --json                 Print the full metrics (or a bundle's reproduction) as JSON on stdout.
  --split <development|held-out|all>     Default all.
  --cases <id,id>        Only these case IDs.
  --outcomes <file>      Recorded baseline/downstream outcomes to aggregate.
  Live evaluation requires experiments/jev/evaluation-v2.json; the original contract stays frozen for replay.

  A --replay file with schema orbit.jev.results/1 is a result bundle (experiments/jev/results/): evaluate checks
  its sources, model and cases against the contract, recomputes every reported metric offline and exits 1 if
  any differs.

Live options (all required with --mode live; the key comes from TYPESAFE_API_KEY)
  --allow-send <manifest|doc-id,...>     Documents whose text may be sent to the provider.
  --prices <file>                        Dated prices (e.g. experiments/jev/prices.json).
  --max-requests <n> --max-input-tokens <n> --max-usd <x>   Aggregate ceilings, retries included.
  --timeout-ms <n>                       Per request (default 120000).
  --concurrency <1|2>                    Requests in flight (default 2).
  --record <file>                        Write successful responses as a new replay file.

Exit status: 0 done; 1 done but a corpus source failed to load (listed in source_errors); 2 usage or setup error.
Missing credentials, rate-limit exhaustion, provider errors, malformed responses and exhausted budgets are not
errors: the lexical candidates are returned with jev.unavailable_reason.
`;

class UsageError extends Error {}

const OPTIONS = {
  help: { type: 'boolean' }, mode: { type: 'string' }, replay: { type: 'string' }, corpus: { type: 'string' },
  limit: { type: 'string' }, k: { type: 'string' }, query: { type: 'string' }, 'query-file': { type: 'string' },
  'exclude-task': { type: 'string', multiple: true }, evaluation: { type: 'string' }, config: { type: 'string' }, json: { type: 'boolean' }, out: { type: 'string' },
  split: { type: 'string' }, cases: { type: 'string' }, outcomes: { type: 'string' },
  'allow-send': { type: 'string' }, prices: { type: 'string' }, 'max-requests': { type: 'string' },
  'max-input-tokens': { type: 'string' }, 'max-usd': { type: 'string' }, 'timeout-ms': { type: 'string' },
  concurrency: { type: 'string' }, record: { type: 'string' }, recipe: { type: 'string' },
  claims: { type: 'string' }, evaluate: { type: 'boolean' }, contract: { type: 'string' },
};

const positive = (v, name, integer = true) => {
  const n = Number(v);
  if (v === undefined || !Number.isFinite(n) || n <= 0 || (integer && !Number.isInteger(n))) throw new UsageError(`--${name} needs a positive ${integer ? 'integer' : 'number'}`);
  return n;
};
const readJson = (file, what) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw new UsageError(`cannot read ${what} ${file}: ${e.code ?? e.message}`); }
};

/** Build the scorer for a mode: null (lexical), replay, or live with ceilings, prices and an allowlist. */
function scorer(v, corpus, env, transport) {
  const mode = v.mode;
  if (mode === 'lexical') return { client: null, finish: () => {} };
  if (mode === 'replay') {
    if (!v.replay) throw new UsageError('--mode replay needs --replay <file>');
    let replay;
    try { replay = loadReplay(v.replay); } catch (e) { throw new UsageError(`replay: ${e.message}`); }
    return { client: createJevClient({ mode: 'replay', replay, recipe: v.recipe }), replayInfo: { file_sha256: sha256(readFileSync(v.replay)), provenance: replay.provenance, note: replay.note }, finish: () => {} };
  }
  if (mode !== 'live') throw new UsageError(`unknown --mode ${mode}`);
  if (!v['allow-send']) throw new UsageError('--mode live needs --allow-send manifest|<doc-id,...>: say which sources may leave this machine');
  if (!v.prices) throw new UsageError('--mode live needs --prices <file> with a dated price for the pinned model');
  let price, budget;
  try {
    price = priceFor(readJson(v.prices, 'prices'));
    budget = createBudget({ maxRequests: positive(v['max-requests'], 'max-requests'), maxInputTokens: positive(v['max-input-tokens'], 'max-input-tokens'), maxUsd: positive(v['max-usd'], 'max-usd', false), price });
  } catch (e) { if (e instanceof JevError) throw new UsageError(e.message); throw e; }
  const docs = corpus.manifest.documents.map((d) => d.id);
  const allowed = v['allow-send'] === 'manifest' ? new Set(docs) : new Set(v['allow-send'].split(',').map((s) => s.trim()).filter(Boolean));
  for (const id of allowed) if (!docs.includes(id)) throw new UsageError(`--allow-send names a document outside the manifest: ${id}`);
  if (v.record && existsSync(v.record)) throw new UsageError(`--record file exists: ${v.record}`);
  const records = [];
  const inner = createJevClient({
    mode: 'live', apiKey: env.TYPESAFE_API_KEY || null, transport, budget, recipe: v.recipe,
    timeoutMs: v['timeout-ms'] ? positive(v['timeout-ms'], 'timeout-ms') : undefined,
    concurrency: v.concurrency ? positive(v.concurrency, 'concurrency') : undefined,
    record: v.record ? ({ query, candidate, response, latency_ms }) => {
      const r = { model: PINNED_MODEL, rubric_sha256: RUBRIC_SHA256, query_sha256: sha256(query), candidate_sha256: sha256(candidate.text) };
      records.push({ key: replayKey({ model: r.model, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 }), ...r, response, latency_ms: Math.round(latency_ms), recorded_at: new Date().toISOString() });
    } : null,
  });
  const docOf = new Map(corpus.sections.map((s) => [s.id, s.document_id]));
  const client = {
    ...inner,
    async score(query, pairs) {
      const send = pairs.filter((p) => allowed.has(docOf.get(p.id)));
      const results = await inner.score(query, send);
      for (const p of pairs) if (!results.has(p.id)) results.set(p.id, { status: 'unavailable', reason: 'not-allowlisted', attempts: 0 });
      return results;
    },
  };
  return {
    client, price, redact: inner.redact,
    finish: () => { if (v.record) writeFileSync(v.record, `${JSON.stringify({ version: 1, provenance: 'recorded', note: `live ${PINNED_MODEL} responses`, records }, null, 2)}\n`); },
  };
}

/** evaluate over a result bundle: offline, no provider client, no output directory needed. */
async function evaluateBundle(bundle, { v, evaluation, corpus, corpusDir, out, err }) {
  if (evaluation.version !== 1) throw new UsageError('unsupported evaluation contract');
  let gold;
  try { gold = loadGold(corpusDir, corpus.manifest); } catch (e) { throw new UsageError(e.message); }
  let rep;
  try { rep = await reproduceBundle(bundle, { evaluation, corpus, gold: gold.gold, goldSha256: gold.goldSha256, bundleDir: dirname(resolve(v.replay)) }); } catch (e) { if (e instanceof BundleError) throw new UsageError(e.message); throw e; }
  if (v.out) {
    prepareOutDir(resolve(v.out));
    writeFileSync(join(resolve(v.out), 'reproduction.json'), `${JSON.stringify(rep, null, 2)}\n`);
  }
  out(`${JSON.stringify(v.json ? rep : { reproduced: rep.reproduced, differences: rep.differences, decision: rep.decision?.choice ?? null }, null, 2)}\n`);
  if (!rep.reproduced) { err(`jev: the result bundle's reported metrics differ from the recomputation at ${rep.differences.join(', ')}\n`); return 1; }
  if (!corpus.complete) { err(`jev: ${corpus.errors.length} corpus source(s) failed to load; see source_errors\n`); return 1; }
  return 0;
}

/** Run the CLI. io: { stdout, stderr, env, transport }; returns the exit status. */
export async function main(argv, io = {}) {
  const out = io.stdout ?? ((s) => process.stdout.write(s));
  const err = io.stderr ?? ((s) => process.stderr.write(s));
  const env = io.env ?? process.env;
  let redact = (s) => String(s);
  if (env.TYPESAFE_API_KEY) { const key = env.TYPESAFE_API_KEY; redact = (s) => String(s).split(key).join('[redacted]'); }
  try {
    const { values: v, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
    const [command, ...rest] = positionals;
    if (rest.length) throw new UsageError(`unexpected argument: ${rest[0]}`);
    if (command === 'citations') {
      if (v.recipe) throw new UsageError('--recipe applies to retrieve only');
      return await citations(v, { out: (s) => out(redact(s)), err: (s) => err(redact(s)), env, transport: io.transport ?? proxyFetch });
    }
    if (v.help || !positionals.length) { out(HELP); return v.help ? 0 : 2; }
    for (const k of ['claims', 'evaluate', 'contract']) if (v[k] !== undefined) throw new UsageError(`--${k} applies to citations only`);
    if (!['retrieve', 'evaluate'].includes(command)) throw new UsageError(`unknown command: ${command}`);
    let evaluation = null;
    let corpusDir = v.corpus ? resolve(v.corpus) : DEFAULT_CORPUS;
    if (v.config && v.evaluation) throw new UsageError('give --evaluation or --config, not both');
    v.evaluation ??= v.config;
    if (command === 'evaluate') {
      if (v.recipe) throw new UsageError('evaluate takes its recipe from --evaluation, not --recipe');
      const file = resolve(v.evaluation ?? DEFAULT_EVALUATION);
      evaluation = readJson(file, 'evaluation');
      if (!v.corpus) corpusDir = resolve(dirname(file), evaluation.corpus);
    }
    v.mode ??= command === 'evaluate' && v.replay ? 'replay' : 'lexical';
    v.recipe ??= command === 'evaluate' ? evaluation.recipe ?? FROZEN_RECIPE : HARDENED_RECIPE;
    try { recipePolicy(v.recipe); } catch (e) { throw new UsageError(e.message); }
    if (evaluation && v.recipe !== FROZEN_RECIPE && evaluation.recipe_sha256 !== recipeHash(v.recipe)) throw new UsageError('retrieval recipe changed since the evaluation contract was frozen');
    if (v.mode === 'live' && v.recipe !== HARDENED_RECIPE) throw new UsageError('live retrieval requires prior-work-rerank/2; use --evaluation experiments/jev/evaluation-v2.json for evaluate');
    let corpus;
    try { corpus = loadCorpus(corpusDir); } catch (e) { if (e instanceof CorpusError) throw new UsageError(e.message); throw e; }
    if (command === 'evaluate' && v.replay && v.mode === 'replay') {
      const data = readJson(v.replay, 'replay');
      if (data?.schema === RESULTS_SCHEMA) return await evaluateBundle(data, { v, evaluation, corpus, corpusDir, out, err });
    }
    const s = scorer(v, corpus, env, io.transport ?? proxyFetch);
    if (s.redact) redact = s.redact;
    if (command === 'retrieve') {
      if (!!v.query === !!v['query-file']) throw new UsageError('retrieve needs exactly one of --query or --query-file');
      const query = v.query ?? readFileSync(v['query-file'], 'utf8');
      const result = await retrieve({ corpus, query, excludeTaskIds: v['exclude-task'] ?? [], client: s.client, mode: v.mode, recipe: v.recipe, limit: v.limit ? positive(v.limit, 'limit') : 20, k: v.k ? positive(v.k, 'k') : 5 });
      result.usage = s.client?.ledger() ?? null;
      s.finish();
      out(redact(`${JSON.stringify(result, null, 2)}\n`));
    } else {
      if (evaluation.version !== 1) throw new UsageError('unsupported evaluation contract');
      if (evaluation.manifest_sha256 !== corpus.manifestSha256) throw new UsageError('evaluation contract names a different corpus manifest');
      if (evaluation.rubric_sha256 !== RUBRIC_SHA256) throw new UsageError('rubric changed since the evaluation contract was frozen');
      if (evaluation.model !== PINNED_MODEL) throw new UsageError('evaluation contract pins a different model');
      let gold;
      try { gold = loadGold(corpusDir, corpus.manifest); } catch (e) { throw new UsageError(e.message); }
      if (gold.goldSha256 !== evaluation.retrieval_sha256) throw new UsageError('evaluation contract names different gold cases');
      const split = v.split ?? 'all';
      if (!['development', 'held-out', 'all'].includes(split)) throw new UsageError(`unknown --split ${split}`);
      let price = s.price ?? null;
      if (!price && v.prices) { try { price = priceFor(readJson(v.prices, 'prices')); } catch (e) { throw new UsageError(e.message); } }
      const { metrics } = await runEvaluation({
        config: evaluation, corpus, gold: gold.gold, goldSha256: gold.goldSha256, client: s.client, mode: v.mode, outDir: v.out ? resolve(v.out) : null,
        split, caseIds: v.cases ? v.cases.split(',').map((x) => x.trim()) : null,
        outcomes: v.outcomes ? readJson(v.outcomes, 'outcomes') : null, price, replayInfo: s.replayInfo ?? null,
      });
      s.finish();
      out(redact(`${JSON.stringify(v.json ? metrics : { out: resolve(v.out), cases: metrics.cases, decision: metrics.decision.overall }, null, 2)}\n`));
    }
    if (!corpus.complete) { err(`jev: ${corpus.errors.length} corpus source(s) failed to load; see source_errors\n`); return 1; }
    return 0;
  } catch (e) {
    err(redact(`jev: ${e.message}\n`));
    if (Number.isInteger(e.exitCode)) return e.exitCode;
    return e instanceof UsageError || e instanceof EvaluationInputError || /^ERR_PARSE_ARGS/.test(e.code ?? '') ? 2 : 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
