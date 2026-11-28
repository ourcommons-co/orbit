---
id: EN-MVIX27KK7JXB
title: Dev evaluator reports each retrieval leg, the best-of-legs ceiling and a fused recall@k ladder beside the fused figure
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A dev-set run (docs/research/design-map-dev/evaluate.mjs, or `orbit design-map eval` once it exists) prints, for the same queries, hit@10 and MRR for BM25 alone, dense alone, fused, fused + rerank, and the oracle ceiling (a query counts as hit when either leg alone hits), plus fused recall@50, @100 and @200 before reranking. A test over the committed rankings recomputes every figure and fails if any is missing."
    check:
      command: node --test tests/design-map-dev.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/research/design-map-dev.md reports the per-leg, ceiling and recall-ladder figures for the current e5 + MiniLM configuration on the frozen map, and says which leg each later experiment is expected to move."
    check:
      command: "grep -q 'recall@200' docs/research/design-map-dev.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

The research notes report one fused-and-reranked figure (dev hit@10 0.63; held-out R@10 0.37). Bourne's own ragas lab shows a hybrid run scoring below similarity-only (docs/research/design-map-rag-lessons.md 3.2), and a reranker cannot recover an entry the fused top-50 does not hold (6.3). Without per-leg figures and the recall ladder, no later change (embedded text, lexical coverage, fusion weights, reranker) can be judged against the leg it should have moved, and the rerank window of 50 is a guess. This is the instrument the four RS experiments minted with it use.

Tests that prove it: tests/design-map-dev.test.mjs recomputes the figures from the committed per-leg rankings and the oracle rule.

Agent decision (2026-10-22, yolo): extend the existing evaluator and test rather than wait for NF-MVIX27FWBWQC. Why: it is a reporting change over rankings the evaluator already produces, and the experiments need it first. Alternatives: fold it into the eval command (rejected: that task is larger and later); report only recall@k (rejected: the per-leg split is what tells embedding work from lexical work).

Agent decision (2026-10-23, yolo): add an explicit `--legs` mode using production retrieval functions, report oracle MRR from each query's better standalone rank, and retain exact target ranks plus fused top-200 evidence. Why: this preserves existing evaluator modes and full-rank MRR while making the recall ladder independently auditable without committing full-corpus rankings for every stage. Alternatives: change `--hybrid` output in place (rejected: breaks existing consumers); truncate all rankings at 200 (rejected: loses deep reciprocal-rank contributions).
