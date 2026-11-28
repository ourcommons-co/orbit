# Cursor: p14-research-audit

Run 2026-10-27-1-test-guards-1-1 (program 2026-10-27-1, stage test-guards, lane 1). Last unit done: 1.

## Unit 1: RS-MVNGQRVXFXTJ, closed in its pull request (closure conditional on its final ci-ok)

- docs/research/design-map-test-validity.md: all 30 listed issues given verdicts (29 confirmed, 11 of them with
  corrections, issue 20's inference refuted in part and issue 13 partly cannot-verify; issue 25 refuted, superseded
  by RS-MVNG4HEFDNUH), further issues in seven areas, the decisions resting on the tests, and a registered
  three-stage re-test (headroom, paired questions, real-world arm in an adopting product repository).
- design-map-test-validity/power.mjs recomputes every power figure and paired test offline.
- Follow-ons minted (AC5): RS-MVROX0IJ1PPB (re-test stages 0 to 2), RS-MVROX0P4GQBJ (fresh retrieval set from
  logged agent queries), DO-MVROX0LWXJYT (docs wording). Changed in place: RS-MVNHYCNU96A6 (now stage 3, depends on
  RS-MVROX0IJ1PPB, new rule; its 20261025 seed is not what `study assign` uses), RS-MV7VMKP250RA (note: can close
  as inconclusive).

## For unit 2 (T-MVQBNLWO24T9, the Jev reranker arm)

The audit found the 300 dev questions are in-sample for retrieval: written by one model from their target entries,
single-target, and about fifty configurations were chosen on them. A Jev result on that set is a development
figure; say so, and treat the forty held-out questions as already exposed three times (design-map-test-validity.md,
"Selection and authoring bias"). Dropped: none.

- Found: docs/research/project-knowledge-value.md says lexical retrieval missed the source "three times in four" (Results and Decision); its own record is 26 of 40, 65 percent.
- Found: docs/research/design-map-pilot.md says each rejected pair's one-sentence reason is in design-map-pilot/eval-manifest.json; the committed manifest has no reason or causal field.
- Found: docs/research/design-map-build-batch4.md's ten-query retrieval spot check has no committed query or result file, so it cannot be re-run or checked.
