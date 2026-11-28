---
id: NF-MV7QZURPHQJ9
title: "A hybrid retrieval layer for the design map, gated on the retrieval evaluation: local embeddings in a file beside the index, cosine search in-process, fused with BM25 by reciprocal rank fusion"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [EN-MV7QZUIXSKS1, RS-MV7QZUNAGBTT]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs embed [--model <name>] [--command <cmd>]` writes `index-embeddings.json` beside index.json: one vector per entry over the entry's title, directive, applies_when and tags, the model name, the dimension and the map hash, produced by an injectable embedding command (a local open-weight embedding model run through a command that reads JSON lines on stdin and writes JSON lines on stdout; the default command and model are named in docs and configurable in `.orbit/config.json` under `designMap.embed`); no network and no key by default. `search --hybrid <terms>` runs BM25 and cosine search over the embeddings file (the query embedded by the same command) and fuses the two rankings by reciprocal rank fusion (k 60), falling back to BM25 alone with a one-line warning when the embeddings file is missing or its hash is stale. tests/design-map.test.mjs uses a stub embedding command (deterministic vectors) and proves the file's shape, the stale-hash fallback, and that a paraphrase the term index misses is found by the fused ranking."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents `embed`, `--hybrid`, the fusion, the configuration, the default local model and the rule that put this layer behind the retrieval evaluation (RS-MV7QZUNAGBTT) with the corpus's own order (AIE-06A-HYBRID_SEARCH_AND_RRF, AIE-06A-TERM_VS_EMBEDDING_TRADEOFF)."
    check:
      command: grep -q 'reciprocal rank fusion' docs/DESIGN-MAP.md && grep -q 'designMap.embed' docs/CONFIG.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Gated: this task is dispatched only when RS-MV7QZUNAGBTT's pre-registered rule says so (recall at 10 under 0.8 on
the held-out queries, or a fifth of the misses being paraphrases the term index cannot reach). Until then it stays
TODO behind its dependency.

The corpus's order: term-based first; embeddings when semantic matching is needed and paid for; then run both
retrievers and fuse rankings with reciprocal rank fusion, or use the cheap one for candidates and rerank
(AIE-06A-HYBRID_SEARCH_AND_RRF); embed the query with the model used at indexing
(AIE-06A-EMBEDDING_RETRIEVAL_MECHANICS); exact nearest neighbours are fine for a small set. The map is a few tens of
thousands of short entries, so a vector per entry in a file and a cosine scan in-process is enough, and a small
open-weight embedding model runs on a laptop in minutes with no key and no service. This is the one place a local
model wins outright in this build (the extraction and merge turns are too heavy for the operator's machine).

Agent decision (2026-10-14, yolo): embeddings in a file beside the index, computed by a local open-weight embedding model through an injectable command; no vector database. Why: the set is small, exact search is fine, and a file keeps the map portable and the tooling general. Alternatives: a hosted vector database (rejected: a service and a key, and Orbit's retrieval gate); a hosted embedding API (rejected: a key for something a laptop does).
Agent decision (2026-10-14, yolo): fusion by reciprocal rank fusion rather than a learned weight. Why: the corpus's recommendation and no training data. Alternatives: cosine only (rejected: loses exact-term precision); a weighted score sum (rejected: scores on different scales).

Agent decision (2026-10-14, yolo): use the bundled offline Sentence Transformers CPU adapter with sentence-transformers/all-MiniLM-L6-v2 as the default, with explicit package/model setup. Why: a small open-weight encoder fits laptop retrieval and local-only loading prevents implicit downloads. Alternatives: automatic model downloads during embed (rejected: violates the no-network default); requiring every project to implement an adapter (rejected: leaves the default command unusable without custom code).
Agent decision (2026-10-14, yolo): save a provider-command fingerprint and use the saved model for hybrid queries, rejecting a changed command. Why: queries and entries must share an embedding space without executing generated metadata. Alternatives: execute a command saved in the embeddings file (rejected: makes portable data executable); use the current configured model regardless of index provenance (rejected: can silently compare incompatible vectors).
