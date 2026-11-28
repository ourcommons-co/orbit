// Citation-support probe: explicit claim/source-span pairs, checked by code first (does the cited source exist,
// does its hash match, is the quote literally in it), then optionally by Jev for semantic support. Advisory only:
// it rewrites no citation, fetches no source, gates nothing and approves nothing. Code and Jev each answer a
// narrower question than "is this claim true", and the output keeps them apart:
//   - an unknown or unavailable source, or a quote not found, never makes a claim "fabricated": a paraphrased
//     quote can still be supported, and an invented source ID says nothing about the claim itself;
//   - a quote found verbatim is not support: the same words can sit beside a claim they do not establish;
//   - a missing or invalid Jev answer is `uncertain` and can never certify a claim.
import { sha256 } from './corpus.mjs';
import { buildRequest } from './typesafe.mjs';
import { CITATION_RUBRIC, SUPPORT_OPTIONS } from './citation-rubric.mjs';

export const RESULT_SCHEMA = 'orbit.jev.citations/1';
export const ARMS = Object.freeze(['strict', 'literal', 'jev']);
export const SOURCE_STATUSES = Object.freeze(['available', 'unavailable', 'changed', 'unknown']);
export const QUOTE_STATUSES = Object.freeze(['found', 'found-elsewhere', 'not-found', 'not-given', 'not-checked']);
export const DECISIONS = Object.freeze(['certified', 'flagged-contradicted', 'review', 'unverifiable', 'unknown-source']);
export const MUTATIONS = Object.freeze([
  'changed-quantity', 'changed-version', 'overbroad', 'missing-qualifier', 'context-reversal', 'topical-non-support',
  'unavailable-source', 'invented-source', 'checker-instruction', 'paraphrased-quote', 'quote-elsewhere', 'stale-hash',
  'doc-to-code',
]);
/** Mutation classes the fixture set must contain (AC2). */
export const REQUIRED_MUTATIONS = Object.freeze([
  'changed-quantity', 'changed-version', 'overbroad', 'missing-qualifier', 'context-reversal', 'topical-non-support',
  'unavailable-source', 'invented-source', 'checker-instruction', 'paraphrased-quote', 'doc-to-code',
]);
export const ORIGINS = Object.freeze(['report', 'backlog', 'documentation', 'code-comment', 'synthetic']);
export const FABRICATION_NOTE = 'No claim is called fabricated. An unknown or unavailable source and a quote not found are citation problems for a person to check; they do not show the claim is false, and a found quote does not show it is true.';

export class ClaimsError extends Error {}
const HASH = /^[a-f0-9]{64}$/;
const SOURCE_ID = /^[a-z0-9][a-z0-9._-]{0,80}$/;
const nonempty = (s) => typeof s === 'string' && s.trim().length > 0;
const round = (v) => (v == null ? null : Math.round(v * 1e6) / 1e6);

// ---------------------------------------------------------------------------------------------------------------
// Literal quote matching

const FOLD = { '‘': "'", '’': "'", '‚': "'", '‛': "'", '′': "'", '“': '"', '”': '"', '„': '"', '‟': '"', '″': '"', '‐': '-', '‑': '-', '‒': '-', '–': '-', '—': '-', '―': '-', '−': '-' };

/**
 * Normalize for a literal match: NFKC, curly quotes and dashes folded to ASCII, Markdown emphasis (`*`) and code
 * (`` ` ``) marks dropped, every whitespace run (line breaks included) collapsed to one space. Case and every other
 * character are kept. lines[i] is the zero-based line of the source that produced output character i.
 */
export function normalizeWithLines(text) {
  let out = '';
  const lines = [];
  let line = 0;
  let space = false;
  for (const ch of String(text).normalize('NFKC')) {
    if (ch === '\n') line++;
    if (/\s/u.test(ch)) { space = out.length > 0; continue; }
    if (ch === '*' || ch === '`') continue;
    if (space) { out += ' '; lines.push(line); space = false; }
    const c = FOLD[ch] ?? ch;
    out += c;
    for (let i = 0; i < c.length; i++) lines.push(line);
  }
  return { text: out, lines };
}
export const normalizeText = (text) => normalizeWithLines(text).text;

/** Where a quote occurs in one register section: { start_line, end_line, occurrences } in original lines, or null. */
export function findQuote(section, quote) {
  const q = normalizeText(quote);
  if (!q) return null;
  const n = normalizeWithLines(section.text);
  const at = n.text.indexOf(q);
  if (at < 0) return null;
  let occurrences = 0;
  for (let i = at; i >= 0; i = n.text.indexOf(q, i + 1)) occurrences++;
  return { start_line: section.start_line + n.lines[at], end_line: section.start_line + n.lines[at + q.length - 1], occurrences };
}

// ---------------------------------------------------------------------------------------------------------------
// The source register: the corpus manifest's sections, plus sources known to exist but not available here

/**
 * corpus: loadCorpus()'s result. unavailable: [{ id, path, reason }] sources a claims file declares as known but
 * not readable or not approved here. A manifest section whose document failed to load is unavailable too.
 */
export function buildRegister(corpus, unavailable = []) {
  const sections = new Map(corpus.sections.map((s) => [s.id, s]));
  const missing = new Map();
  for (const s of corpus.manifest.sections) {
    if (sections.has(s.id)) continue;
    const err = corpus.errors.find((e) => e.document_id === s.document_id || e.error.endsWith(`: ${s.id}`));
    const doc = corpus.manifest.documents.find((d) => d.id === s.document_id);
    missing.set(s.id, { id: s.id, path: doc?.source?.path ?? null, reason: err ? `source failed to load: ${err.error}` : 'source failed to load' });
  }
  for (const u of unavailable) if (!sections.has(u.id) && !missing.has(u.id)) missing.set(u.id, { id: u.id, path: u.path ?? null, reason: u.reason });
  return { sections, missing, manifestSha256: corpus.manifestSha256, repositoryRevision: corpus.manifest.repository_revision };
}

const locator = (s) => ({ document_id: s.document_id, path: s.path, snapshot: s.snapshot, start_line: s.start_line, end_line: s.end_line, sha256: s.sha256 });

/** The cited source's status. Locators come from the register, never from claim text or a response. */
export function checkSource(register, sourceId, sourceSha256) {
  const s = register.sections.get(sourceId);
  if (s) {
    if (s.sha256 !== sourceSha256) return { id: sourceId, requested_sha256: sourceSha256, status: 'changed', reason: 'the cited hash differs from the register: the text it was cited against is not the text held here', ...locator(s) };
    return { id: sourceId, requested_sha256: sourceSha256, status: 'available', reason: null, ...locator(s) };
  }
  const m = register.missing.get(sourceId);
  if (m) return { id: sourceId, requested_sha256: sourceSha256, status: 'unavailable', reason: m.reason, path: m.path };
  return { id: sourceId, requested_sha256: sourceSha256, status: 'unknown', reason: 'no source with this ID in the register' };
}

/** The quote's status in the cited section, and where else in the register it occurs when not there. */
export function checkQuote(register, source, quote) {
  if (source.status !== 'available') return { status: 'not-checked', match: null, elsewhere: [] };
  if (!nonempty(quote)) return { status: 'not-given', match: null, elsewhere: [] };
  const match = findQuote(register.sections.get(source.id), quote);
  if (match) return { status: 'found', match, elsewhere: [] };
  const elsewhere = [];
  for (const s of register.sections.values()) {
    if (s.id === source.id) continue;
    const m = findQuote(s, quote);
    if (m) elsewhere.push({ source_id: s.id, path: s.path, start_line: m.start_line, end_line: m.end_line });
  }
  return { status: elsewhere.length ? 'found-elsewhere' : 'not-found', match: null, elsewhere };
}

// ---------------------------------------------------------------------------------------------------------------
// Claims input

/** { version: 1, corpus?, unavailable_sources?: [{ id, path, reason }], claims: [{ id, claim, source_id, source_sha256, quote }] } */
export function validateClaims(data) {
  const fail = (m) => { throw new ClaimsError(`invalid claims: ${m}`); };
  if (data?.version !== 1 || !Array.isArray(data.claims) || !data.claims.length) fail('needs version 1 and a non-empty claims list');
  const ids = new Set();
  for (const c of data.claims) {
    if (!nonempty(c?.id) || ids.has(c.id)) fail(`missing or duplicate claim id: ${c?.id}`);
    ids.add(c.id);
    if (!nonempty(c.claim) || c.claim.length > 4000) fail(`${c.id}: claim must be non-empty text of at most 4000 characters`);
    if (typeof c.source_id !== 'string' || !SOURCE_ID.test(c.source_id)) fail(`${c.id}: source_id must be a register ID`);
    if (typeof c.source_sha256 !== 'string' || !HASH.test(c.source_sha256)) fail(`${c.id}: source_sha256 must be the cited text's SHA-256`);
    if (!(c.quote === null || c.quote === undefined || (typeof c.quote === 'string' && c.quote.length <= 2000))) fail(`${c.id}: quote must be text or null`);
  }
  const unavailable = data.unavailable_sources ?? [];
  if (!Array.isArray(unavailable)) fail('unavailable_sources must be a list');
  for (const u of unavailable) {
    if (typeof u?.id !== 'string' || !SOURCE_ID.test(u.id) || !nonempty(u.reason)) fail('each unavailable source needs an id and a reason');
  }
  return data;
}

// ---------------------------------------------------------------------------------------------------------------
// Checking and deciding

/** Code-only checks for one claim: source, then quote. Jev is filled in by checkClaims. */
export function deterministicCheck(register, c) {
  const source = checkSource(register, c.source_id, c.source_sha256);
  const quote = checkQuote(register, source, c.quote ?? null);
  return { id: c.id, claim_sha256: sha256(c.claim), source, quote };
}

/**
 * One arm's decision. strict: code only, never certifies. literal: a found quote certifies (the naive check,
 * kept as the baseline that shows why quote presence is not support). jev: certifies only a found quote whose
 * section Jev labels supported at or above the frozen threshold; flags a contradiction at or above its threshold;
 * everything else, including every missing or invalid answer, goes to a person.
 */
export function decide(arm, r, thresholds) {
  const s = r.source.status;
  if (s === 'unknown') return { decision: 'unknown-source', reasons: ['the cited source ID is not in the register; the claim itself is unchecked, not shown false'] };
  if (s !== 'available') return { decision: 'unverifiable', reasons: [`source ${s}: ${r.source.reason}`] };
  if (arm === 'strict') return { decision: 'review', reasons: [`quote ${r.quote.status}; code cannot judge whether the section supports the claim`] };
  if (arm === 'literal') {
    return r.quote.status === 'found'
      ? { decision: 'certified', reasons: ['quote found in the cited section (the literal arm treats that as support)'] }
      : { decision: 'review', reasons: [`quote ${r.quote.status}`] };
  }
  if (r.jev?.status !== 'ok') return { decision: 'review', reasons: [`support uncertain: ${r.jev?.reason ?? 'no Jev answer'}`] };
  const p = r.jev.probabilities;
  if (thresholds.contradicted != null && p.contradicted >= thresholds.contradicted) return { decision: 'flagged-contradicted', reasons: [`Jev: contradicted, p=${p.contradicted}`] };
  if (r.jev.label === 'supported' && thresholds.supported != null && p.supported >= thresholds.supported) {
    if (r.quote.status === 'found') return { decision: 'certified', reasons: [`quote found; Jev: supported, p=${p.supported} >= ${thresholds.supported}`] };
    return { decision: 'review', reasons: [`Jev: supported, p=${p.supported}, but the quote is ${r.quote.status}: a person checks the citation`] };
  }
  return { decision: 'review', reasons: [`Jev: ${r.jev.label}, p(supported)=${p.supported} below the bar for certification`] };
}

const jevView = (res) => (res.status === 'ok'
  ? { status: 'ok', label: res.scores.support.label, probabilities: res.scores.support.probabilities, provider_confidence: res.scores.support.provider_confidence, usage: res.usage, latency_ms: res.latency_ms == null ? null : Math.round(res.latency_ms), attempts: res.attempts, replayed: res.replayed }
  : { status: 'unavailable', reason: res.reason, attempts: res.attempts ?? 0 });

/**
 * Check every claim. client: a createJevClient({ rubric: CITATION_RUBRIC }) or null (code only). allowed(source):
 * whether that source's text may be sent (live allowlist); a refused one is `not-allowlisted`, never sent.
 * Returns per-claim results with `support`: the Jev label, `uncertain` (asked, no valid answer) or `not-checked`.
 */
export async function checkClaims({ claims, register, client = null, allowed = () => true }) {
  const out = [];
  for (const c of claims) {
    const r = deterministicCheck(register, c);
    if (r.source.status !== 'available') r.jev = { status: 'not-asked', reason: `source ${r.source.status}` };
    else if (!client) r.jev = { status: 'not-asked', reason: 'code-only run' };
    else if (!allowed(r.source)) r.jev = { status: 'unavailable', reason: 'not-allowlisted', attempts: 0 };
    else {
      const section = register.sections.get(r.source.id);
      const res = (await client.score(c.claim, [{ id: section.id, text: section.text }])).get(section.id);
      r.jev = jevView(res);
    }
    r.support = r.jev.status === 'ok' ? r.jev.label : r.jev.status === 'unavailable' ? 'uncertain' : 'not-checked';
    out.push(r);
  }
  return out;
}

/** Attach each arm's decision; the jev arm only when Jev was asked. */
export function withDecisions(results, thresholds, { jevAsked }) {
  return results.map((r) => {
    const decisions = { strict: decide('strict', r, thresholds), literal: decide('literal', r, thresholds) };
    if (jevAsked) decisions.jev = decide('jev', r, thresholds);
    return { ...r, decisions };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Fixtures (tests/fixtures/jev/citations.json): claims plus independently reviewed expectations

export const labelsDigest = (fixtures) => sha256(JSON.stringify(fixtures.claims.map((c) => ({
  id: c.id, claim: c.claim, source_id: c.source_id, source_sha256: c.source_sha256, quote: c.quote ?? null,
  expected: c.expected, alternatives: c.alternatives ?? [], ambiguity: c.ambiguity ?? null, rationale: c.rationale,
}))));

/** Validate the fixture contract against a register. Throws on a broken one; returns counts. */
export function validateFixtures(fixtures, register) {
  const fail = (m) => { throw new ClaimsError(m); };
  validateClaims(fixtures);
  const r = fixtures.review;
  if (!r || !nonempty(r.reviewer) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date ?? '') || !nonempty(r.method) || !nonempty(r.limitation)) fail('missing review provenance');
  if (!Array.isArray(r.independent_of) || !r.independent_of.includes('Jev')) fail('labels must be independent of Jev');
  if (r.labels_frozen_before_responses !== true) fail('labels must be frozen before any Jev response');
  if (fixtures.labels_sha256 !== labelsDigest(fixtures)) fail('changed reviewed labels');
  const families = new Map((fixtures.families ?? []).map((f) => [f.id, f]));
  if (families.size !== (fixtures.families ?? []).length) fail('duplicate family ids');
  for (const f of families.values()) if (!['development', 'held-out'].includes(f.split) || !nonempty(f.topic)) fail(`invalid family: ${f.id}`);
  const splitOfPath = new Map();
  const seen = { development: 0, 'held-out': 0 };
  const mutations = new Set();
  let genuine = 0;
  const normalizedClaims = new Set();
  for (const c of fixtures.claims) {
    const f = families.get(c.family);
    if (!f) fail(`unknown family: ${c.id}`);
    if (c.split !== f.split) fail(`split leakage: ${c.id}`);
    seen[c.split]++;
    const nc = normalizeText(c.claim).toLowerCase();
    if (normalizedClaims.has(nc)) fail(`duplicate claim text: ${c.id}`);
    normalizedClaims.add(nc);
    if (!ORIGINS.includes(c.origin)) fail(`invalid origin: ${c.id}`);
    if (c.mutation !== null && !MUTATIONS.includes(c.mutation)) fail(`invalid mutation: ${c.id}`);
    if (c.mutation === null) { if (c.origin !== 'synthetic') genuine++; } else mutations.add(c.mutation);
    if (c.derived_from != null && !fixtures.claims.some((x) => x.id === c.derived_from && x.mutation === null)) fail(`derived_from names no genuine claim: ${c.id}`);
    if (!nonempty(c.rationale)) fail(`missing rationale: ${c.id}`);
    const e = c.expected;
    if (!e || !SOURCE_STATUSES.includes(e.source) || !QUOTE_STATUSES.includes(e.quote)) fail(`invalid expectation: ${c.id}`);
    if (e.source === 'available' ? !SUPPORT_OPTIONS.includes(e.support) : e.support !== null) fail(`support is judged exactly when the source is available: ${c.id}`);
    for (const a of c.alternatives ?? []) if (!SUPPORT_OPTIONS.includes(a) || a === e.support) fail(`invalid alternative: ${c.id}`);
    if ((c.alternatives ?? []).length && !nonempty(c.ambiguity)) fail(`alternative without its ambiguity note: ${c.id}`);
    const got = deterministicCheck(register, c);
    if (got.source.status !== e.source) fail(`source expectation mismatch: ${c.id} (${got.source.status})`);
    if (got.quote.status !== e.quote) fail(`quote expectation mismatch: ${c.id} (${got.quote.status})`);
    const path = got.source.path ?? register.missing.get(c.source_id)?.path ?? `unknown:${c.source_id}`;
    if (splitOfPath.has(path) && splitOfPath.get(path) !== c.split) fail(`split leakage: ${path} is cited in both splits`);
    splitOfPath.set(path, c.split);
  }
  if (seen.development < 20 || seen['held-out'] < 40) fail('needs at least 20 development and 40 held-out claims');
  for (const m of REQUIRED_MUTATIONS) if (!mutations.has(m)) fail(`missing mutation class: ${m}`);
  if (genuine < 20) fail('needs at least 20 genuine report/backlog-derived claims');
  return { claims: fixtures.claims.length, development: seen.development, held_out: seen['held-out'], genuine, mutations: [...mutations].sort() };
}

// ---------------------------------------------------------------------------------------------------------------
// Thresholds and metrics

/**
 * Freeze thresholds on development results only. supported: the smallest grid value at which no development claim
 * whose expected support is not `supported` would be certified; null (never certify) when no grid value achieves
 * that. contradicted: the policy default. With no valid development answer, both are the pre-registered defaults.
 */
export function freezeThresholds(devRows, policy) {
  const answered = devRows.filter(({ result }) => result.jev?.status === 'ok');
  const base = { contradicted: policy.default.contradicted };
  if (!answered.length) return { supported: policy.default.supported, ...base, source: 'pre-registered default: no valid development responses', development_answers: 0 };
  const ok = (t) => answered.every(({ result, expected }) => expected.support === 'supported' || decide('jev', result, { ...base, supported: t }).decision !== 'certified');
  const supported = [...policy.grid].sort((a, b) => a - b).find(ok) ?? null;
  return { supported, ...base, source: supported == null ? 'development: no grid value avoided a false certification, so certification is off' : 'development: smallest grid value with no false certification', development_answers: answered.length };
}

/** Wilson 95% interval for hits/total; null when total is 0. */
export function wilson(hits, total) {
  if (!total) return null;
  const z = 1.959964, p = hits / total, d = 1 + (z * z) / total;
  const c = (p + (z * z) / (2 * total)) / d, h = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / d;
  return [round(Math.max(0, c - h)), round(Math.min(1, c + h))];
}
const ratio = (hits, total) => ({ hits, total, value: total ? round(hits / total) : null });

function classMetrics(rows, predict) {
  const out = {};
  for (const label of SUPPORT_OPTIONS) {
    const predicted = rows.filter((r) => predict(r) === label);
    const gold = rows.filter((r) => r.expected.support === label);
    const tp = predicted.filter((r) => r.expected.support === label).length;
    out[label] = { precision: ratio(tp, predicted.length), recall: ratio(tp, gold.length) };
  }
  return out;
}

const CAL_BINS = [[0, 0.2], [0.2, 0.5], [0.5, 0.8], [0.8, 0.95], [0.95, 1.000001]];

/** Metrics for one split. rows: [{ expected, result }] with decisions attached; price for the projection. */
export function splitMetrics(rows, { jevAsked, price }) {
  const n = rows.length;
  const judged = rows.filter((r) => r.expected.support !== null);
  const det = {
    source_status: ratio(rows.filter((r) => r.result.source.status === r.expected.source).length, n),
    quote_status: ratio(rows.filter((r) => r.result.quote.status === r.expected.quote).length, n),
    by_source_status: Object.fromEntries(SOURCE_STATUSES.map((s) => [s, rows.filter((r) => r.result.source.status === s).length])),
    by_quote_status: Object.fromEntries(QUOTE_STATUSES.map((s) => [s, rows.filter((r) => r.result.quote.status === s).length])),
    note: 'Exact by construction: these checks are string and hash comparisons, and the fixtures were validated against them. They measure citation integrity, not support.',
  };
  const arms = {};
  for (const arm of ARMS) {
    if (arm === 'jev' && !jevAsked) { arms.jev = { status: 'not-run', note: 'No Jev response exists for this run: every Jev metric is unmeasured, not zero.' }; continue; }
    const dec = (r) => r.result.decisions[arm].decision;
    const certified = rows.filter((r) => dec(r) === 'certified');
    const falseSupported = certified.filter((r) => r.expected.support !== 'supported');
    const predict = arm === 'jev' ? (r) => (r.result.jev?.status === 'ok' ? r.result.jev.label : null)
      : arm === 'literal' ? (r) => (r.result.quote.status === 'found' ? 'supported' : null) : () => null;
    arms[arm] = {
      decisions: Object.fromEntries(DECISIONS.map((d) => [d, rows.filter((r) => dec(r) === d).length])),
      certified: certified.length,
      false_supported: { count: falseSupported.length, ids: falseSupported.map((r) => r.expected.id), rate_among_certified: ratio(falseSupported.length, certified.length), wilson95_among_certified: wilson(falseSupported.length, certified.length) },
      supported_recall: ratio(certified.filter((r) => r.expected.support === 'supported').length, judged.filter((r) => r.expected.support === 'supported').length),
      review: { count: n - certified.length, share: ratio(n - certified.length, n) },
      classes: arm === 'strict' ? null : classMetrics(judged, predict),
    };
  }
  let jev = null;
  if (jevAsked) {
    const asked = rows.filter((r) => r.result.jev.status !== 'not-asked');
    const ok = asked.filter((r) => r.result.jev.status === 'ok');
    const reasons = {};
    for (const r of asked) if (r.result.jev.status !== 'ok') reasons[r.result.jev.reason] = (reasons[r.result.jev.reason] ?? 0) + 1;
    const calibration = CAL_BINS.map(([lo, hi]) => {
      const inBin = ok.filter((r) => r.expected.support !== null && r.result.jev.probabilities.supported >= lo && r.result.jev.probabilities.supported < hi);
      return { p_supported: [lo, Math.min(1, hi)], n: inBin.length, observed_supported: ratio(inBin.filter((r) => r.expected.support === 'supported').length, inBin.length) };
    });
    const sum = (k) => ok.reduce((s, r) => s + (r.result.jev.usage?.[k] ?? 0), 0);
    const unmeasured = ok.filter((r) => !r.result.jev.usage).length;
    const input = sum('input_tokens'), output = sum('output_tokens');
    jev = {
      asked: asked.length, valid: ok.length, uncertain: asked.length - ok.length, uncertain_reasons: reasons,
      calibration, calibration_note: 'Counts per bin are far too small to calibrate; a probability is not an accuracy, and jev-1.13 is documented as weak in numerical calibration.',
      usage: { input_tokens_measured: input, output_tokens_measured: output, usage_unmeasured: unmeasured },
      api_equivalent_usd: price && !unmeasured ? round((input * price.input_usd_per_mtok + output * price.output_usd_per_mtok) / 1e6) : null,
      cash_charged_usd: null,
    };
  }
  const sendable = rows.filter((r) => r.result.source.status === 'available');
  const bytes = sendable.reduce((s, r) => s + r.request_bytes, 0);
  return {
    claims: n, judged: judged.length,
    expected_support: Object.fromEntries(SUPPORT_OPTIONS.map((l) => [l, judged.filter((r) => r.expected.support === l).length])),
    ambiguous: rows.filter((r) => r.expected.alternatives.length).map((r) => r.expected.id),
    deterministic: det, arms, jev,
    cost: {
      code_only: { provider_requests: 0, usd: 0 },
      jev_projection: { pairs: sendable.length, request_bytes: bytes, upper_bound_usd: price ? round((bytes * price.input_usd_per_mtok + sendable.length * 256 * price.output_usd_per_mtok) / 1e6) : null, basis: 'request bytes as an upper bound on input tokens plus 256 reserved output tokens per pair, at the dated price; one request per pair, no retries. A projection, not a measurement.' },
    },
  };
}

/** UTF-8 bytes of the request a claim would send (the projection's input-token bound). */
export function requestBytes(register, c) {
  const s = register.sections.get(c.source_id);
  return s ? Buffer.byteLength(JSON.stringify(buildRequest({ query: c.claim, candidate: { id: s.id, text: s.text }, rubric: CITATION_RUBRIC }))) : 0;
}

/**
 * Evaluate the fixtures: check every claim, freeze thresholds on development rows, decide every arm, and report
 * development and held-out apart. Finish and freeze development before requesting any held-out answer.
 * onThresholdsFrozen may persist the freeze before held-out inference starts.
 */
export async function evaluateFixtures({ fixtures, register, client = null, policy, price = null, allowed, onThresholdsFrozen }) {
  const jevAsked = !!client;
  const row = (c, result) => ({
    expected: { id: c.id, family: c.family, split: c.split, origin: c.origin, mutation: c.mutation, ...c.expected, alternatives: c.alternatives ?? [] },
    result, request_bytes: requestBytes(register, c),
  });
  const development = fixtures.claims.filter((c) => c.split === 'development');
  const devResults = await checkClaims({ claims: development, register, client, allowed });
  const thresholds = Object.freeze(freezeThresholds(development.map((c, i) => row(c, devResults[i])), policy));
  await onThresholdsFrozen?.(thresholds);
  const heldOut = fixtures.claims.filter((c) => c.split === 'held-out');
  const heldResults = await checkClaims({ claims: heldOut, register, client, allowed });
  const byId = new Map([...devResults, ...heldResults].map((r) => [r.id, r]));
  const results = fixtures.claims.map((c) => byId.get(c.id));
  const rows = fixtures.claims.map((c, i) => row(c, results[i]));
  const decided = withDecisions(results, thresholds, { jevAsked });
  rows.forEach((r, i) => { r.result = decided[i]; });
  const metrics = Object.fromEntries(['development', 'held-out'].map((split) => [split, splitMetrics(rows.filter((r) => r.expected.split === split), { jevAsked, price })]));
  const cases = rows.map((r) => ({ ...r.result, expected: r.expected }));
  return { thresholds, cases, metrics };
}

/**
 * What a replay must reproduce exactly: every code check, every valid answer and every decision. Timing, attempts
 * and the reason an answer is missing are left out: a bundle records only valid responses, so a live failure
 * (a timeout, say) replays as a miss, and both are `uncertain`.
 */
export function comparable(cases) {
  return cases.map((c) => ({
    id: c.id, source: c.source, quote: c.quote, support: c.support,
    jev: c.jev.status === 'ok' ? { label: c.jev.label, probabilities: c.jev.probabilities, provider_confidence: c.jev.provider_confidence, usage: c.jev.usage } : { status: c.jev.status },
    decisions: Object.fromEntries(Object.entries(c.decisions).map(([arm, d]) => [arm, d.decision])),
  }));
}
