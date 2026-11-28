---
id: RS-MV8S9JQ05ZLW
title: Measure whether project-map retrieval improves answers about the project, with a pre-registered headroom pilot
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [NF-MV8S9JGBZ5OK, EN-MV8S57MZKW1V]
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/project-knowledge-value.md pre-registers, before any answer is collected: at least 40 questions about the project (why X is done this way, what happened when Y was tried, what Z requires), each answered by a cited source that is held out of the map by a seeded split; one pinned model answering closed-book and with project-map search, in fresh sessions; a judge blind to condition scoring each answer against its source as correct, partly correct, wrong or unsupported; and the keep rule (for example, retrieval raises correct answers by at least 25 points with no rise in unsupported answers). A ten-question closed-book pilot must show accuracy below 60 percent, or the report stops and says the eval cannot show a gain."
    check:
      command: "grep -q '^## Pre-registered' docs/research/project-knowledge-value.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The report records the run: per-question results, both conditions' accuracy with intervals, cost and latency, the deviations (none expected: opaque question IDs, pinned model, a registered freeze), and the decision. If the rule passes, it says which consumers (Einstein, the planner, task briefs, MCP) should point at the project map first."
    check:
      command: "grep -q '^## Results' docs/research/project-knowledge-value.md && grep -q '^## Decision' docs/research/project-knowledge-value.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-project-map-0-1, unit: 4, model: "claude-fable-5-1[1m]", harness: claude, reason: "capability: high-complexity design across several modules, the operator's engine rule (Fable for design)", pr: 688, cost_usd: 7.97, cycle_minutes: 28, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Measure the project knowledge map before relying on it (docs/research/project-knowledge-map.md). The design-map study's eval could not pass because its plain critic started at 18 of 20; this one checks headroom first and asks questions only the project's history answers. Use Socrates eval's adjudication and guard tooling (EN-MV8S57MZKW1V) where it fits (blinded sheets, opaque names, a freeze check).

Agent decision (2026-10-15, yolo): exact-answer questions with a closed-book baseline, rather than a critic eval. Why: the value of history is answering what a model cannot know, which a closed-book baseline measures directly. Alternatives: plant history-based flaws in notes (rejected: the critic format hid the signal last time); measure only through program bug citations (rejected: slow and confounded; it is the follow-up, not the first test).

Agent decision (2026-10-24, yolo): the 40 questions are the held-out entries' own distill-time `eval_queries`, drawn 8 per kind by a seeded rank, with the entry as the answer key and its citation as the source. Why: the eval queries were written from the source when the entry was distilled and no answering model has seen them, so the set is sealed mechanically and reproducibly; hand-written questions would be fewer, slower and shaped by what the author already knew the map held. Alternatives: hand-write 40 questions from the archive (rejected: a day of work and an author bias toward retrievable facts); draw questions from the sources themselves with a model (rejected: an extra model in the loop whose questions would need their own audit).
Agent decision (2026-10-24, yolo): the search condition uses the training copy's lexical BM25 top five, and the training copy has no embeddings. Why: a training copy must be rebuilt without the held-out entries, and embedding 5,448 entries locally would take minutes per rebuild for a condition the served map does not depend on; the brief pointer advertises hybrid search only when embeddings are current, so lexical is the honest floor. Alternatives: embed the training copy (rejected: cost and time for a pilot of value, and the keep rule gates on the gain, not on the retriever); hybrid on the full live map (rejected: the answer key would be in the index).
Agent decision (2026-10-24, yolo): the judge is one pinned Sonnet session per answer, blind to condition, with abstentions graded `unsupported` and the keep rule gating on correct rising 25 points and wrong not rising more than 5. Why: a closed-book model that declines is the honest baseline, so unsupported is expected to fall with retrieval and cannot be the guard; contradiction of the source is the harm retrieval must not add. Alternatives: a second judge for agreement (rejected: doubles the judge cost for a 40-question pilot; the reasons are kept for an audit); exact-match scoring (rejected: 80-word prose answers).
