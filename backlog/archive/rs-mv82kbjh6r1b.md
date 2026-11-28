---
id: RS-MV82KBJH6R1B
title: One frozen held-out comparison of the chosen design-map retrieval configuration against the BM25 baseline
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: [EN-MV82KAM7R02C, NF-MV82KB59S8PV]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-retrieval.md gains a section, after its existing results and without changing them, that runs the frozen forty questions once on the same held-out candidate universe for the configuration the development set chose (hybrid with the chosen model, with rerank if it was adopted), reporting the same metrics as the BM25 baseline, plus embedding and query cost. It states that the configuration was fixed before this run and that no labels or settings changed after it."
    check:
      command: grep -q 'hybrid' docs/research/design-map-retrieval.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/design-map-retrieval.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The frozen evaluation found BM25 recall at ten of 0.22 on held-out questions and fired its pre-registered rule for
a hybrid layer. This is the one comparison that rule asked for, made after tuning on the development set is
finished, so the frozen set stays an honest test. Extend the existing offline evaluator rather than writing a
second one, and keep its refusals (hash, split, query and ranker bytes) meaningful for the new ranker.

Agent decision (2026-10-14, yolo): a single run of a configuration fixed in advance. Why: each extra run on the frozen set leaks it into tuning. Alternatives: compare every candidate model on the frozen set (rejected: that is tuning on the test); skip the frozen run and report the development set alone (rejected: known-item questions overstate quality, and the frozen set is the only multi-relevance measure).

Agent decision (2026-10-15, yolo): reuse the archived BM25 comparator and measure e5 hybrid plus the adopted MiniLM top-fifty reranker in one pass, with the hybrid-only output retained as a predeclared ablation. Why: this follows the development selection and preserves the original frozen baseline without exposing questions to further model selection. Alternatives: rerun BM25 with the current implementation (rejected: its bytes differ from the original freeze); run separate hybrid and reranked sweeps (rejected: repeats frozen query inference unnecessarily).

Agent decision (2026-10-15, yolo): pin model assets and evaluator dependencies before inference, use a held-out scratch index and single-thread resident providers, and forbid automatic provider restart. Why: this preserves candidate identity, makes byte refusals meaningful, and gives one auditable measurement without touching the source map. Alternatives: use the live full-map index (rejected: changes the judged candidate universe); allow automatic retries after partial inference (rejected: obscures the one-run accounting).
