# Design-map retrieval leg report implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline. Steps use checkbox syntax for tracking.

**Goal:** Report the four retrieval stages, best-of-legs oracle and fused recall ladder for the same frozen development queries.

**Architecture:** Extend the existing evaluator with an explicit `--legs` mode. Use production retrieval and resident provider functions; preserve the existing BM25 and hybrid modes. Save exact target ranks, top tens and the fused top 200, then derive all aggregate figures from those records.

**Tech Stack:** Node.js ES modules and the existing offline e5/MiniLM providers.

**Spec:** `backlog/archive/en-mvix27kk7jxb.md` (closure conditional on final-head CI).

## Global constraints

- Work only in the dispatched worktree; never modify the external map or held-out evaluation.
- Tests use scratch directories and temporary HOME with inherited ORBIT variables removed.
- Run affected tests and local criteria; suite-green comes only from the final PR head's CI.
- Preserve MRR contributions below rank ten. Oracle takes the better nonmissing BM25/dense rank per query.

## Review focus

Missing legs must fail; null ranks must stay in the denominator; recall boundaries must include exactly k;
reranking must preserve the fused suffix; provider/index failures must never produce a labelled fallback report.
Each is covered by the task's tests.

### Task 1: Implement and measure the leg report

**Files:** Modify `docs/research/design-map-dev/evaluate.mjs`, `tests/design-map-dev.test.mjs`,
`docs/research/design-map-dev.md`, and the backlog task. Create `docs/research/design-map-dev/results-legs.json`.

**Interfaces:** `summarizeLegs(rows)` consumes rows with `legs.{bm25,dense,fused,reranked}.rank`, returning
`legs` aggregate metrics (including `oracle`) and `fused_recall` at 50, 100, 200. `runLegs(dir, options)`
validates the map/query/index identities, records rankings from the production functions and returns JSON.

- [x] Add failing hand-built metric tests for complementary hits, missing targets, deep MRR and recall boundaries.
- [x] Add a scratch CLI test with local streaming providers; assert all figures, index refusal and provider failure.
- [x] Implement the pure summary and explicit `--legs --embed-command COMMAND --rerank-command COMMAND` mode.
- [x] Run the frozen e5/MiniLM measurement; commit bounded ranking evidence and test every derived figure independently.
- [x] Document results, oracle semantics, reproduction, and which stage each of the four RS experiments should move.
- [x] Run local acceptance/affected checks, request code review, mark local criteria and propose task closure.
- [ ] Commit explicit paths, push/open/queue PR under YOLO, record final-head CI evidence and all CI attempts.
