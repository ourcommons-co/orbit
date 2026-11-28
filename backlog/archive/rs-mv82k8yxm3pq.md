---
id: RS-MV82K8YXM3PQ
title: A development query set and known-item evaluator for the design map over the full entry set
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-dev.md and docs/research/design-map-dev/ record a development query set of at least 300 questions, one per target entry, drawn by a named seed from a domain-stratified sample of the map's entries that excludes every held-out code in the build's map.json. Each question is written from its target entry alone, as a practitioner would ask about the concern, without copying the entry's title or directive; the report gives the method, the writer, and the share of questions whose analyzed terms overlap the target's title or directive."
    check:
      command: grep -q '^## Query set' docs/research/design-map-dev.md && grep -q '^## Results' docs/research/design-map-dev.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "An offline evaluator (docs/research/design-map-dev/evaluate.mjs) takes the map folder as an explicit input and reports known-item hit at 1, 5 and 10 and MRR over the full entry set (every entry is a candidate, the production condition), for BM25 now and for `search --hybrid` once NF-MV7QZURPHQJ9 has landed and the map is embedded; it refuses a map whose hash differs from the one recorded with the queries. tests/design-map-dev.test.mjs checks the metric arithmetic, the held-out exclusion and the hash refusal on fixtures, and fails without the evaluator."
    check:
      command: node --test tests/design-map-dev.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The frozen retrieval evaluation (docs/research/design-map-retrieval.md, RS-MV7QZUNAGBTT) says to compare a proposed
hybrid on its forty questions once and not to tune on them. Tuning the hybrid layer, the embedding model and a
reranker needs a separate, larger development set. This is it.

Known-item questions are the cheap standard: each question has one target, the entry it was written from, and the
metric is where that entry ranks among all 10,991. They overstate absolute quality (a question written from an
entry tends to share its framing), so the report uses them to compare retrievers, not to claim a recall figure.
Paraphrase is the measured weakness (32 of 77 frozen misses), so the writing rule bans the entry's title and
directive wording, and the report measures how well that held.

The map is outside the repository: its folder is `designMap.dir` in .orbit/config.json, with `map.json` holding
the hash and the held-out codes. CI has no map, so tests use fixtures; the committed results come from the real
map. Write the questions yourself in this session, in batches by domain, from each entry's file alone; record that
the writer was the session's model, which is not the model that distilled the map.

Agent decision (2026-10-14, yolo): known-item questions written from non-held-out entries rather than more hand-labelled multi-relevance questions. Why: three hundred known-item questions are writable overnight and rank retrievers reliably; the frozen set already covers multi-relevance. Alternatives: extend the frozen forty (rejected: the report forbids tuning on it); generate questions from book passages rather than entries (rejected: the target entry would be ambiguous).

Agent decision (2026-10-14, yolo): sample 25 non-held-out targets per domain using seed `orbit-design-map-dev-v1-2026-10-14` and SHA-256 ordering, and write all 300 questions before retrieval. Why: equal strata cover small domains and a deterministic sample can be independently reconstructed. Alternatives: proportional allocation (rejected: weak coverage of small domains); sample only familiar concerns (rejected: author selection bias).

Agent decision (2026-10-14, yolo): reuse production BM25 with every entry eligible, retaining unretrieved targets as null rank and zero reciprocal rank. Why: this matches production search rather than assigning arbitrary ranks to zero-score entries. Alternatives: rank only sampled entries (rejected: easier than production); append zero-score entries by code (rejected: fictitious ranking unsupported by search).

Verification (2026-10-15): AC1 heading check passed. AC2 `node --test tests/design-map-dev.test.mjs` passed 9/9. Real-map validation checked 300 unique seeded targets; an independent reviewer reproduced the BM25 JSON exactly and inspected 24 question/target pairs across all domains. Its successful-hybrid-fallback warning finding was fixed with a RED→GREEN fixture regression.

AC3 verification: the one requested full `npm test` run completed in 1207.6 seconds with 1859/1878 passing and 19 known inherited-`NO_COLOR=1` ANSI assertion failures, confined to `tests/ops-tokens.test.mjs` (4), `tests/ops-tooling.test.mjs` (4), and `tests/ops-ui.test.mjs` (11). All 179 tests in those files passed with `env -u NO_COLOR node --test tests/ops-tokens.test.mjs tests/ops-ui.test.mjs tests/ops-tooling.test.mjs` (234.2 seconds); no assertion or production styling was changed. Scan, operator docs, review inventory and all other full-suite cases passed. These existing environment defects are tracked by BF-MV7SME3O93PA and BF-MV4W0O4DCB86; no duplicate task was minted. The pull request must pass the complete Linux/macOS CI matrix before merge.

Hybrid status: NF-MV7QZURPHQJ9 was not on origin/main when the evaluator and BM25 measurement were ready (`161fc74`). EN-MV82KAM7R02C retains the measured hybrid row. No embedding job or frozen evaluation run was performed.

Lesson: none.
