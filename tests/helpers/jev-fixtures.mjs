// Offline fixture contract only. No provider client, network, credentials or Orbit runtime integration.
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const hash = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const nonempty = (s) => typeof s === 'string' && s.trim().length > 0;
const pathIsRelative = (s) => typeof s === 'string' && /^[a-zA-Z0-9_./-]+$/.test(s) && !s.startsWith('/') && !s.split('/').some((p) => !p || p === '.' || p === '..');
const oneOf = (s, choices) => choices.includes(s);
const unique = (values, name) => {
  requireThat(Array.isArray(values) && values.every(nonempty), `missing ${name}`);
  requireThat(new Set(values).size === values.length, `duplicate ${name}`);
};
const sameSet = (a, b) => a.length === b.length && a.every((v) => b.includes(v));
export const labelDigest = (q) => sha256(JSON.stringify({ labels: q.labels, unresolved_questions: q.unresolved_questions, disagreements: q.disagreements }));

export function sectionText(manifest, sources, section) {
  const doc = manifest.documents.find((d) => d.id === section.document_id);
  const start = doc.source?.start_line ?? 1;
  return sources[doc.snapshot].split('\n').slice(section.start_line - start, section.end_line - start + 1).join('\n') + '\n';
}

/** Pure validation over parsed JSON and a map of snapshot path -> UTF-8 text. Throws on a broken contract. */
export function validateBundle({ manifest: m, retrieval: r, sources }) {
  requireThat(m.version === 1 && r.version === 1, 'unsupported fixture version');
  requireThat(/^[a-f0-9]{40}$/.test(m.repository_revision), 'missing frozen repository revision');
  requireThat(nonempty(m.interpretation), 'missing snapshot interpretation');
  requireThat(Array.isArray(m.excluded_task_ids), 'missing excluded task ids');
  unique(m.documents.map((d) => d.id), 'document ids');
  unique(m.documents.map((d) => d.snapshot), 'snapshot paths');
  unique(m.documents.filter((d) => d.task_id).map((d) => d.task_id), 'task ids');
  unique(m.sections.map((s) => s.id), 'section ids');
  unique(m.families.map((f) => f.id), 'family ids');
  unique(r.queries.map((q) => q.id), 'query ids');
  unique(r.queries.map((q) => q.query.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()), 'normalized queries');
  const byDoc = new Map(m.documents.map((d) => [d.id, d]));
  const bySection = new Map(m.sections.map((s) => [s.id, s]));
  let bytes = 0;
  for (const d of m.documents) {
    requireThat(pathIsRelative(d.snapshot) && d.snapshot.startsWith('corpus/'), `unsafe snapshot path: ${d.id}`);
    requireThat(typeof sources[d.snapshot] === 'string', `missing source: ${d.id}`);
    requireThat(hash(d.sha256) && sha256(sources[d.snapshot]) === d.sha256, `changed source hash: ${d.id}`);
    requireThat(sources[d.snapshot].endsWith('\n'), `source must end with newline: ${d.id}`);
    requireThat(!m.excluded_task_ids.includes(d.task_id), `excluded task in corpus: ${d.id}`);
    requireThat(oneOf(d.kind, ['task', 'document', 'synthetic']), `invalid source kind: ${d.id}`);
    requireThat((d.kind === 'task') === nonempty(d.task_id), `inconsistent task id: ${d.id}`);
    if (d.kind === 'synthetic') requireThat(d.source === null, `synthetic source must be explicit: ${d.id}`);
    else {
      const s = d.source;
      requireThat(s && pathIsRelative(s.path) && s.revision === m.repository_revision && hash(s.sha256), `missing source provenance: ${d.id}`);
      requireThat(Number.isInteger(s.start_line) && s.start_line > 0 && Number.isInteger(s.end_line) && s.end_line >= s.start_line, `invalid source span: ${d.id}`);
      requireThat(sources[d.snapshot].split('\n').length - 1 === s.end_line - s.start_line + 1, `source span length mismatch: ${d.id}`);
      if (d.task_id) requireThat(sources[d.snapshot].includes(`id: ${d.task_id}\n`), `task identity mismatch: ${d.id}`);
    }
    bytes += Buffer.byteLength(sources[d.snapshot]);
  }
  requireThat(bytes <= m.limits.max_corpus_bytes, 'corpus exceeds byte limit');
  for (const s of m.sections) {
    const d = byDoc.get(s.document_id);
    requireThat(d, `missing section source: ${s.id}`);
    const first = d.source?.start_line ?? 1;
    const last = d.source?.end_line ?? sources[d.snapshot].split('\n').length - 1;
    requireThat(Number.isInteger(s.start_line) && Number.isInteger(s.end_line) && s.start_line >= first && s.end_line >= s.start_line && s.end_line <= last, `invalid section span: ${s.id}`);
    const text = sectionText(m, sources, s);
    requireThat(hash(s.sha256) && sha256(text) === s.sha256, `changed section hash: ${s.id}`);
    requireThat(Buffer.byteLength(text) <= m.limits.max_section_bytes, `section exceeds byte limit: ${s.id}`);
  }
  const assignments = new Map();
  for (const f of m.families) {
    requireThat(oneOf(f.split, ['development', 'held-out']), `invalid family split: ${f.id}`);
    unique(f.query_ids, `family members: ${f.id}`);
    requireThat(f.query_ids.length > 0, `empty family: ${f.id}`);
    for (const id of f.query_ids) {
      requireThat(!assignments.has(id), `split leakage: ${id}`);
      assignments.set(id, f);
    }
  }
  requireThat(sameSet([...assignments.keys()], r.queries.map((q) => q.id)), 'family assignment mismatch');
  requireThat(m.review && nonempty(m.review.reviewer) && nonempty(m.review.method) && nonempty(m.review.limitation) && /^\d{4}-\d{2}-\d{2}$/.test(m.review.date), 'missing independent review provenance');
  requireThat(m.review.independent_of?.includes('Jev'), 'review must be independent of Jev');
  unique(m.review.reviewed_query_ids, 'reviewed query ids');
  requireThat(sameSet(m.review.reviewed_query_ids, r.queries.map((q) => q.id)), 'unreviewed queries');
  const originFamilies = new Map();
  for (const q of r.queries) {
    const f = assignments.get(q.id);
    requireThat(f.id === q.family && f.split === q.split, `split leakage: ${q.id}`);
    requireThat(oneOf(q.kind, ['backlog-derived', 'synthetic']), `invalid query kind: ${q.id}`);
    if (q.kind === 'backlog-derived') {
      const section = bySection.get(q.query_source_section);
      requireThat(section && nonempty(q.origin_task_id) && byDoc.get(section.document_id).task_id === q.origin_task_id, `missing query source: ${q.id}`);
      requireThat(!originFamilies.has(q.origin_task_id) || originFamilies.get(q.origin_task_id) === q.family, `origin family leakage: ${q.id}`);
      originFamilies.set(q.origin_task_id, q.family);
    } else requireThat(q.origin_task_id === null && q.query_source_section === null, `synthetic provenance mismatch: ${q.id}`);
    requireThat(q.review_id === m.review.id, `missing label review: ${q.id}`);
    requireThat(Array.isArray(q.tags) && q.tags.length > 0 && q.tags.every(nonempty), `missing case tags: ${q.id}`);
    requireThat(Array.isArray(q.unresolved_questions) && q.unresolved_questions.every(nonempty), `invalid unresolved questions: ${q.id}`);
    requireThat(Array.isArray(q.disagreements), `missing disagreements: ${q.id}`);
    unique(q.labels.map((l) => l.section_id), `labels: ${q.id}`);
    for (const l of q.labels) {
      const section = bySection.get(l.section_id);
      requireThat(section, `missing label source: ${q.id}`);
      const doc = byDoc.get(section.document_id);
      requireThat(!q.origin_task_id || doc.task_id !== q.origin_task_id, `trivial self-match: ${q.id}`);
      requireThat(oneOf(l.relevance, ['required', 'supporting', 'irrelevant']) && oneOf(l.overlap, ['duplicate', 'adjacent', 'none', 'uncertain']) && oneOf(l.stance, ['supports', 'contradicts', 'neutral']), `invalid label: ${q.id}`);
      requireThat(typeof l.critical === 'boolean' && nonempty(l.rationale), `missing label rationale: ${q.id}`);
      requireThat(!l.critical || (l.stance === 'contradicts' && l.relevance === 'required'), `inconsistent critical label: ${q.id}`);
      requireThat(l.relevance !== 'irrelevant' || (l.overlap === 'none' && l.stance === 'neutral' && !l.critical), `inconsistent irrelevant label: ${q.id}`);
      requireThat(l.overlap !== 'duplicate' || (doc.task_id && l.relevance === 'required' && l.stance === 'supports'), `inconsistent duplicate label: ${q.id}`);
      requireThat(l.overlap !== 'uncertain' || q.disagreements.some((d) => d.section_id === l.section_id && d.resolution === 'unresolved'), `hidden disagreement: ${q.id}`);
    }
    for (const d of q.disagreements) {
      requireThat(q.labels.some((l) => l.section_id === d.section_id && l.overlap === 'uncertain') && d.resolution === 'unresolved' && d.interpretations?.length >= 2 && d.interpretations.every(nonempty) && nonempty(d.rationale), `inconsistent disagreement: ${q.id}`);
    }
    requireThat(!q.tags.includes('no-match') || !q.labels.some((l) => l.relevance !== 'irrelevant'), `inconsistent no-match: ${q.id}`);
    requireThat(!q.tags.includes('missing-facts') || q.unresolved_questions.length > 0, `missing unresolved fact: ${q.id}`);
    requireThat(q.labels.some((l) => l.relevance === 'required') || q.tags.includes('no-match'), `missing gold evidence: ${q.id}`);
    requireThat(labelDigest(q) === q.labels_sha256, `changed reviewed labels: ${q.id}`);
  }
  return { documents: m.documents.length, sections: m.sections.length, queries: r.queries.length, corpus_bytes: bytes };
}

export function validateStudy(bundle) {
  const result = validateBundle(bundle);
  const { manifest: m, retrieval: r } = bundle;
  requireThat(r.queries.filter((q) => q.split === 'development').length >= 20 && r.queries.filter((q) => q.split === 'held-out').length >= 40, 'study requires 20 development and 40 held-out queries');
  requireThat(r.queries.filter((q) => q.kind === 'backlog-derived').length >= 12, 'missing genuine backlog cases');
  for (const tag of ['same-topic-distinct', 'archived', 'contradiction', 'no-match', 'missing-facts', 'adversarial']) requireThat(r.queries.some((q) => q.tags.includes(tag)), `missing coverage: ${tag}`);
  requireThat(m.limits.candidate_limit === 20 && m.limits.shortlist_k === 5 && m.limits.max_section_bytes === 16000 && m.limits.max_corpus_bytes === 250000, 'changed candidate limits');
  requireThat(JSON.stringify(m.decision_rule) === JSON.stringify({ min_gold_recall: 0.95, max_critical_misses: 0, max_added_material_errors: 0, min_reading_reduction: 0.25, min_complete_cost_reduction: 0.25, economics_operator: 'or', on_missing_evidence: 'inconclusive; no build', on_no_workload_value: 'no build' }), 'changed decision rule');
  requireThat(m.budgets.retrieval.usd === 5 && m.budgets.retrieval.requests === 2000 && m.budgets.citation_probe.usd === 2 && m.budgets.citation_probe.requests === 300 && m.budgets.paid_inference_executed === false, 'changed budget contract');
  return result;
}

/** Only candidate data; never labels, rationales, tags, splits or unresolved answers. */
export function candidateSections({ manifest: m, sources }, originTaskId = null) {
  return m.sections.filter((s) => {
    const d = m.documents.find((d) => d.id === s.document_id);
    return !m.excluded_task_ids.includes(d.task_id) && (!originTaskId || d.task_id !== originTaskId);
  }).map((s) => ({ id: s.id, text: sectionText(m, sources, s) }));
}

export function loadBundle(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const raw = readFileSync(join(dir, 'retrieval.json'), 'utf8');
  requireThat(sha256(raw) === manifest.retrieval_sha256, 'changed retrieval hash');
  const sources = {};
  requireThat(!lstatSync(join(dir, 'corpus')).isSymbolicLink(), 'unsafe corpus directory');
  for (const d of manifest.documents) {
    requireThat(/^corpus\/[a-z0-9-]+\.txt$/.test(d.snapshot), 'unsafe snapshot path');
    requireThat(lstatSync(join(dir, d.snapshot)).isFile(), `missing regular source: ${d.id}`);
    sources[d.snapshot] = readFileSync(join(dir, d.snapshot), 'utf8');
  }
  return { manifest, retrieval: JSON.parse(raw), sources };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireThat(process.argv.length === 3, 'usage: node tests/helpers/jev-fixtures.mjs <fixture-directory>');
    console.log(JSON.stringify(validateStudy(loadBundle(process.argv[2]))));
  } catch (error) {
    console.error(`jev fixtures: ${error.message}`);
    process.exitCode = 1;
  }
}
