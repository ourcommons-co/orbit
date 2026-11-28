---
id: RS-MVNHYCNVVTMR
title: "Measure dispatch-time BM25 retrieval for task briefs: cost on the brief path and top-3 relevance on a fixed sample of real tasks"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - EN-MVNHYCNSJOKR
  - RS-MVNG4HEFDNUH
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/design-map-brief-retrieval.md measures, on the live map, the time a domain-filtered BM25 search from title, summary and criteria adds to the brief (with hybrid for comparison). It judges top-3 relevance for a fixed, seeded sample of at least 20 real tasks, against the entries their agents recorded under the consultation step, and states whether injection (R1) is worth a registered trial."
    check:
      command: "f=docs/research/design-map-brief-retrieval.md; test -f $f && grep -qi 'top-3' $f"
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Stage 3, option R1 in 'Brief-time retrieval'. Real-map development figures put BM25 hit@10 at 0.28 and MRR at 0.18,
so injection is expected to be noisy; this task measures it on the brief path instead of assuming it.

Measure with whatever production retrieval holds after RS-MVNG4HEFDNUH (the combined lexical, fusion and reranker
candidates), and over the project map as well as the design map. A static domain snippet is not an arm here: it was
dropped as measured noise (EN-MV8S57WOV4AV).

## Agent decisions

Agent decision (2026-10-27, yolo): Search the design map filtered to `taskDomains` (all domains when none route) and the project map unfiltered, and run R2 one-shot as the CLI does. Why: mirrors the brief's own consultation step and the production search path. Alternatives: filter the project map by domain too (rejected: the brief's project step is unfiltered); a resident hybrid session (rejected: that is R3, which needs a server dispatch does not have).

Agent decision (2026-10-27, yolo): A fixed seeded sample of 24 of the 40 eligible tasks, judged only against their PR records, with task text taken from main before each PR merged. Why: meets the 20-task floor, leaves headroom, and keeps the agent's later edits out of the query. Alternatives: all 40 tasks (rejected: the task asks for a seeded sample); a model judge for unrecorded slots (rejected: unregistered, and it would be added after the results were seen).
