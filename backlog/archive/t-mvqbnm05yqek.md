---
id: T-MVQBNM05YQEK
title: "Measure a Jev yes/no injection gate on the brief-time retrieval sample before any injection trial"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - RS-MVNHYCNVVTMR
  - T-MVQBNLWO24T9
blocked_reason: null
created: 2026-10-27
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-27-rag-embedding-with-jev-librarian-agent-re-ranker.md", session: b37083b3-dc92-4efe-925b-8e7e386f4709 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-brief-gate.md has a '## Pre-registered' section written before any run and a '## Results' section. Pre-registered names the fixed seeded sample of real tasks and the labels it reuses from docs/research/design-map-brief-retrieval.md (RS-MVNHYCNVVTMR), the arms (inject the retrieval's top 3 always; inject only entries the gate passes; inject nothing), the gate's typed question and its sha256, the model and door pinned by T-MVQBNLWO24T9's report, the threshold procedure (chosen on a development half, reported on the other half), the ceilings, and the decision rule: recommend an injection trial only if the gate drops at least half of the entries the labels mark irrelevant while keeping at least nine in ten marked relevant, and adds under one second p95 to the brief path. Results reports, per arm, entries injected per task, precision and recall against the labels, p95 added to the brief path, requests and USD, and the verdict. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/design-map-brief-gate.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q 'nine in ten' $f && grep -qi 'p95' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The report states, with a citation to docs/research/bounded-model-routing.md and docs/research/program-caching.md, that the gate decides only whether retrieved entries enter the brief and never answers, summarises or rewrites them, that the entries injected are the map's own text with their codes, and that the brief's required reads and the consultation step are never filtered by it; and docs/README.md indexes the report with one line."
    check:
      command: "f=docs/research/design-map-brief-gate.md; grep -q 'bounded-model-routing.md' $f && grep -q 'program-caching.md' $f && grep -q 'design-map-brief-gate.md' docs/README.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a181ff-04e8-7ee0-bbc7-0f403fd83352, usage: { input: 175514, cache_read: 5830528, output: 34945 } }
---

Operator decision (2026-10-27): mint both candidates 1 and 2 from Open questions: a Jev 1.14 (OpenRouter) arm in the design-map reranker comparison, under the same pre-registered rule as RS-MVIX286BB6JA; and a Jev yes/no "worth injecting" gate as a measured arm of the brief-time retrieval study beside RS-MVNHYCNVVTMR. Reasons: Orbit's Jev rejection (`jev-results.md:251-254`) reopens for a corpus too large to grep, which the 17k-entry map is; the corrected arXiv 2610.28435 shows a decision model is a competitive reranker; the measured failure is non-consultation, and an injection gate is plumbing, not factual answering, so it stays inside `bounded-model-routing.md`.

Agent decision (2026-10-27, yolo): mint the two as new RS tasks that reuse the host tasks' frozen map, candidate sets and decision rules rather than editing RS-MVIX286BB6JA (operator-blocked on a model source) or RS-MVNHYCNVVTMR (which must keep its original origin and two-point scope). Why: a separate arm lands independently of the blocker and `briefs-report` can attribute it. Alternatives: edit RS-MVIX286BB6JA to add the Jev arm (rejected: ties a cheap HTTP arm to a stalled local-model download and changes a task the operator routed); edit RS-MVNHYCNVVTMR to add the gate arm (rejected: its two-point scope and original origin must hold, and the gate needs its labels first, so it is a successor, not an arm).

## Why

The design map's measured failure is consultation, not ranking: about 36 of 48 sessions whose brief pointed at
the map never used it (docs/research/design-map-consultation.md:15-26), and brief-time injection was held back
("R0 now", lines 243 to 245) because BM25's top 3 would usually miss (hit@10 0.28) and injected directives that
miss the task cost the agent attention (line 234). RS-MVNHYCNVVTMR measures R1's cost and top-3 relevance on a
fixed sample of real tasks, against the entries those tasks' agents recorded under the consultation step.

That leaves a gap between "inject the top 3 always" and "inject nothing": a cheap, calibrated yes/no on each
retrieved entry, asked at dispatch, that lets relevant entries through and keeps noise out of the brief. This is
plumbing in the sense of docs/research/program-caching.md:170-181 (code for plumbing, the capable model for
judgment) and stays inside docs/research/bounded-model-routing.md:10-16 (no cheaper model for factual answers):
the gate decides whether text enters the brief; it never answers. TypeSafe's own RAG-passage cookbook
(https://docs.typesafe.ai/cookbooks/classifying_rag_passages) demonstrates the question shape; its thresholds were
chosen for its corpus, so this task chooses its own on a development half only.

## What to do

Agent decision (2026-10-28, yolo): use the first 12 tasks of the host's existing seeded order for development and the last 12 for evaluation, retaining unrecorded slots as unjudged and using all six top-3-per-map slots per mode. Why: it preserves the frozen sample, candidates and label meanings without outcome-driven resampling; the held-out half has no negatives, so its rejection rate must remain undefined. Alternatives: treat unrecorded slots as irrelevant (rejected: contradicts the only authorised label source); stratify after inspecting labels (rejected: changes the declared seeded split to improve evaluability).

Agent decision (2026-10-28, yolo): choose one pooled development threshold on the 0.01 grid, maximizing labelled-negative rejection subject to 90% labelled-positive retention, breaking ties toward the larger threshold, and measure concurrency six. Why: it fits one task's six retrieved slots and prevents tuning separate thresholds on tiny label counts. Alternatives: copy a cookbook threshold (rejected: it was chosen for another corpus); choose thresholds per mode or on held-out rows (rejected: too few labels and invalid evaluation).

Take RS-MVNHYCNVVTMR's seeded sample and labels as they land (its report, docs/research/design-map-brief-retrieval.md,
is the only label source; do not relabel). For each task in the sample, take the retrieval's top 3 (whatever
production retrieval holds then, with hybrid for comparison, as that task does) and ask the gate one typed
question per entry with the task's title, summary and criteria as state, through the model and door pinned in
docs/research/design-map-jev-rerank.md (T-MVQBNLWO24T9), reusing its adapter and replay files. Split the sample
by seed into halves; pick the threshold on one half, report on the other, and say so. Measure the time the gate
adds to the brief path at the concurrency the brief could afford, beside RS-MVNHYCNVVTMR's figure for the search
itself. Ceilings, pre-registered: at most 500 requests and USD 1 at the provider; the sample is small (at least
20 tasks by 3 entries by two retrieval modes), so these are generous.

The verdict is a recommendation to the operator about whether RS-MVNHYCNVVTMR's question ("is injection (R1)
worth a registered trial") changes with a gate in front of it. It never adds injection itself: a trial, if
recommended, is its own task under design-map-consultation.md's staged rule, and the brief's required reads and
the consultation step stay outside any gate.

## Tests that prove it

The committed replay and metric files let the research runner recompute every figure without network; the
pre-registered question sha256 is checked against the replay; the threshold is shown to have been chosen on the
development half only (the report lists which seeds fell in which half). tests/scan.test.mjs passes over the
report and result files. Follow templates/kinds/docs.md without editing it.

Related: RS-MVNHYCNVVTMR (sample and labels; this task waits on it), T-MVQBNLWO24T9 (adapter and pinned model;
this task waits on it), RS-MVNESDUJSCFY and docs/research/design-map-consultation.md (the staged rule any trial
follows), EN-MV8S57WOV4AV (the static snippet dropped as noise, which a gate must not reintroduce).
