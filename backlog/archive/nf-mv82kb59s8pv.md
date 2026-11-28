---
id: NF-MV82KB59S8PV
title: A local cross-encoder reranks the design map's fused candidates when it measurably improves the development set
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [NF-MV7QZURPHQJ9, RS-MV82K8YXM3PQ]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map search --hybrid --rerank` rescores the top fused candidates (a configurable k, default 50) with a local cross-encoder through the same offline command protocol as embeddings, and returns them in reranked order; a missing model or command warns once and returns the fused order. tests/design-map.test.mjs covers the reorder and the fallback with a stub command."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "Review item: docs/research/design-map-dev.md reports, on the development set only, cross-encoder/ms-marco-MiniLM-L-6-v2 and BAAI/bge-reranker-base against the fused order: hit at 1, 5 and 10, MRR and query latency at p50 and p95. The adoption rule is stated before the results: rerank becomes the default for briefs and the MCP server only if MRR rises by at least 0.05 and p95 latency stays under two seconds on CPU."
    check:
      command: grep -q 'rerank' docs/research/design-map-dev.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The corpus's own retrieval guidance (AIE-06A-RERANK_FOR_CONTEXT_FIT) says to rerank a cheap wide candidate set
with a stronger scorer before it goes into a context window. Fusion widens recall; a cross-encoder reads query and
entry together and usually sharpens the top few, which is what a brief's 1,200-character budget spends. Both
models are in the operator's local Hugging Face cache; run offline, CPU only.

Agent decision (2026-10-14, yolo): an adoption threshold set before measuring. Why: a reranker costs latency on every query, so it must pay for itself on evidence chosen in advance. Alternatives: always rerank (rejected: unmeasured latency on every brief); rerank only in the MCP server (rejected: decide on evidence first, then where).

Agent decision (2026-10-15, yolo): rerank the top 50 fused entries before output truncation, preserving tied order and the unscored tail, and measure complete warm resident queries for adoption. Why: this matches the long-lived MCP runtime and keeps the existing retrieval contract. Alternatives: measure only encoder inference (rejected: hides retrieval and transport costs); gate on fresh CLI model startup (rejected: does not measure the resident caller required by this task).

Agent decision (2026-10-15, yolo): copy cached cross-encoder parameter storage once at model load. Why: finite MiniLM weights at misaligned addresses produced NaNs or SIGBUS on CPU, and aligned copies preserve their values and produce finite repeatable scores. Alternatives: replace bad scores with zeros (rejected: fabricates a ranking); change model weights or precision (rejected: changes the scorer being measured).

Agent decision (2026-10-15, yolo): adopt MiniLM for MCP search and current-index brief search pointers, with its scorer resident in MCP. Why: development MRR rises 0.1307 and warm CPU p95 is 1.236 seconds, passing both predeclared thresholds. Alternatives: adopt BGE (rejected: p95 2.992 seconds fails the latency gate); leave fusion as the default (rejected: MiniLM demonstrably clears the quality and latency gates).

Brief generation remains metadata-only, following the existing pointer-based architecture.

Development results: fused hit@1/5/10 0.2233/0.3833/0.5000, MRR 0.3159; MiniLM 0.3467/0.5767/0.6300, MRR 0.4466; BGE 0.3367/0.5600/0.6467, MRR 0.4430. Raw observations and the predeclared rule are in docs/research/design-map-dev.md. No frozen-forty evaluation was run. Found work BF-MV88PI0MC4L8 was necessary to make the adopted e5 brief pointer work and is fixed in this rollout. Lesson: none (the storage invariant is covered by adapter tests and research documentation).

Agent decision (2026-10-15, yolo): select MCP reranker assets only from the trusted runtime manifest and reuse the embedding sandbox with a fixed scorer adapter. Why: default reranking must retain the confinement introduced by NF-MV84M45MC0VH, and its changed CPU environment needs deployment validation. Alternatives: execute the project's rerank command in MCP (rejected: reopens arbitrary child execution); drop MCP reranking after adoption (rejected: does not deliver the measured default rollout).

Agent decision (2026-10-15, yolo): preserve uncovered exact interpreter aliases and avoid redundant mounts inside approved directories in the Linux runtime. Why: the confinement dependency's Ubuntu CI exposed a hidden launcher mount and an unavailable intermediate symlink, which would prevent both resident models from starting. Alternatives: grant the entire interpreter directory (rejected: exposes unrelated executables and data); disable Linux confinement (rejected: breaks the retrieval trust boundary).
