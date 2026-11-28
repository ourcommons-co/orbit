// The one question the citation probe asks about a claim/section pair. It judges semantic support only: whether
// the source exists and whether the quote is literally in it are settled by code first (citations.mjs).
// jev-1.13 leans toward a Choice's first option, so the conservative answer comes first and `supported` last.
// Changing any wording changes CITATION_RUBRIC.sha256 and so every replay key: freeze before any held-out call.
import { sha256 } from './corpus.mjs';

export const CITATION_RUBRIC_VERSION = 'citation-support/1';

export const SUPPORT_OPTIONS = Object.freeze(['insufficient-evidence', 'contradicted', 'supported']);

export const CITATION_QUESTIONS = Object.freeze({
  support: {
    type: 'choice',
    instructions: 'The state holds a claim and one section of a source document. Read only the section. Does the section, on its own, establish that the claim is true, including every number, version, scope word and qualifier the claim states?',
    criteria: {
      'insufficient-evidence': 'The section does not establish the whole claim: it is silent on it, covers a different or narrower case, lacks a number, version or qualifier the claim states, or records a plan, instruction or opinion where the claim states a verified fact.',
      contradicted: 'The section states something incompatible with the claim: a different number or version for the same thing, the opposite decision, or a limit the claim denies.',
      supported: 'The section states the claim, or directly implies every part of it.',
    },
  },
});

/** The adapter's rubric shape (typesafe.mjs): the claim and section travel only as data inside `state`. */
export const CITATION_RUBRIC = Object.freeze({
  version: CITATION_RUBRIC_VERSION,
  questions: CITATION_QUESTIONS,
  sha256: sha256(JSON.stringify({ version: CITATION_RUBRIC_VERSION, questions: CITATION_QUESTIONS })),
  state: (claim, section) => ({ claim, section: { id: section.id, text: section.text } }),
});
