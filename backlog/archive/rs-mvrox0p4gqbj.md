---
id: RS-MVROX0P4GQBJ
title: Re-decide the combined retrieval candidate on a fresh frozen set built from logged agent queries, with pooled judgments and a paired test
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-test-guards-1-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-retrieval-fresh.md has a '## Pre-registered' section committed before any ranking is scored, naming: the query source (successful `cli-search` and `search` rows of the configured design-map query log, deduplicated, with sessions that build or test the map excluded), the frozen query set's hash, the map hash, the arms (production baseline and RS-MVNG4HEFDNUH's combined arm, nothing else), pooled relevance judgments over every arm's top ten by a judge blind to arm, and the decision rule with a paired test; then '## Results' and '## Decision'. Its substance is reviewed in the pull request; the check proves the structure."
    check:
      command: "f=docs/research/design-map-retrieval-fresh.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '^## Decision' $f && grep -qi 'pooled' $f && grep -qi 'mcnemar' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/README.md indexes the report with one line; the committed query set carries no absolute path, person, project or session identifier (tests/scan.test.mjs), and a committed script recomputes every figure in the report from the committed rankings and judgments without network, named in the pull request with its output."
    check:
      command: "grep -q 'design-map-retrieval-fresh.md' docs/README.md && node --test tests/scan.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

From RS-MVNGQRVXFXTJ (docs/research/design-map-test-validity.md). RS-MVNG4HEFDNUH retained the production retrieval
defaults because the combined arm (long-0.75 lexical fields, weighted fusion, five-field reranker input) failed the
project set's hit@10 and MRR non-regression rules, on one question gained against two lost, while it raised design
dev hit@10 from 0.630 to 0.693 (27 gained, 8 lost) and project correct answers from 15 to 17 of 40. Every candidate
was chosen and confirmed on the same 300 dev questions (written by one model from the target entries) and the same
40 project questions (the entries' own development queries), with one target or source per question.

Decide it on data none of those studies touched: real agent queries from the query log, which since the routed
consultation step landed holds over a hundred successful queries from tens of sessions, judged with pooled
multi-relevance labels so another useful entry gets credit. Register the rule before scoring, for example: adopt the
combined arm if its pooled nDCG@5 and hit@5 are higher with an exact paired (McNemar) test on hit@5 at p below 0.05
and no fall on the project map's rows; otherwise keep the defaults. Five rows is what MCP and the consultation
procedure read, so score at five, not ten. A fresh set too small to give 60 distinct queries after exclusions stops
the study with that count recorded, without topping up from entry-written questions.

## Tests that prove it

- The checks above, and the committed recompute script's output in the pull request.
- tests/scan.test.mjs passes on the committed query set.

## Agent decisions

Agent decision (2026-10-28, yolo): define "sessions that build or test the map" by a registered content rule (a session is excluded when any of its queries names the maps, their index or their models, or when every query repeats an earlier session's). Why: the log's session ids are per-dispatch random ids with no link to a task or transcript, so the rule must be read from the rows themselves, and it is fixed before scoring. Alternatives: exclude nothing (rejected: the task requires the exclusion, and map-work sessions query about the retrieval system itself); hand-pick sessions by reading their queries (rejected: not reproducible from the committed script).
Agent decision (2026-10-28, yolo): replay every query under both arms as hybrid with reranking, in its logged scope and domain, over frozen copies of today's live maps. Why: the decision is which hybrid pipeline ships, and the copies keep a project-map refresh from changing the corpus mid-study. Alternatives: honour each row's logged lexical-only flag (rejected: both arms would be identical BM25 on those rows); score against the live maps in place (rejected: a refresh mid-run would change the corpus between arms).
Agent decision (2026-10-28, yolo): if the rule adopts, mint a follow-on implementation task rather than change production retrieval in this pull request. Why: the task re-decides the candidate; an adoption needs its own regression tests and lexical cache invalidation. Alternatives: implement in this pull request (rejected: widens a research task into a production change); leave adoption unrecorded (rejected: the decision would not reach the backlog).
