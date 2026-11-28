# Design map retrieval evaluation implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline.

**Goal:** Measure lexical retrieval on forty repository-derived questions with labels frozen before search.

**Architecture:** Keep queries, labels and results beside the report. A measurement script with no new dependencies imports the shipped ranking implementation, verifies the frozen map and split, and emits deterministic per-query and aggregate metrics. The report distinguishes a judged held-out corpus from full-map deployment quality.

**Tech Stack:** Node built-ins and the existing design-map reader/ranker.

**Spec:** backlog/archive/rs-mv7qzunagbtt.md.

## Global constraints

- Work only in the dispatched dev worktree; do not change the installed map.
- At least forty questions, derived from recorded brainstorm, mint, plan and review work before entry inspection.
- Label from entries alone, before search. Commit the preregistration before measurement.
- Gate: recall at 10 below 0.8 or at least one fifth of misses unreachable paraphrases.
- Keep private paths and source book text out of Orbit.

## Review focus

- Unjudged full-map hits must not be called irrelevant: evaluate the held-out candidate corpus explicitly.
- Changed entry bytes or changed split must invalidate a replay.
- Empty results, fewer than k hits and zero relevant labels need explicit metric conventions.
- A miss is a query/entry pair; zero misses must not produce a spurious paraphrase gate.
- No post-result label repair in the primary measurement.

## Steps

- [x] Curate forty queries and source references without inspecting retrieval results.
- [x] Locate the frozen external map, inspect the held-out entries, label relevance, and commit preregistration.
- [x] Test metric arithmetic, hash/split refusal and deterministic replay with small fixtures; implement the evaluator.
- [x] Run evaluation, classify every missed relevant entry and report per-query and aggregate numbers.
- [x] Have an independent reviewer inspect label substance and measurement code; resolve material findings.
- [ ] Run all AC checks, mark and close the task, push a PR and land after green CI under yolo.

## Evidence ledger

- Preregistration: `77c0fa3`, before evaluation search; independent entry-only review accepted omitted relevant entries before the freeze.
- Measurement: 35/40 answerable, R@10 0.2152380952380952, MRR 0.14915558388800318; 77 misses, 32 unreachable paraphrases.
- Focused verification: six tests pass; offline replay matches saved results byte for byte.
- Final independent review: no material findings; verified immutable labels, arithmetic, corpus scope, miss classifications and reproducibility.
- Ruling: interpret held-out evaluation as a held-out candidate corpus, with coverage separate from retrieval. Cost if wrong: the gate does not estimate full-map production retrieval; explicitly disclosed.
- Validation correction: backlog lint rejects prose after the final rejected alternative on a decision line. Moved the scope qualification to its own paragraph; no decision or measurement changed.
- Environment finding: inherited NO_COLOR=1 suppresses ANSI assertions (existing BF-MV4W0O4DCB86 / BF-MV7SME3O93PA); four targeted token cases fail with it and pass unchanged without it. Stopped that suite and reran all tests with NO_COLOR unset.
- Full verification: `env -u NO_COLOR npm test` passed 1843/1843, zero failures/skips (1102.4 seconds); AC1/AC2 grep checks and offline replay also passed.
- CI correction (round 1): archiving the completed task broke the existing DESIGN-MAP guide link. Reproduced the link failure, updated the archive/report links, and pinned the guide’s measured recall to results.json. Labels, rankings and evaluator are unchanged.
