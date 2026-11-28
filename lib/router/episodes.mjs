// episodes.mjs: complete delivery episodes and delayed outcomes (docs/ROUTER.md, "Reservations and episodes"; the
// design baseline, R11). Every attempt stays in the denominators, delivered or not, and a missing outcome is counted
// as missing rather than dropped, so no rate is computed from successes alone. An outcome is provisional: a defect
// found later updates it, links the repair, and keeps attribution uncertainty instead of guessing.

export const OUTCOMES = Object.freeze(['delivered', 'failed', 'abstained', 'abandoned']);

/** Denominators over episodes `{ id, outcome }`: every outcome counted, unknown ones as `missing`. */
export function denominators(episodes) {
  const counts = Object.fromEntries([...OUTCOMES, 'missing'].map((k) => [k, 0]));
  for (const e of episodes) counts[OUTCOMES.includes(e.outcome) ? e.outcome : 'missing'] += 1;
  const total = episodes.length;
  return { total, ...counts, delivered_rate: total ? counts.delivered / total : null, coverage: total ? (total - counts.missing) / total : null };
}

/**
 * A defect observed after delivery: the episode's observation status becomes `defect-observed`, the repair is linked,
 * and attribution is kept as given (`child`, `parent` or `uncertain`). History is appended, never rewritten.
 */
export function observeDefect(episode, { defect, attributed_to = 'uncertain', repair = null, at }) {
  const entry = { at, defect, attributed_to, repair };
  return {
    ...episode,
    observation: 'defect-observed',
    defects: [...(episode.defects ?? []), entry],
    repairs: repair ? [...(episode.repairs ?? []), repair] : [...(episode.repairs ?? [])],
    attribution_uncertain: (episode.attribution_uncertain ?? false) || attributed_to === 'uncertain',
    history: [...(episode.history ?? []), { at, from: episode.observation ?? 'provisional', to: 'defect-observed' }],
  };
}
