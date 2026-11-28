---
id: RS-MVQIICEVFRR7
title: Measure short task-derived queries for dispatch-time retrieval on the frozen brief-retrieval sample
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/design-map-brief-retrieval.md gains a 'Short queries' section, registered (committed) before its run. It measures BM25 and one-shot hybrid with rerank, filtered as before, from two short queries per task: the title alone, and the title plus the summary's first sentence. It runs over the unchanged 24 tasks in docs/research/design-map-brief-retrieval/sample.json and reports the either-map top-3 applied hit, the per-map tables and the added time in the same form as the original arms. It applies the registered half-of-tasks rule (at least 12 of 23) and states whether any arm reopens injection. tests/design-map-brief-retrieval.test.mjs recomputes the new figures from the committed evidence and matches them to the tables. Review item: the check finds the section only; its substance is reviewed in the pull request."
    check:
      command: "grep -q '^## Short queries' docs/research/design-map-brief-retrieval.md && node --test tests/design-map-brief-retrieval.test.mjs"
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Found by RS-MVNHYCNVVTMR (docs/research/design-map-brief-retrieval.md). That task registered the full task text
(title, summary and criteria, median 3,690 characters) as R1's query. BM25's top 3 held an applied entry for 5 of
23 tasks; one-shot hybrid with rerank held one for 1 of 23. The agents found those same entries with hybrid search,
using short queries. The suspected cause is query length: a long query dilutes the e5 encoder and the MiniLM
reranker. That is inferred, not measured.

This task tests it cheaply. Reuse the frozen sample, measure.mjs's timing and judging (`judge`, `summarize`) and
the live maps, read-only. Add only a query-builder per arm. There are no provider turns and no model judge:
relevance is judged only against the agents' records, as before. Keep the original arms' evidence unchanged; write
the new arms beside it. Use no arm or query shape beyond the two registered ones.

If neither short arm reaches the half-of-tasks bar, record that dispatch-time injection stays closed until
retrieval itself improves (docs/research/design-map-consultation.md, Stage 3). If one does, the next step is a
registered delivery trial of that arm. This task does not start that trial or change any brief.

## Agent decisions

Agent decision (2026-10-27, yolo): Mint only the short-query follow-on (RS-MVQIICEVFRR7), as a backlog-only PR, since #802 had merged. Why: it is the one cheap, untested explanation for hybrid scoring below BM25, and it reuses the frozen sample, so it settles whether injection reopens. Alternatives: mint nothing (rejected: leaves the query-length explanation unrecorded and untested); also mint shared brief map reads for search (rejected: only matters if injection is adopted, which it is not).

Agent decision (2026-10-29, yolo): Register the half-of-tasks bar alone as what reopens injection, and keep the original rule's 2-second p95 bound as a delivery condition (an arm over it needs a faster hybrid path measured first). Why: the task names the half-of-tasks rule as the test, and the original rule's time bound still governs what a delivery trial could inject. Alternatives: require both conditions to reopen (rejected: would make the hybrid arms unable to reopen injection whatever their relevance, which the task did not ask); drop the time bound (rejected: departs from the registered R1 rule the section extends).
