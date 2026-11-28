---
id: RS-MVIX27PJWTAO
title: Measure field-level and richer embedding text for design-map entries on the dev set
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
    text: "Review item: docs/research/design-map-embedding-text.md pre-registers, then reports, a dev-set comparison on the frozen map of (a) today's embedded text (title, directive, applies_when, tags), (b) the same plus rationale and check, (c) one vector per field (problem, applies_when, does_not_apply_when, anti_pattern, rationale, check, title+directive) scored as the max over an entry's vectors, with hit@10 and MRR for the dense leg alone and fused, the count of previously missed dev queries each variant recovers, index size and p95 query latency; the decision rule (adopt a variant when fused hit@10 rises by at least 0.03 with p95 under 0.2 s) is written before the run. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "grep -q '^## Pre-registered' docs/research/design-map-embedding-text.md && grep -q '^## Results' docs/research/design-map-embedding-text.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 7, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 673, cycle_minutes: 40, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Each entry is embedded once, from title + directive + applies_when + tags (ops/design_map_embeddings.mjs:8); the dev-set misses include "relevant text in fields outside the index" (docs/research/design-map-retrieval.md). The sources reviewed in docs/research/design-map-rag-lessons.md (1.1, 1.2) say single-vector pooling is the intrinsic loss and that several representations per item, matched with max scoring, is the standard remedy; the exact cosine scan stays cheap at 13k entries times a handful of vectors. Run the comparison on the frozen map with the research evaluator so the figures sit beside the published 0.63, using EN-MVIX27KK7JXB's per-leg report when it exists.

Tests that prove it: the report's figures are recomputed by tests/design-map-dev.test.mjs from committed rankings for each variant, as the existing model comparison does.

Agent decision (2026-10-22, yolo): measure three variants on the frozen map before touching the served map. Why: the frozen evaluator is the only instrument that exists today, and the change is a re-embed, which is cheap to repeat. Alternatives: switch the embedded text in production and watch (rejected: no measurement); trial a late-interaction model first (rejected: new index format, medium cost, and the field-level variant tests the same hypothesis cheaply).

Agent decision (2026-10-24, yolo): measure warm resident end-to-end query latency and serialize each arm in the same scratch-only F32/manifest format. Why: this isolates passage representation with a consistent 200 ms query boundary and comparable byte counts. Alternatives: cold CLI timing (rejected: startup dominates the representation cost); dense-scan-only adoption timing (rejected: excludes encoding and fusion).
