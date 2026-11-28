---
id: NF-MVIX27FWBWQC
title: "Design-map evaluation that survives corpus growth: judgments keyed by entry content hash, per-batch known-item queries, pooled re-judging"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map eval --dir <map> --queries <file>` scores any map, not only the frozen original: each judgment is stored as (query, code, grade, content_sha256 of the entry when judged); a target whose code is present with the same hash scores normally, one whose hash changed is scored and listed under `changed`, one whose code is absent is listed under `missing` and scored as a miss, and the report prints hit@10, MRR and the two counts. Over fixtures it refuses a judgment file without hashes and a map that fails lint. tests/design-map-eval.test.mjs proves each case."
    check:
      command: node --test tests/design-map-eval.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit design-map distill` can write two `eval_queries` per unit (an agent's situation phrased as a short query, generated in the same provider turn), kept in the raw unit and the entry's front matter; `orbit design-map eval --known-item --batch <book codes>` holds the second query of each entry back as a known-item set and reports hit@10 and MRR for that batch on the served map, so a new batch is scored the day it lands. A test with the stub provider proves the field round-trips and the known-item run scores."
    check:
      command: node --test tests/design-map-eval.test.mjs tests/design-map.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit design-map eval --pool <out>` writes the unjudged top-5 codes per query from the run for judging; `--append <judged file>` adds judged pairs (binary relevant, with a one-line reason) to the judgment file and the next run reports hit@10 on the original labels and on the pooled labels side by side. A test proves the pool contains only unjudged pairs and the two figures are reported."
    check:
      command: node --test tests/design-map-eval.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents `eval`, the hash-keyed judgment file, the known-item set and pooling, and docs/research/design-map-dev.md gains a section reporting the first run on the served map (pre- and post-batch-4 figures, with the changed and missing counts)."
    check:
      command: "grep -q 'design-map eval' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

The dev evaluator (docs/research/design-map-dev/evaluate.mjs) refuses any map whose hash is not the frozen original's and any target whose bytes changed, so it cannot score the served map at all: the live map already fails both checks after the faithfulness repair, and the batch-4 intake (docs/research/design-map-build-batch4.md) could only run a 20-query spot check across the swap. The held-out 40 are exhausted. The sources reviewed in docs/research/design-map-rag-lessons.md (8.1, 8.2, 8.4) give the protocol: key judgments to the entry's identity and content hash, not the corpus hash; grow labels by pooling and re-judging what a new retriever surfaces (Rank1 ranked last on stale labels and first after re-judging); and generate per-entry synthetic queries at distill time so each batch brings its own known-item set, reported separately from the human-written set because synthetic queries are easier.

Tests that prove it: tests/design-map-eval.test.mjs over a fixture map and a hand-written judgment file (same-hash, changed-hash, missing-code cases; pool and append; known-item run), plus the stub-provider distill test for the `eval_queries` field.

Agent decision (2026-10-22, yolo): add `eval` as a design-map command rather than extending the research-folder evaluator. Why: the research script is pinned to one frozen hash by design (it guards a published number) and a served map needs a tool the tests cover. Alternatives: relax the pin in evaluate.mjs (rejected: the published 0.63 would stop being reproducible); a new frozen held-out set only (rejected: exhausted again after one tuning round, and it still cannot score a grown corpus).


Agent decision (2026-10-23, yolo): use version-1 JSON judgments keyed by optional query ID (text by default), entry code and the SHA-256 of complete Markdown bytes; preserve original labels and append pooled versioned labels, preferring a current-hash label for pooled scoring. Why: this reuses existing development hashes and keeps before/after label comparisons reproducible. Alternatives: hash only retrieval fields (rejected: would lose the existing byte hashes and miss meaningful changes outside those fields); replace original labels during re-judging (rejected: destroys the baseline).

Agent decision (2026-10-23, yolo): require two situation queries on new distill turns, retain legacy raw units without them, preserve the canonical pair through merge and exclude both queries from retrieval text. Why: new batches bring their own evaluation set without invalidating completed older builds or leaking held-back text. Alternatives: opt-in generation (rejected: batches would still routinely arrive without evaluation queries); retroactive generation for old batches (rejected: that is not held-back evaluation and consumes additional provider turns).

Agent decision (2026-10-23, yolo): report the pre-batch-4 map, the immediate post-batch-4 snapshot, and the currently served map separately using the existing 300 development labels. Why: the served map changed again after the batch-4 swap, and all three snapshots exist. Alternatives: compare only pre-batch with today's map (rejected: conflates intake with subsequent edits); reuse the twenty-query spot check (rejected: leaves most of the available development labels unevaluated).
