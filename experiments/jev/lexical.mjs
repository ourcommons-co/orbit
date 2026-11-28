// Arm B's frozen lexical recipe (docs/research/jev-evaluation.md, Baseline). Do not tune it: a different
// recipe is a new, separately versioned comparison.
export const RECIPE = 'lexical-distinct-terms/1';
const STOPWORDS = new Set('a an and are as at be by for from how in is it of on or that the this to was what which with'.split(' '));

export const terms = (text) => [...new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? [])];
export const queryTerms = (query) => terms(query).filter((t) => !STOPWORDS.has(t));

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Rank sections by the number of distinct query terms each contains; ties by ascending section ID in code-point
 * order; zero-score sections dropped; at most `limit`. Returns [{ section, score, matched_terms }].
 */
export function lexicalCandidates(query, sections, limit = 20) {
  const wanted = queryTerms(query);
  return sections
    .map((section) => {
      const have = new Set(terms(section.text));
      const matched = wanted.filter((t) => have.has(t));
      return { section, score: matched.length, matched_terms: matched };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || byCodePoint(a.section.id, b.section.id))
    .slice(0, limit);
}
