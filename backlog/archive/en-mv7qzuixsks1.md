---
id: EN-MV7QZUIXSKS1
title: "Design map search is BM25 over directive, title, tags and domain, with one analysis pipeline for index and query"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs search <terms>` ranks entries by BM25 (k1 1.2, b 0.75, documented) over a field-weighted document per entry (title and directive counted twice, tags and domain once) built with one analysis pipeline applied to the index and the query alike: lower-case, punctuation stripped, a stop-word list, and the two-word phrases that occur in three or more entries kept as single terms; an inverted index is built from index.json at call time (or read from `index-terms.json` when `hash` wrote it and the map hash matches); the output stays code, domain, title and path, best first, with `--max <n>` (default 20) and `--json` adding the score. tests/design-map.test.mjs proves rarity ranks (a term in one entry outranks a term in many), that a query term absent from the analysis pipeline's output never matches, that the phrase table makes 'circuit breaker' one term, and that a stale `index-terms.json` is rebuilt."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the ranking, the analysis pipeline, the phrase table and the term index, and says why term-based search is the first layer (the corpus's own rule: AIE-07A-START_RAG_WITH_TERM_BASED, AIE-06A-TERM_VS_EMBEDDING_TRADEOFF, BAAA-06-BM25_FULL_TEXT_MEMORY) and what measurement moves it to a hybrid (RS-MV7QZUNAGBTT)."
    check:
      command: grep -q 'BM25' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The starter `search` in `ops/design_map.mjs` (NF-MV7HZXB5PHQ2, landed 2026-10-14) counts how many query terms appear
as substrings of an entry's title, tags, directive and domain. That ranks a term found in a thousand entries the
same as one found in three, and matches 'rest' inside 'restart'. The corpus the map was built from says what the
first retrieval layer should be, in its own units: begin with term-based search such as BM25 and move to embeddings
only when information-based failures persist (AIE-07A-START_RAG_WITH_TERM_BASED, AIE-06A-TERM_VS_EMBEDDING_TRADEOFF);
build an inverted index with one analysis pipeline shared by index and query, rank with BM25, return only the top
hits (BAAA-06-BM25_FULL_TEXT_MEMORY); treat common n-grams as single terms, lower-case, strip punctuation, drop stop
words (AIE-06A-TOKENIZATION_AFFECTS_TERM_RETRIEVAL); design the index around how it will be queried
(AIE-06A-RETRIEVER_QUALITY_DRIVES_RAG). The queries are an agent's: a design question in a brainstorm, a mint or a
review, phrased in the vocabulary the directives use.

No dependency: BM25 over at most a few tens of thousands of short documents needs no library and runs in
milliseconds in-process.

Agent decision (2026-10-14, yolo): BM25 in-process over index.json, no search library and no service. Why: the map is small, the index is a file, and the corpus's baseline is term-based retrieval. Alternatives: a search library (rejected: a dependency for a few hundred lines); embeddings first (rejected: the corpus's rule and Orbit's retrieval gate, docs/research/jev-results.md).
Agent decision (2026-10-14, yolo): a phrase table from the map itself (two-word phrases in three or more entries) rather than a hand list. Why: the vocabulary is the books', and it changes with every intake. Alternatives: a hand-written phrase list (rejected: maintenance); no phrases (rejected: 'circuit breaker' and 'write ahead' split into weak terms).

Agent decision (2026-10-14, yolo): emit every learned adjacent phrase, including overlaps, and emit individual words only outside phrases. Why: a circuit breaker query must remain reachable when use circuit is also learned. Alternatives: greedy non-overlapping pairs (rejected: a regression fixture shows that they hide valid phrase matches); retaining every constituent unigram too (rejected: phrases would no longer replace their weak constituent terms).
Agent decision (2026-10-14, yolo): rebuild stale generated indexes in memory on reads and persist them only through hash or split. Why: search retains its read-only contract while entry files remain authoritative. Alternatives: rewriting metadata during search (rejected: adds writes and locking to a read command); trusting stale generated indexes (rejected: can return removed knowledge).
