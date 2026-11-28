---
id: RS-MVNG4HEFDNUH
title: "Measure the landed retrieval candidates in combination, on the design-map dev set and the project-map questions, and adopt what passes"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/design-map-combined-retrieval.md registers its rule before any run. It measures the baseline, each landed candidate alone and their combination: the lexical long-0.75 arm (design-map-lexical.md), weighted fusion at BM25 0.3, dense 0.7, k=10 (design-map-fusion.md), and five-field reranker input (design-map-rerank-inputs.md). Each arm runs on the frozen 300-question design-map dev set and on the project-map question set of docs/research/project-knowledge-value.md, with source-in-top-5 alongside its answer accuracy. It reports hit@10, MRR and p95 latency per arm, and states which production change, if any, passes."
    check:
      command: "f=docs/research/design-map-combined-retrieval.md; test -f $f && grep -q 'long-0.75' $f && grep -qi 'project' $f && grep -qi 'p95' $f"
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172df-bce6-7381-8fc8-99c908b6a80b, usage: { input: 182527, cache_read: 13291520, output: 59085 } }
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Program 2026-10-23-1's design-map stage landed three retrieval candidates, each measured alone and none adopted: "a
candidate for a separately tested production change". Its project-map pilot found retrieval, not reading, is the gap:
the model used its source whenever search returned it, but BM25 found it in the top five for only 14 of 40 questions.
A consultation step is only as good as what search returns, so this measurement comes before any dispatch-time
injection (RS-MVNHYCNVVTMR).

Do not run the forty-question held-out benchmark here: it is once-only. The BGE-v2-m3 reranker arm stays with
RS-MVIX286BB6JA, which is routed to the operator for its model source, and is not repeated. If this changes
production defaults in ops/design_map.mjs, land it after T-MVNF9L6UL7WG (the pinned module digest).

Agent decision (2026-10-25, yolo): measure answer accuracy on the frozen project questions and retrieval on the 300-question design-map dev set, using five hybrid-plus-rerank arms and the pre-registered nonregression/latency gate. Why: the project set has answer keys and the dev set has only retrieval labels; this isolates the three candidates on a common production baseline. Alternatives: treat retrieval hits as answer accuracy (rejected: they do not measure answers); invent and grade 300 new answer keys per arm (rejected: that changes the frozen dev evaluation and adds an unrelated answer benchmark).

Agent decision (2026-10-25, yolo): permit one explicitly classified retry of the missing combined-Q03 judgment after structured_output_retry_exhausted, with the same prompt, schema and pinned model, and retain both attempts and their costs. Why: the saved response contains no verdict, permission denial or safety stop, so this completes missing measurement without resampling a completed outcome. Alternatives: abandon the remaining 135 judgments (rejected: valid measurements can still be completed within the budget); assign a manual verdict or change the model/schema (rejected: either would change the registered grading method).

Deviation: the original retry wording covered transport failures only; adoption thresholds are unchanged.

## Result and closure

The registered five-arm run completed 1,700 retrieval measurements, 200 project
answers and 200 valid blind judgments. Combined improves dev hit@10 from 0.6300 to
0.6933 and project correct answers from 15/40 to 17/40, but project hit@10 drops
from 0.4250 to 0.4000 and MRR from 0.2406 to 0.2069. No arm passes the registered
gate; production defaults are retained. The report and raw evidence are under
`docs/research/design-map-combined-retrieval.md` and `docs/research/design-map-combined/`.

AC1's check passed. Proposed closure is conditional on the final PR head's ci-ok
run; AC2 remains locally unset. No local full-suite command was run. One missing
judge response was retried after its invalid structured output, with the deviation,
failed attempt, costs, prompt identity and both executed runner versions preserved.
The held-out design-map benchmark and BGE-v2-m3 were not run.

Lesson: none. The finding belongs in research documentation and the failure modes
are covered by regression tests.
