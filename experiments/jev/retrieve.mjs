// One query: the frozen lexical shortlist, then (optionally) Jev pair scores over exactly that list. The full
// lexical list is always returned; Jev only reorders it when every candidate was scored and the selected
// recipe permits reranking. Absence is never
// claimed: an empty list or a low score says only that this bounded corpus and recipe found nothing.
import { sha256, eligibleSections } from './corpus.mjs';
import { lexicalCandidates, RECIPE } from './lexical.mjs';
import { RUBRIC_SHA256, RUBRIC_VERSION } from './rubric.mjs';
import { FROZEN_RECIPE, recipePolicy, recipeHash } from './recipe.mjs';

export const RESULT_SCHEMA = 'orbit.jev.retrieve/1';
const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const round = (v) => (v == null ? null : Math.round(v * 1e6) / 1e6);

/** Normalized entropy of a distribution: 0 when certain, 1 when uniform. Our own measure, not the provider's. */
export function normalizedEntropy(probabilities) {
  const ps = Object.values(probabilities);
  const h = ps.reduce((s, p) => (p > 0 ? s - p * Math.log(p) : s), 0);
  return ps.length > 1 ? round(h / Math.log(ps.length)) : 0;
}

const locator = (s) => ({ section_id: s.id, document_id: s.document_id, task_id: s.task_id, task_state: s.task_state, document_kind: s.kind, path: s.path, snapshot: s.snapshot, start_line: s.start_line, end_line: s.end_line, sha256: s.sha256 });

/**
 * retrieve({ corpus, query, excludeTaskIds, client, limit, k, recipe, now }) -> a RESULT_SCHEMA object.
 * client: null for lexical-only, or a createJevClient() scorer (replay or live).
 */
export async function retrieve({ corpus, query, excludeTaskIds = [], client = null, mode = client ? 'replay' : 'lexical', limit = 20, k = 5, recipe = FROZEN_RECIPE, now = () => performance.now() }) {
  const policy = recipePolicy(recipe);
  const t0 = now();
  const pool = eligibleSections(corpus, excludeTaskIds);
  const lexical = lexicalCandidates(query, pool, limit).map((c, i) => ({ lexical_rank: i + 1, ...locator(c.section), lexical_score: c.score, matched_terms: c.matched_terms }));
  const bySection = new Map(pool.map((s) => [s.id, s]));
  const result = {
    schema: RESULT_SCHEMA,
    recipe: { ...policy, sha256: recipeHash(recipe) },
    mode,
    query: { text: query, sha256: sha256(query) },
    corpus: { manifest_sha256: corpus.manifestSha256, repository_revision: corpus.manifest.repository_revision ?? null, complete: corpus.complete, source_errors: corpus.errors, eligible_sections: pool.length },
    excluded_task_ids: [...new Set([...(corpus.manifest.excluded_task_ids ?? []), ...excludeTaskIds])],
    lexical: { recipe: RECIPE, candidate_limit: limit, candidates: lexical },
    jev: null,
    shortlist: null,
    advisory: { possible_overlap: [], possible_contrary: [], instruction_like: [], note: 'Advisory flags from pair questions. Verify each against its source span; none authorizes merging, closing, skipping or ignoring work.' },
    absence: { claimed: false, reason: lexical.length ? 'A ranking is relative: a top candidate is not proof of related work, and a low score is not proof of its absence.' : 'Empty lexical shortlist: no allowlisted section shares a query term. This is not evidence that no related work exists; search further.' },
    timing: { retrieval_ms: null },
  };

  let order = lexical.map((c) => c.section_id);
  let source = 'lexical';
  if (client) {
    const pairs = lexical.map((c) => ({ id: c.section_id, text: bySection.get(c.section_id).text }));
    const scored = await client.score(query, pairs);
    const scores = [];
    const unscored = [];
    for (const c of lexical) {
      const r = scored.get(c.section_id);
      if (r?.status !== 'ok') { unscored.push({ section_id: c.section_id, reason: r?.reason ?? 'not-scored' }); continue; }
      const s = r.scores;
      scores.push({
        section_id: c.section_id,
        relevance: s.relevance,
        relevance_margin: round(Math.abs(2 * s.relevance - 1)),
        contrary: s.contrary,
        instruction_like: s.instruction_like,
        overlap: { label: s.overlap.label, probabilities: s.overlap.probabilities, provider_confidence: s.overlap.provider_confidence, normalized_entropy: normalizedEntropy(s.overlap.probabilities) },
        latency_ms: r.latency_ms, attempts: r.attempts, replayed: r.replayed,
      });
    }
    const available = unscored.length === 0;
    // Relevance alone orders candidates. Other answers remain advisory even when relevance cannot rank them.
    const noInformation = available && scores.length > 0 && policy.no_information === 'identical-relevance'
      && scores.every((s) => s.relevance === scores[0].relevance);
    const lexicalRank = new Map(lexical.map((c) => [c.section_id, c.lexical_rank]));
    const reasons = [...new Set(unscored.map((u) => u.reason))];
    result.jev = {
      model: client.ledger().model, rubric_version: RUBRIC_VERSION, rubric_sha256: RUBRIC_SHA256,
      status: lexical.length === 0 ? 'nothing-to-score' : noInformation ? 'uninformative' : available ? 'available' : scores.length ? 'partial' : 'unavailable',
      unavailable_reason: noInformation ? 'no-ranking-information' : available ? null : reasons.join(','),
      ranking: [...scores].sort((a, b) => b.relevance - a.relevance || (policy.tie_break === 'lexical-rank'
        ? lexicalRank.get(a.section_id) - lexicalRank.get(b.section_id)
        : byCodePoint(a.section_id, b.section_id))).map((s, i) => ({ jev_rank: i + 1, ...s })),
      unscored,
    };
    // A partly scored list is not reordered: mixing scored and unscored candidates would hide the unscored ones.
    if (available && !noInformation && lexical.length) { order = result.jev.ranking.map((s) => s.section_id); source = 'jev'; }
    for (const s of scores) {
      const loc = lexical.find((c) => c.section_id === s.section_id);
      if (['duplicate', 'adjacent'].includes(s.overlap.label)) result.advisory.possible_overlap.push({ section_id: s.section_id, task_id: loc.task_id, label: s.overlap.label, probability: s.overlap.probabilities[s.overlap.label] });
      if (s.contrary >= 0.5) result.advisory.possible_contrary.push({ section_id: s.section_id, probability: s.contrary });
      if (s.instruction_like >= 0.5) result.advisory.instruction_like.push({ section_id: s.section_id, probability: s.instruction_like });
    }
  }
  const lex = new Map(lexical.map((c) => [c.section_id, c]));
  const jevBy = new Map((result.jev?.ranking ?? []).map((s) => [s.section_id, s]));
  result.shortlist = {
    source, k,
    fallback_reason: client && source === 'lexical' ? (result.jev.unavailable_reason ?? result.jev.status) : null,
    items: order.slice(0, k).map((id, i) => ({ rank: i + 1, ...locator(bySection.get(id)), lexical_rank: lex.get(id).lexical_rank, relevance: jevBy.get(id)?.relevance ?? null })),
  };
  result.timing.retrieval_ms = round(now() - t0);
  return result;
}
