// Research-only exact-source questions and a condition-blind deterministic judge.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const sha = value => createHash('sha256').update(value).digest('hex');
export const seed = 'rfc-value-20261024-v1';
const requirements = /\b(?:MUST NOT|SHALL NOT|SHOULD NOT|NOT RECOMMENDED|MUST|REQUIRED|SHALL|SHOULD|RECOMMENDED|MAY|OPTIONAL)\b/g;
const normalized = text => text.replace(/\s+/g, ' ').trim();
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function questions(entries, sourceText, selectedSeed = seed, count = 40) {
  const eligible = [];
  for (const e of entries) {
    const citation = e.citations?.find(c => c.class === 'rfc');
    if (!citation || e.status === 'deprecated' || e.requirement === 'PROCEDURE') continue;
    const matches = [...e.directive.matchAll(requirements)];
    if (matches.length !== 1 || matches[0][0] !== e.requirement) continue;
    const text = sourceText(citation.file);
    const excerpt = text.split(/\r?\n/).slice(citation.lines[0] - 1, citation.lines[1]).join('\n');
    if (!normalized(excerpt).includes(normalized(e.directive))) continue;
    const clause = e.directive.replace(requirements, '[BLANK]');
    const context = (e.applies_when ?? '').replace(requirements, '[strength omitted]');
    eligible.push({ code: e.code, entry_path: e.path ?? null,
      entry_sha256: e.source_sha256 ?? null, citation,
      source_sha256: sha(text), source_excerpt: excerpt, expected: e.requirement,
      selection_hash: sha(JSON.stringify([selectedSeed, e.code])),
      question: `In RFC ${citation.rfc}, section ${citation.section} (${citation.section_title}), what exact uppercase requirement phrase fills [BLANK]?\nContext: ${context}\nClause: ${clause}\nReturn only the missing phrase in the answer field.` });
  }
  eligible.sort((a, b) => order(a.selection_hash, b.selection_hash) || order(a.code, b.code));
  assert.ok(count === null || eligible.length >= count, 'too few exact-source RFC entries');
  return (count === null ? eligible : eligible.slice(0, count))
    .map((q, i) => ({ id: `q${String(i + 1).padStart(2, '0')}`, ...q }));
}

// No condition, prompt, explanation or search trace enters the judge.
export function judge({ id, expected, answer }) {
  return { id, correct: typeof answer === 'string' && answer.trim() === expected };
}

export function pilotGate(rows) {
  assert.equal(rows.length, 10, 'pilot requires exactly ten scored questions');
  assert.equal(new Set(rows.map(r => r.id)).size, 10, 'pilot IDs must be unique');
  assert.ok(rows.every(r => typeof r.correct === 'boolean'), 'scores must be boolean');
  const correct = rows.filter(r => r.correct).length;
  return { correct, total: 10, accuracy: correct / 10, proceed: correct < 8 };
}
