---
id: EN-MV82KAM7R02C
title: Choose the design map's default embedding model by measured quality, embedding time and query latency
type: EN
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
    covers: docs-updated
    text: "Review item: docs/research/design-map-dev.md gains a model comparison on the development set only (never the frozen forty): sentence-transformers/all-MiniLM-L6-v2, BAAI/bge-small-en-v1.5, BAAI/bge-base-en-v1.5 and intfloat/e5-base-v2, each as BM25 plus that model fused by reciprocal rank fusion, with hit at 1, 5 and 10, MRR, the wall time to embed the full map, query latency at p50 and p95 on CPU, and index size. The chosen default and the rule that chose it are stated before the table."
    check:
      command: grep -q 'bge-small' docs/research/design-map-dev.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The embedding adapter supports a model's required query and passage prefixes (e5 needs `query: ` and `passage: `) through configuration, and tests in tests/design-map.test.mjs prove the prefixes reach the command for queries and entries respectively and that a mismatched saved prefix makes hybrid search warn and fall back to BM25."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

NF-MV7QZURPHQJ9 ships all-MiniLM-L6-v2 as the default because it is small and common, not because it was measured
on this map. Retrieval-tuned models of similar size usually do better on question-to-passage search. Choose on
evidence from the development set (RS-MV82K8YXM3PQ). The four models are already in the local Hugging Face cache
on the operator's machine, with Sentence Transformers in a virtual environment beside the map; the embedding
command runs offline. Write the chosen model into the map's embedding index and the docs; do not change the frozen
evaluation.

Agent decision (2026-10-14, yolo): four candidates of at most base size, CPU only. Why: the adapter runs locally on a laptop during agent sessions, so embedding the map and answering a query must stay cheap. Alternatives: large embedding models (rejected: minutes per query batch on CPU and gigabytes of weights); a hosted embedding API (rejected: a key, a network dependency and a per-query cost the operator did not approve).

Agent decision (2026-10-15, yolo): choose the lowest p95 complete CLI query latency among models within 0.01 absolute development MRR of the best, breaking exact latency ties by full-map embedding time then index bytes. Why: keep nearly equivalent known-item quality while minimizing interactive CPU cost; declare the rule before results. Alternatives: highest MRR alone (rejected: ignores laptop latency for small quality gains); smallest model alone (rejected: repeats the unmeasured default).

Agent decision (2026-10-15, yolo): score all 300 development questions with batched query encoding and the production BM25, cosine and RRF functions, then measure 36 cold-process CLI searches (first three questions per domain) and require identical top tens. Why: avoid 1,200 redundant model loads while measuring actual interactive startup cost on a fixed balanced sample. Alternatives: all 300 cold-process queries per model (rejected: redundant startup dominates the experiment); warm encoder latency alone (rejected: omits map loading and process startup experienced by current users).

Agent decision (2026-10-15, yolo): adopt intfloat/e5-base-v2 with query and passage prefixes. Why: it has the highest observed development MRR (0.3159) and the lowest measured p95 (7.46 seconds) among models within the predeclared 0.01 MRR margin; retain the shared-load timing limitation in the report. Alternatives: all-MiniLM-L6-v2 (rejected by the declared rule: observed p95 12.18 seconds, despite cheaper embedding and a smaller index); bge-base-en-v1.5 (rejected: essentially equal MRR with observed p95 28.39 seconds); bge-small-en-v1.5 (rejected: MRR 0.2945 falls outside the tolerance).
