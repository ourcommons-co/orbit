---
id: T-MVQBNLWO24T9
title: "Measure Jev 1.14 through OpenRouter as a reranker arm over the design map's frozen fused top-50 candidates"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-27-rag-embedding-with-jev-librarian-agent-re-ranker.md", session: b37083b3-dc92-4efe-925b-8e7e386f4709 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-jev-rerank.md has a '## Pre-registered' section written before any run and a '## Results' section. Pre-registered names the frozen map hash, the same 300-question development set and fused top-50 candidates as docs/research/design-map-rerank-inputs.md, the arms (current MiniLM over the embedded stub; MiniLM over title + directive + problem + applies_when + does_not_apply_when; no reranker; Jev 1.14 pointwise, one typed question per query-candidate pair over the same 50 candidates), the Jev question text and its sha256, the concurrency the p95 is measured at, the request and USD ceilings, and the decision rule copied from design-map-rerank-inputs.md (adopt the cheapest configuration within 0.02 MRR of the best with p95 strictly under 2 s). Results reports fused recall@50/100/200 first, then hit@10, MRR and p95 per arm, Jev requests, input tokens and USD from the client ledger, and a verdict against the rule. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/design-map-jev-rerank.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '0.02 MRR' $f && grep -q 'recall@50' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The report pins the exact model it measured and the door it went through: the OpenRouter model id `typesafe/jev-1.14` with the request shape OpenRouter accepts for Jev's typed questions, confirmed against OpenRouter's documentation before the run and quoted in the report; or, if OpenRouter does not expose typed questions, TypeSafe's own `POST /v1/systemone` with `jev-1.14` pinned, with the reason recorded. The report says which door was used and the price it was billed at, and the held-out forty-question set is named as untouched."
    check:
      command: "f=docs/research/design-map-jev-rerank.md; grep -q 'typesafe/jev-1.14' $f && grep -qi 'held-out' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "docs/README.md indexes the new report with one line, and the report names no project, person or home folder (tests/scan.test.mjs), and no credential appears in the report or in any committed result file: the key is read from an environment variable only, which the report names."
    check:
      command: "grep -q 'design-map-jev-rerank.md' docs/README.md && node --test tests/scan.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Operator decision (2026-10-27): mint both candidates 1 and 2 from Open questions: a Jev 1.14 (OpenRouter) arm in the design-map reranker comparison, under the same pre-registered rule as RS-MVIX286BB6JA; and a Jev yes/no "worth injecting" gate as a measured arm of the brief-time retrieval study beside RS-MVNHYCNVVTMR. Reasons: Orbit's Jev rejection (`jev-results.md:251-254`) reopens for a corpus too large to grep, which the 17k-entry map is; the corrected arXiv 2610.28435 shows a decision model is a competitive reranker; the measured failure is non-consultation, and an injection gate is plumbing, not factual answering, so it stays inside `bounded-model-routing.md`.

Agent decision (2026-10-27, yolo): mint the two as new RS tasks that reuse the host tasks' frozen map, candidate sets and decision rules rather than editing RS-MVIX286BB6JA (operator-blocked on a model source) or RS-MVNHYCNVVTMR (which must keep its original origin and two-point scope). Why: a separate arm lands independently of the blocker and `briefs-report` can attribute it. Alternatives: edit RS-MVIX286BB6JA to add the Jev arm (rejected: ties a cheap HTTP arm to a stalled local-model download and changes a task the operator routed); edit RS-MVNHYCNVVTMR to add the gate arm (rejected: its two-point scope and original origin must hold, and the gate needs its labels first, so it is a successor, not an arm).

Agent decision (2026-10-28, yolo): measure through OpenRouter's Decisions API (`POST https://openrouter.ai/api/alpha/decisions`, `typesafe/jev-1.14` pinned to snapshot `typesafe/jev-1.14-20261014`). Why: OpenRouter documents typed Noul questions on that door, and its key is the one in the environment. Alternatives: OpenRouter's `/api/v1/systemone` (rejected: it is the TypeSafe-SDK compatibility path to the same model, and the Decisions path is the documented plain-HTTP one); TypeSafe's own `/v1/systemone` (rejected: AC2 prefers OpenRouter when it exposes typed questions, and no TypeSafe key is configured).

Agent decision (2026-10-28, yolo): put the runner at experiments/jev/design-map-rerank.mjs, with its results and replay under experiments/jev/, and add the report to the manual-only guard's allowlist in ops/test_affected.mjs, as jev-results.md is. Why: tests/jev-retrieval.test.mjs keeps the Jev experiment manual-only, so nothing outside experiments/jev/ may reference it. Alternatives: a sibling under docs/research/design-map-dev/ (rejected: it would import the experiment and fail that guard); widen the guard to the whole design-map-dev folder (rejected: a larger hole in a safety test than one research report).

Agent decision (2026-10-28, yolo): take the fused top-50 candidates, fused ranks and first-stage times from the host's committed none arm, rather than re-running BM25 + E5 in the confined runtime. Jev's end-to-end time is that first stage plus the measured 50-request fan-out, at concurrency 50. Why: the host's committed per-query parity assertions already pin those candidates, and Jev needs no local model. Alternatives: re-run the confined first stage live (rejected: it needs the registered runtime manifest and children, for a figure under 60 ms beside an HTTP fan-out); serial or two-wide requests (rejected: 25 to 50 round trips per query, which no brief-time lookup would pay).

## Why

RS-MVIX286BB6JA compares reranker inputs and models on the design map but is blocked on a local model source for
BAAI/bge-reranker-v2-m3 (its route note, 2026-10-24). A decision model reached over HTTP needs no model download
and no change to the confined runtime, so its arm can run now on the same frozen map and the same fused top-50
candidates, and be compared pairwise with RS-MVIX286BB6JA's arms when that task's report exists.

The evidence for trying it, and the evidence against expecting much, both come from this repository:

- docs/research/jev-results.md recorded "Decision: reject" for Jev on prior-work retrieval (held-out recall@5
  40/40 against lexical 34/40, but 38% more agent reading and only 5% cheaper end to end; a Haiku listwise ranker
  matched its top-5 recall). Its reopen clause (lines 251 to 254) is a corpus too large to grep, with
  passage-level output. The live design map holds at least 17,072 entries (NF-MVPWU8SQ5NVB, AC1), so the first
  half of the clause holds; this task tests whether the second half pays.
- docs/research/design-map-dev.md:414-430: fused + MiniLM hit@10 0.63, MRR 0.45; fused recall@50 0.77, @100 0.85,
  @200 0.90. MiniLM p95 1.24 s. bge-reranker-base reached MRR 0.443 at p95 2.99 s and failed the 2 s gate.
  docs/research/design-map-rerank-inputs.md: five-field MiniLM input 0.66 / 0.46.
- arXiv 2610.28435 (2026-10-20, "Multimodal Reranking Is a System One Decision") reports a zero-shot choice-format
  decision model matching a Reranker-8B (84.79 against 84.78 nDCG@5) and a JEV-27B variant adding 0.6 to 1.1
  points; its authors flag a backbone confound. It argues a decision model is a competitive reranker, not a
  better one.
- OpenRouter lists `typesafe/jev-1.14` (262,144 context, USD 0.042 per million input tokens, USD 0 output), read
  on 2026-10-27 at https://openrouter.ai/~typesafe. TypeSafe's rerank cookbook
  (https://docs.typesafe.ai/cookbooks/rerank_typesafe) makes one request per query-candidate pair; there is no
  batched rerank call, so this arm is 50 requests per query.

## What to do

Extend the research runner in docs/research/design-map-dev/compare-rerank-inputs.mjs (or a sibling under that
folder) with a Jev arm that scores each of the 50 fused candidates with one typed question (a Noul "is this entry
relevant to the query" or a Score rubric; pre-register one and keep it fixed), sorts by the returned probability
and reports the same metrics as the other arms. Reuse experiments/jev/typesafe.mjs's request validation, replay
keys, budget and retry shape; add the OpenRouter door beside the TypeSafe one, with the model pinned. Write every
raw response to a replay file so the report's figures can be recomputed without network, as the existing arms do.

Ceilings, written in Pre-registered: at most 20,000 requests and USD 5 at the provider for the development set
(300 queries by 50 candidates is 15,000 requests; at about 1,500 input tokens per request that is about USD 0.95
at the listed price). Stop and report partial results when a ceiling is reached. Never run or tune on the forty
question held-out set. Measure p95 at the concurrency the brief path could afford and say what it was; a p95 that
depends on fan-out is reported as such, not as a per-request figure.

Credentials: the key comes from one named environment variable, is sent only in the Authorization header, and
appears in no committed file. Sanitised, public entries only: the design map's entries are distilled from
published sources and carry no project data, and the project map is not part of this measurement.

Verdict shape: one of adopt (Jev within 0.02 MRR of the best, p95 under 2 s, and cheaper than the arm it
replaces including the HTTP round trips), keep MiniLM, or inconclusive with the reason. A negative result is a
valid outcome; this task ends in a report, never in a change to production retrieval defaults, which the
decision rule in RS-MVIX286BB6JA governs.

## Tests that prove it

The committed replay and metric files let `node docs/research/design-map-dev/compare-rerank-inputs.mjs` (or the
sibling) recompute every figure the report states without network; the pre-registered question sha256 is checked
against the replay; tests/scan.test.mjs passes over the report and result files. Follow templates/kinds/docs.md
without editing it.

Related: RS-MVIX286BB6JA (host comparison, pairwise later), RS-MUY1K1B03Y5Y and docs/research/jev-results.md
(the rejection this reopens), RS-MVNGQRVXFXTJ (validity audit of the earlier design-map tests; use its findings
on the development set if landed), T-MVQBNM05YQEK (the injection gate, which reuses this arm's adapter).
