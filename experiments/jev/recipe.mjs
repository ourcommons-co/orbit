// Ranking and failure policy versions, independent of the unchanged questions and replay keys.
import { sha256 } from './corpus.mjs';

export const FROZEN_RECIPE = 'prior-work-rerank/1';
export const HARDENED_RECIPE = 'prior-work-rerank/2';
const recipes = Object.freeze({
  [FROZEN_RECIPE]: Object.freeze({ version: FROZEN_RECIPE, tie_break: 'section-id', no_information: null, consecutive_failure_limit: null }),
  [HARDENED_RECIPE]: Object.freeze({ version: HARDENED_RECIPE, tie_break: 'lexical-rank', no_information: 'identical-relevance', consecutive_failure_limit: 4 }),
});

export function recipePolicy(version) {
  if (!Object.hasOwn(recipes, version)) throw new Error(`unknown retrieval recipe: ${version}`);
  return recipes[version];
}

export const recipeHash = (version) => sha256(JSON.stringify(recipePolicy(version)));
