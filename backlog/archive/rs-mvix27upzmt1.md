---
id: RS-MVIX27UPZMT1
title: "Measure lexical coverage: BM25 over every entry field, lexical-only code and book fields, and phrase folding kept or dropped"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: [EN-MVIX27KK7JXB]
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-lexical.md pre-registers, then reports, a dev-set comparison on the frozen map of BM25 variants: today's four fields; all long fields added at weight 1 with b swept over 0.5, 0.75 and 1.0; code, kind, citation book and chapter as lexical-only fields with an exact-code match ranked first (checked by a 30-item code/book/chapter known-item list written by hand and committed); and phrase folding kept, replaced by shingling (unigrams plus bigram), or dropped; each with BM25-only and fused hit@10 and MRR, and the decision rule (adopt the variant with the highest fused hit@10 that does not lower BM25-only hit@10) written before the run. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "grep -q '^## Pre-registered' docs/research/design-map-lexical.md && grep -q '^## Results' docs/research/design-map-lexical.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-design-map-0-1, unit: 6, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 672, cycle_minutes: 31, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

BM25 indexes title, directive, tags and domain only, with no stemming, and folds a two-word phrase into one term once three entries share it, which removes the single words from the index (ops/design_map.mjs:27-81). An agent that remembers a code or a book cannot search by it. The sources (docs/research/design-map-rag-lessons.md 2.1, 2.2, 2.3) say BM25's strength is exact-term matching with no compression, that identifiers belong to the lexical leg, and that folding away unigrams is not standard BM25; none of them mentions stemming, so a Porter stem is a separate, clearly labelled arm rather than an assumed win. Use EN-MVIX27KK7JXB's per-leg report when it exists.

Tests that prove it: tests/design-map-dev.test.mjs recomputes the report's figures from committed rankings; the 30-item code known-item list is a fixture the test reads.

Agent decision (2026-10-22, yolo): one report with all lexical arms, each reported alone. Why: they share one instrument and one re-index, and reporting each alone is what the sources ask for. Alternatives: change the field weights in production first (rejected: no measurement); drop phrase folding without measuring (rejected: it was added for a reason the research notes record).

Agent decision (2026-10-24, yolo): evaluate seven isolated arms with b=0.75 except the declared long-field sweep, and diagnose code/book/chapter queries separately from the 300 dev questions. Why: isolate the requested changes and keep the adoption denominator fixed. Alternatives: combine all changes (rejected: confounds attribution); mix identifier probes into the dev score (rejected: changes the fixed benchmark).
