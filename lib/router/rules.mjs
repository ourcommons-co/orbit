// rules.mjs: the Router's rules predictor (docs/ROUTER.md; design baseline R23/T49, amended 2026-11-05).
// Pure: (matrix, role, declared) -> the function `route()` in controller.mjs calls as `ctx.predictor`.
import { DECLARED } from './eligibility.mjs';

const DECLARED_FIELDS = Object.keys(DECLARED);

function matches(row, role, declared) {
  if (row.role !== role) return false;
  for (const field of DECLARED_FIELDS) {
    if (row[field] !== declared[field]) return false;
  }
  return true;
}

export function rulesPredictor(matrix, role, declared) {
  const rows = Array.isArray(matrix?.rows) ? matrix.rows : [];

  const predict = function (eligible) {
    const entries = Array.isArray(eligible) ? eligible : [];
    for (const row of rows) {
      if (!matches(row, role, declared)) continue;
      const prefs = Array.isArray(row.prefer) ? row.prefer : [];
      for (const pref of prefs) {
        const match = entries.find(e => e.harness === pref.harness && e.model === pref.model && (e.effort ?? null) === (pref.effort ?? null));
        if (match) return { harness: match.harness, model: match.model, effort: match.effort ?? null };
      }
    }
    return null;
  };
  predict.isRules = true;
  return predict;
}
