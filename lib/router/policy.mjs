import { POLICY_VERSION, PREFERENCES, profileById, profileFor } from './profiles.mjs';

/** Final selection is deterministic and sees only eligible profiles. Advice can classify, never grant authority. */
export function practicalPredictor(work, advice = null) {
  const metadata = { version: POLICY_VERSION, classification: work?.classification ?? 'unknown',
    source: work?.reason ?? 'missing-characterization', advice: advice ?? null, fallback: false };
  if (metadata.classification === 'unknown' && work?.complete && advice?.classification
    && work.eligible_classes.includes(advice.classification)) {
    metadata.classification = advice.classification; metadata.source = 'jev';
  }
  const predict = eligible => {
    const category = metadata.classification === 'unknown' ? 'complex' : metadata.classification;
    const ids = PREFERENCES[category] ?? PREFERENCES.complex;
    const candidates = ids.map(profileById).map(p => eligible.find(e => profileFor(e)?.id === p.id)).filter(Boolean);
    const match = (work?.prefer_subscription && candidates.find(e => !profileFor(e).paid)) || candidates[0];
    metadata.subscription_preferred = Boolean(work?.prefer_subscription);
    metadata.fallback = metadata.classification === 'unknown' || (match && profileFor(match)?.id !== ids[0]) || !match;
    metadata.selected_profile = match ? profileFor(match).id : null;
    return match ?? null;
  };
  predict.isPractical = true;
  predict.metadata = metadata;
  return predict;
}
