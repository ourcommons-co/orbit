---
id: RS-MVIX280KQR8R
title: Measure domain filtering before fusion, weighted reciprocal rank fusion and a rerank-score cutoff on the dev set
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [EN-MVIX27KK7JXB]
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-fusion.md pre-registers, then reports, on the frozen map: (a) the domain filter applied to each leg before fusion versus after, on the dev queries that carry a domain, with hit@10 and the count of in-domain candidates reaching the reranker; (b) weighted RRF, score = sum of w_leg / (k + rank), over w_bm25 in {0.3, 0.4, 0.5, 0.6, 0.7} and k in {10, 30, 60}, hit@10 and MRR per cell, chosen on the dev set and confirmed once on the held-out set; (c) a cutoff on the reranker score, with precision@5 and mean returned count beside hit@10, choosing the threshold where precision@5 rises without hit@10 falling. The decision rules are written before the run. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "grep -q '^## Pre-registered' docs/research/design-map-fusion.md && grep -q '^## Results' docs/research/design-map-fusion.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 8, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 674, cycle_minutes: 27, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Fusion is plain reciprocal rank fusion with k=60, equal weights and no cutoff, and the domain filter is applied after fusion, so out-of-domain entries fill the fused list and the 50-deep rerank window (ops/design_map_embeddings.mjs:65-72, ops/design_map.mjs:203-227). The sources (docs/research/design-map-rag-lessons.md 3.1, 3.3, 3.4) weight the legs and sweep k, apply structured filters as part of retrieval, and bound results by a confidence threshold rather than a fixed count; two of them disagree on rank versus score fusion, which the sweep settles for this corpus. `search` returns up to 20 rows regardless of confidence, and the measurement study found padded context adds noise.

Tests that prove it: tests/design-map-dev.test.mjs recomputes every cell from committed rankings; precision@5 uses the dev set's existing relevance labels.

Agent decision (2026-10-22, yolo): three arms in one report, chosen on the dev set and confirmed on the held-out set once. Why: they touch the same fusion function and share the instrument; the held-out set is exhausted for tuning but still fine for one confirmation. Alternatives: change k and weights in production by feel (rejected: the sources say sweep on your own data); filter before fusion without measuring (rejected: it could lower recall when the agent's domain guess is wrong).

Agent decision (2026-10-24, yolo): measure existing after-fusion domain filtering before reranking, and report returned-row precision@5 plus fixed-denominator precision@5 for the single-target dev labels. Why: the source code and labels define the honest comparison. Alternatives: truncate globally before filtering (rejected: not current behavior); treat unlabelled entries as known irrelevant and claim general precision (rejected: only target relevance is labelled).
