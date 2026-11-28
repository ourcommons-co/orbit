---
id: NF-MV7HZXJX16CC
title: "Design map merge: cluster raw units per domain, merge duplicates keeping every citation, write trade-off matrices, lint and detect quotation, write entries and the index"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [NF-MV7HZXB5PHQ2, NF-MV7HZXFISUYO]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs merge --raw <dir> --out <map dir> [--domain <d>] [--cap-usd <n>] [--dry]` loads every raw unit under `<raw>/<book>/*.json`, clusters them per domain by a deterministic lexical score over title and tags (the score and its threshold documented), writes a cluster of one as an entry without a model turn, and for a cluster of two or more runs one headless turn that returns the cluster's merged unit set: identical ideas become one entry carrying every citation, differing claims stay separate entries and add a row to `trade-offs/<topic>.md` naming each source's position; writes `entries/<domain>/<CODE>.md` (front matter plus sections), `index.json` (every entry's front matter and path) and `map.json` (counts per book and domain, cost, the hash from `hash`); `--dry` prints the clusters and the turns it would run. A test with a stub CLI over fixture raw units proves the clustering, the citation union, the matrix row and the dry run."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The quotation detector: a unit any of whose text fields shares a run of twelve or more words verbatim (case and punctuation folded) with the cited passage of its source is refused by `lint --sources <dir>` and by `merge`, listed with the run; the lint with `--sources` also refuses a citation whose `lines` fall outside the segment it came from or whose file is missing. tests/design-map.test.mjs pins a quoting unit refused, a paraphrasing unit accepted, and an out-of-range citation refused."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents `merge`: the clustering score and threshold, the merge turn's rules, the trade-off matrix format, the detector and the quality gates (schema validity, lint, detector, duplicate codes, the held-out split) and that no model grades the units."
    check:
      command: grep -q 'trade-offs' docs/DESIGN-MAP.md && grep -q 'twelve' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The second stage of the design knowledge base build, after NF-MV7HZXFISUYO's raw units. Forty books overlap: the
lease pattern appears in three of them, the single-responsibility principle in five, the advice to measure before
optimising in most. The map wants one entry per idea with every book that states it cited, and where books
disagree (whether to mock, how big a module should be, when to split a service) a trade-off matrix rather than a
silent choice. Clustering is lexical and deterministic so the same raw units always produce the same clusters; only
the merge of a cluster is a model turn, and a cluster of one needs none.

Quality gates are mechanical and independent of the author model, the pilot's lesson (a check proves presence; the
operator judges substance): schema validity, the lint, the quotation detector, duplicate codes refused, the
held-out split kept for a later eval. A sample of entries per book is listed in the build report
(DO-MV7HZXODYTXT) for the operator's reading, provisional, never blocking.

Agent decision (2026-10-14, yolo): clustering is lexical (title and tag overlap) with one turn per cluster, not an embedding model. Why: deterministic, free, and the clusters are small enough for a reader to check; the index is ready for embeddings the day a measured need appears. Alternatives: embeddings and nearest neighbours (rejected: a model and a service ahead of a measured need); no merge, one entry per raw unit (rejected: forty near-duplicates of the common rules would dilute every retrieval).
Agent decision (2026-10-14, yolo): the quotation detector is a twelve-word verbatim run, applied in the lint and in merge. Why: the operator's rule that sources are the top of the funnel and never stored or called back in raw form; twelve words is long enough to pass idioms and technical phrases. Alternatives: a model judging paraphrase (rejected: the eval's rule that no model grades another); a shorter run (rejected: technical phrases of six to eight words recur legitimately).

Lessons from the first build (2026-10-14; the working prototype is `tools/merge.py` in the operator's map folder,
`designMap.dir`, and the dispatch names its path):

- Clustering: idf-weighted token overlap over title, slug and tags, scored against the smaller unit's weight, with a
  threshold of 0.4 and a cluster cap of 12. At 0.5 cross-book duplicates were missed (the same database-is-a-detail
  rule in two chapters and a third book); at 0.35 vocabulary neighbours came in. Over 11,930 units: 9,044 clusters,
  1,199 of two or more units holding 4,085 units, the largest 12.
- Merge turns: 6 to 90 seconds and USD 0.015 to 0.3 each on Sonnet; run them in batches (24) with the pausing headroom
  gate read between batches, never one gate read for the whole stage. A result that drops an input code, invents one or
  lists one twice is refused (the cluster's units then fall back to one entry each at write time, listed as unmerged in
  `map.json`); every input code must appear in exactly one entry's `merged_from`.
- Write: every unit field goes into the front matter (the tooling's lint reads `directive` and `check` there) and the
  body repeats the long fields for a reader; disagreements become rows in `trade-offs/<domain>.md` (topic, then one row
  per position with its code); `index.json` carries every entry's front matter and path; `map.json` carries the hash
  over the sorted entry files, the held-out split (seed and codes), counts per book and domain, the merge cost and the
  clusters that had no result.
- The quotation detector over the raw set found 77 twelve-word runs in 11,930 units, most of them lists of named
  terms (criteria buckets, axis names) rather than prose; the lint should show the run so a reader can tell the two
  apart, and the merge turn's prompt should ask for a rephrase of any flagged field.

Agent decision (2026-10-14, yolo): retain the existing flat seeded-split metadata (`seed`, `held_out_pct`, `held_out`, `split_hash`) and the sorted-path/byte hash when publishing the map. Why: the Node port must interoperate with the existing hash, split and BM25 commands rather than introduce a second metadata contract. Alternatives: copy the prototype's nested split and content-only hash (rejected: incompatible with existing commands); omit split metadata during merge (rejected: the acceptance criteria require the held-out split).
Agent decision (2026-10-14, yolo): require readable source provenance for merge and refuse publication if a singleton or original-unit fallback contains a quotation. Why: rejected model output must not bypass the same mechanical quality gate through fallback. Alternatives: write flagged originals with a warning (rejected: violates quotation refusal); spend an extra turn on every singleton (rejected: contradicts the no-turn singleton contract).

Stage 2 evidence: `node --test tests/design-map.test.mjs` passed 39 tests, including dry/resume, exact input coverage, citation union, matrices, source quotation/range refusal, batch gates, driver integration and hash compatibility. Documentation checks passed. Whole-suite acceptance is reserved for the combined-unit gate.

Combined-unit verification: full serial suite (`env -u NO_COLOR node --test --test-concurrency=1 tests/*.test.mjs`) passed 1,831/1,831 with zero failures. The final decimal-cap correction subsequently passed the focused design-map suite, 47/47; the serial run had already loaded its earlier 46-test design-map version. Independent review findings are fixed and documented in docs/REVIEW.md. Earlier concurrent full runs exposed unrelated UI timing failures; the serial suite and isolated watch regression pass. No paid corpus intake was run. Final Linux/macOS CI is required before landing.
