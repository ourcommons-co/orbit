// The `citations` subcommand of cli.mjs: check explicit claims, evaluate the frozen fixtures into a replay bundle,
// or replay a bundle and confirm it still reproduces. Reads only the claims file, the allowlisted corpus, the
// contract and replay files; writes only stdout, --out and --record. See README.md, "Citation-support probe".
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCorpus, sha256, CorpusError } from './corpus.mjs';
import { CITATION_RUBRIC } from './citation-rubric.mjs';
import {
  buildRegister, checkClaims, comparable, evaluateFixtures, labelsDigest, validateClaims, validateFixtures,
  withDecisions, ClaimsError, FABRICATION_NOTE, RESULT_SCHEMA,
} from './citations.mjs';
import { createBudget, createJevClient, loadReplay, priceFor, replayKey, CITATION_CEILINGS, PINNED_MODEL, JevError } from './typesafe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_CONTRACT = join(HERE, 'citations-evaluation.json');
const DEFAULT_CORPUS = join(HERE, '..', '..', 'tests', 'fixtures', 'jev');
export const BUNDLE_SCHEMA = 'orbit.jev.citations-bundle/1';

export const CITATIONS_HELP = `Usage: node experiments/jev/cli.mjs citations <--claims <file> | --evaluate --out <file> | --replay <bundle>> [options]

Citation-support probe. For each explicit claim/source pair, code first checks that the cited source is in the
register (the allowlisted corpus manifest plus the claims file's unavailable_sources) with the cited SHA-256, and
that the quote occurs literally (normalized) in it. Only then may Jev label the section's support for the claim:
supported, contradicted or insufficient-evidence. Advisory only: it certifies nothing for a gate, rewrites no
citation and fetches no source. An unknown or unavailable source or a quote not found is never called a
fabricated claim, and a missing or invalid Jev answer is uncertain and cannot certify.

Commands
  --claims <file>              Check explicit claims; print orbit.jev.citations/1 JSON.
  --evaluate --out <file>      Run the contract's fixtures; write a replay bundle (new file) and print a summary.
  --replay <bundle>            Alone: re-run the bundle's evaluation from its recorded responses, confirm it
                               reproduces the stored decisions, and print the report (exit 1 if it differs).

Options
  --mode <code|replay|live>    code (default): source and quote checks only. replay: Jev answers from --replay
                               records (never networks). live: TypeSafe POST /v1/systemone (options below).
  --replay <file>              Replay records or a bundle (with --claims or --evaluate, mode replay).
  --contract <file>            Evaluation contract (default experiments/jev/citations-evaluation.json).
  --corpus <dir>               Corpus with manifest.json (default: the claims file's "corpus", else tests/fixtures/jev).
  --json                       Print the full JSON report (--evaluate, bundle replay).
  --help                       Show this text.

Live options (all required with --mode live; the key comes from TYPESAFE_API_KEY)
  --allow-send <manifest|doc-id,...>   Documents whose text may be sent.
  --prices <file>                      Dated prices (experiments/jev/prices.json).
  --max-requests <n> --max-input-tokens <n> --max-usd <x>
                                       Aggregate ceilings, retries included; at most ${CITATION_CEILINGS.requests} requests and USD ${CITATION_CEILINGS.usd}.
  --timeout-ms <n> --concurrency <1|2> --record <file> (with --claims; --evaluate records into the bundle)

Exit status: 0 done; 1 done but a corpus source failed to load, the fixtures broke their contract, or a replay
did not reproduce; 2 usage or setup error.
`;

class CitationsError extends Error {
  constructor(message, exitCode = 2) { super(message); this.exitCode = exitCode; }
}
const readJson = (file, what) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw new CitationsError(`cannot read ${what} ${file}: ${e.code ?? e.message}`); }
};
const positive = (v, name, integer = true) => {
  const n = Number(v);
  if (v === undefined || !Number.isFinite(n) || n <= 0 || (integer && !Number.isInteger(n))) throw new CitationsError(`--${name} needs a positive ${integer ? 'integer' : 'number'}`);
  return n;
};
const load = (dir) => { try { return loadCorpus(dir); } catch (e) { if (e instanceof CorpusError) throw new CitationsError(e.message); throw e; } };

/** The contract, with its prices file resolved; refuses a contract that no longer matches the rubric or model. */
function loadContract(file) {
  const c = readJson(file, 'contract');
  if (c.version !== 1) throw new CitationsError('unsupported citation contract');
  if (c.model !== PINNED_MODEL) throw new CitationsError('citation contract pins a different model');
  if (c.rubric_sha256 !== CITATION_RUBRIC.sha256) throw new CitationsError('citation rubric changed since the contract was frozen');
  if (c.budget?.requests > CITATION_CEILINGS.requests || c.budget?.usd > CITATION_CEILINGS.usd) throw new CitationsError('citation contract budget exceeds the probe ceilings');
  let price = null;
  try { price = priceFor(readJson(resolve(dirname(file), c.prices), 'prices')); } catch (e) { if (!(e instanceof JevError)) throw e; }
  return { ...c, file, sha256: sha256(readFileSync(file)), price };
}

/** The Jev client for a mode, with its allowlist and recorded responses. */
function jevSetup(v, corpus, env, transport) {
  const mode = v.mode;
  if (mode === 'code') return { client: null, allowed: () => true, records: null, jev: 'not-run' };
  if (mode === 'replay') {
    if (!v.replay) throw new CitationsError('--mode replay needs --replay <file>');
    let replay;
    try { replay = loadReplay(v.replay); } catch (e) { throw new CitationsError(`replay: ${e.message}`); }
    const records = [...replay.records.values()].filter((r) => r.rubric_sha256 === CITATION_RUBRIC.sha256);
    return { client: createJevClient({ mode: 'replay', replay, rubric: CITATION_RUBRIC }), allowed: () => true, records, jev: 'replay', provenance: replay.provenance };
  }
  if (mode !== 'live') throw new CitationsError(`unknown --mode ${mode}`);
  if (!v['allow-send']) throw new CitationsError('--mode live needs --allow-send manifest|<doc-id,...>: say which sources may leave this machine');
  if (!v.prices) throw new CitationsError('--mode live needs --prices <file> with a dated price for the pinned model');
  let budget;
  try {
    const price = priceFor(readJson(v.prices, 'prices'));
    budget = createBudget({ maxRequests: positive(v['max-requests'], 'max-requests'), maxInputTokens: positive(v['max-input-tokens'], 'max-input-tokens'), maxUsd: positive(v['max-usd'], 'max-usd', false), price, hardCeilings: CITATION_CEILINGS });
  } catch (e) { if (e instanceof JevError) throw new CitationsError(e.message); throw e; }
  const docs = corpus.manifest.documents.map((d) => d.id);
  const allow = v['allow-send'] === 'manifest' ? new Set(docs) : new Set(v['allow-send'].split(',').map((s) => s.trim()).filter(Boolean));
  for (const id of allow) if (!docs.includes(id)) throw new CitationsError(`--allow-send names a document outside the manifest: ${id}`);
  if (v.record && existsSync(v.record)) throw new CitationsError(`--record file exists: ${v.record}`);
  const records = [];
  const client = createJevClient({
    mode: 'live', apiKey: env.TYPESAFE_API_KEY || null, transport, budget, rubric: CITATION_RUBRIC,
    timeoutMs: v['timeout-ms'] ? positive(v['timeout-ms'], 'timeout-ms') : undefined,
    concurrency: v.concurrency ? positive(v.concurrency, 'concurrency') : undefined,
    record: ({ query, candidate, response, latency_ms }) => {
      const r = { model: PINNED_MODEL, rubric_sha256: CITATION_RUBRIC.sha256, query_sha256: sha256(query), candidate_sha256: sha256(candidate.text) };
      records.push({ key: replayKey({ model: r.model, rubricSha256: r.rubric_sha256, querySha256: r.query_sha256, candidateSha256: r.candidate_sha256 }), ...r, response, latency_ms: Math.round(latency_ms) });
    },
  });
  return { client, allowed: (source) => allow.has(source.document_id), records, jev: 'live', provenance: 'recorded', redact: client.redact };
}

const corpusInfo = (corpus) => ({ manifest_sha256: corpus.manifestSha256, repository_revision: corpus.manifest.repository_revision, complete: corpus.complete, source_errors: corpus.errors });
const count = (xs, f) => xs.reduce((m, x) => { const k = f(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});

async function checkCommand(v, io, contract) {
  const file = resolve(v.claims);
  let data;
  try { data = validateClaims(readJson(file, 'claims')); } catch (e) { if (e instanceof ClaimsError) throw new CitationsError(e.message); throw e; }
  const corpus = load(v.corpus ? resolve(v.corpus) : data.corpus ? resolve(dirname(file), data.corpus) : DEFAULT_CORPUS);
  const register = buildRegister(corpus, data.unavailable_sources ?? []);
  const s = jevSetup(v, corpus, io.env, io.transport);
  let thresholds = { ...contract.thresholds.default, source: 'contract pre-registered default' };
  if (v.replay) { const b = readJson(v.replay, 'replay'); if (b.schema === BUNDLE_SCHEMA) thresholds = b.thresholds; }
  const results = withDecisions(await checkClaims({ claims: data.claims, register, client: s.client, allowed: s.allowed }), thresholds, { jevAsked: !!s.client });
  const claims = results.map((r) => ({ ...r, decision: (r.decisions.jev ?? r.decisions.strict).decision }));
  if (v.record && s.records) writeFileSync(v.record, `${JSON.stringify({ version: 1, provenance: 'recorded', note: `live ${PINNED_MODEL} citation-support responses`, records: s.records }, null, 2)}\n`);
  const report = {
    schema: RESULT_SCHEMA, mode: v.mode, model: PINNED_MODEL, rubric_version: CITATION_RUBRIC.version, rubric_sha256: CITATION_RUBRIC.sha256,
    arm: s.client ? 'jev' : 'strict', thresholds, corpus: corpusInfo(corpus),
    fabrication_claimed: false, note: FABRICATION_NOTE,
    claims, summary: { decisions: count(claims, (c) => c.decision), support: count(claims, (c) => c.support) },
    usage: s.client?.ledger() ?? null,
  };
  io.out(`${JSON.stringify(report, null, 2)}\n`);
  if (!corpus.complete) { io.err(`jev: ${corpus.errors.length} corpus source(s) failed to load; their sections are unavailable\n`); return 1; }
  return 0;
}

/** Load and check the fixtures the contract names. */
function loadFixtures(contract) {
  const file = resolve(dirname(contract.file), contract.fixtures);
  let raw;
  try { raw = readFileSync(file); } catch (e) { throw new CitationsError(`cannot read fixtures ${file}: ${e.code ?? e.message}`); }
  if (sha256(raw) !== contract.fixtures_sha256) throw new CitationsError('fixtures changed since the contract was frozen', 1);
  const fixtures = JSON.parse(raw);
  if (labelsDigest(fixtures) !== contract.labels_sha256) throw new CitationsError('reviewed labels changed since the contract was frozen', 1);
  const corpus = load(resolve(dirname(file), fixtures.corpus ?? '.'));
  if (corpus.manifestSha256 !== contract.manifest_sha256) throw new CitationsError('contract names a different corpus manifest', 1);
  const register = buildRegister(corpus, fixtures.unavailable_sources ?? []);
  try { validateFixtures(fixtures, register); } catch (e) { if (e instanceof ClaimsError) throw new CitationsError(`fixtures: ${e.message}`, 1); throw e; }
  return { fixtures, corpus, register };
}

const policy = (contract) => ({ grid: contract.thresholds.grid, default: contract.thresholds.default });

function runInfo(contract, corpus, jev, extra = {}) {
  return {
    jev, model: PINNED_MODEL, rubric_version: CITATION_RUBRIC.version, rubric_sha256: CITATION_RUBRIC.sha256,
    contract_sha256: contract.sha256, fixtures_sha256: contract.fixtures_sha256, labels_sha256: contract.labels_sha256,
    corpus: corpusInfo(corpus), price: contract.price ? { as_of: contract.price.as_of, input_usd_per_mtok: contract.price.input_usd_per_mtok, output_usd_per_mtok: contract.price.output_usd_per_mtok } : null,
    budget: contract.budget, ...extra,
  };
}

function summaryText(bundle, heading) {
  const h = bundle.metrics['held-out'];
  const lines = [`${heading}`, `jev: ${bundle.run.jev}${bundle.run.jev === 'not-run' ? ' (no Jev response exists; every Jev metric is unmeasured)' : ''}`,
    `thresholds: supported ${bundle.thresholds.supported}, contradicted ${bundle.thresholds.contradicted} (${bundle.thresholds.source})`,
    `held-out: ${h.claims} claims, ${h.judged} judged (${Object.entries(h.expected_support).map(([k, n]) => `${k} ${n}`).join(', ')})`];
  for (const [arm, a] of Object.entries(h.arms)) {
    if (a.status === 'not-run') { lines.push(`  ${arm}: not run`); continue; }
    lines.push(`  ${arm}: certified ${a.certified}, false-supported ${a.false_supported.count}, review ${a.review.count}/${h.claims}, supported recall ${a.supported_recall.hits}/${a.supported_recall.total}`);
  }
  lines.push(`  jev projection: ${h.cost.jev_projection.pairs} pairs, upper bound USD ${h.cost.jev_projection.upper_bound_usd}`);
  return `${lines.join('\n')}\n`;
}

async function evaluateCommand(v, io, contract) {
  if (!v.out) throw new CitationsError('--evaluate needs --out <file>');
  const out = resolve(v.out);
  if (existsSync(out)) throw new CitationsError(`--out file exists: ${v.out}`);
  const { fixtures, corpus, register } = loadFixtures(contract);
  const s = jevSetup(v, corpus, io.env, io.transport);
  let freeze;
  const { thresholds, cases, metrics } = await evaluateFixtures({
    fixtures, register, client: s.client, policy: policy(contract), price: contract.price, allowed: s.allowed,
    onThresholdsFrozen: s.jev === 'live' ? (thresholds) => {
      freeze = { before_held_out: true, at: new Date().toISOString(), requests_attempted: s.client.ledger().requests_attempted, records: s.records.length, thresholds };
      io.err(`jev: development thresholds frozen before held-out requests: ${JSON.stringify(freeze)}\n`);
    } : undefined,
  });
  const bundle = {
    schema: BUNDLE_SCHEMA, version: 1, provenance: s.provenance ?? 'recorded',
    note: s.jev === 'not-run' ? 'Code-only run: no Jev request was made and records is empty. The Jev arm is unmeasured.' : `Jev ${s.jev} run of ${PINNED_MODEL}: records holds every valid response used.`,
    records: s.records ?? [],
    run: runInfo(contract, corpus, s.jev, { usage: s.client?.ledger() ?? null, ...(freeze ? { freeze } : {}) }),
    thresholds, cases, metrics,
  };
  // Sanitized: no claim or source text, no key, no machine path; usage keeps counts and statuses only.
  if (bundle.run.usage) delete bundle.run.usage.request_latencies_ms;
  writeFileSync(out, `${JSON.stringify(bundle, null, 2)}\n`);
  io.out(v.json ? `${JSON.stringify(bundle, null, 2)}\n` : summaryText(bundle, `wrote ${v.out}`));
  return corpus.complete ? 0 : 1;
}

async function replayCommand(v, io, contract) {
  const bundle = readJson(v.replay, 'bundle');
  if (bundle.schema !== BUNDLE_SCHEMA) throw new CitationsError('--replay alone needs a citation bundle (from --evaluate)');
  if (bundle.run.contract_sha256 !== contract.sha256) throw new CitationsError('the bundle was made under a different contract', 1);
  if (bundle.run.rubric_sha256 !== CITATION_RUBRIC.sha256) throw new CitationsError('the bundle was made with a different rubric', 1);
  const { fixtures, corpus, register } = loadFixtures(contract);
  const client = bundle.run.jev === 'not-run' ? null : createJevClient({ mode: 'replay', replay: (() => { try { return loadReplay(v.replay); } catch (e) { throw new CitationsError(`replay: ${e.message}`); } })(), rubric: CITATION_RUBRIC });
  const again = await evaluateFixtures({ fixtures, register, client, policy: policy(contract), price: contract.price });
  const same = JSON.stringify(comparable(again.cases)) === JSON.stringify(comparable(bundle.cases))
    && JSON.stringify(again.thresholds) === JSON.stringify(bundle.thresholds);
  const report = { ...bundle, records: undefined, replay: { reproduced: same, cases: again.cases.length, records: bundle.records.length } };
  if (!same) report.replay.recomputed = { thresholds: again.thresholds, metrics: again.metrics };
  io.out(v.json ? `${JSON.stringify(report, null, 2)}\n` : summaryText(bundle, `replayed ${v.replay}: ${same ? 'reproduced' : 'DIFFERS'}`));
  if (!same) { io.err('jev: the bundle does not reproduce from its records and the current fixtures\n'); return 1; }
  return 0;
}

/** Run `citations`. io: { out, err, env, transport }; returns the exit status. */
export async function citations(v, io) {
  if (v.help) { io.out(CITATIONS_HELP); return 0; }
  const contract = loadContract(resolve(v.contract ?? DEFAULT_CONTRACT));
  const picked = [v.claims, v.evaluate].filter(Boolean).length;
  if (picked > 1) throw new CitationsError('citations takes one of --claims or --evaluate');
  if (!picked && !v.replay) throw new CitationsError('citations needs --claims <file>, --evaluate --out <file> or --replay <bundle>');
  if (!picked) return replayCommand(v, io, contract);
  v.mode ??= v.replay ? 'replay' : 'code';
  return v.claims ? checkCommand(v, io, contract) : evaluateCommand(v, io, contract);
}
