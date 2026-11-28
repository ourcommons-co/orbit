---
id: RS-MV3GIZOBQST7
title: "Einstein: research its method: lenses, evidence sources, the investigation cycle, agent configuration"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/einstein-method.md is the method an Einstein run follows, with sections Lenses, Signals, Investigation cycle, Procedures, Executable by AI, Agent configuration, Comparative step, Quality bar and Sources. The investigation cycle is a regimented scientific method about the problem itself: observe, define (symptom apart from suspected cause), hypothesise (falsifiable, with the observation that would refute it), test (a probe that writes nothing outside the run folder), measure (impact, frequency, trend, confidence), rank (pairwise on impact and confidence), and only then suggest solutions (at least two plus doing nothing, or 'solution unknown: investigate') and label each one Executable by AI (yes, partly or no, with why). Selection depends on the problem's evidence, impact and confidence, never on how it would be fixed or whether an AI could fix it. It starts from the brainstorm's provisional lens catalogue (hotspots, recurring failures, toil and wasted compute, admitted debt and drift, reuse and consolidation, verification gaps, opportunities, frontier scan) and keeps, refines, merges or replaces each one, giving its reason. Each lens names its cheap signals as commands or paths that exist in Orbit or in any git repository (git log, the session log that lib/session-rollup.mjs reads, chain run logs and unit-end cost, backlog_cli list --json including the archive). Procedures separate brownfield (map hard, probe, compare with what exists) from greenfield (map lightly, at least three options per opportunity, a cheapest probe). Every external claim cites a dated primary source, and inferences are marked as such."
    check:
      command: "f=docs/research/einstein-method.md; test -f $f && for s in Lenses Signals 'Investigation cycle' Procedures 'Executable by AI' 'Agent configuration' 'Comparative step' 'Quality bar' Sources; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item. The report has a 'Repository claim checks' section: each signal's source path or command paired with the inspection that shows it exists today and what it returns on this repository, with limits. A reviewer checks that the lens list, the investigation cycle, the Executable by AI label and the agent configuration (evidence-seeded generation, the repeat check, pairwise comparison, one critique by the other provider (the review-once protocol, which a separate task renames Socrates), the operator's qualification as the final filter) follow from the cited evidence, not from the brainstorm's first cut alone."
    check:
      command: "grep -q '^## Repository claim checks' docs/research/einstein-method.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included. The task changes research docs and its own task file only."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-docs-seedling-0-2, unit: 4, model: gpt-6.1-sol, pr: 203, cycle_minutes: 33, ci_attempts: 1, first_pass: true }
---

Einstein is an agent-led ideation flow: on demand or on a schedule, it reads the repository's evidence and proposes
improvements to a pool the operator qualifies before anything reaches the backlog (the 2026-10-11 Einstein
brainstorm, idea note `2026-10-11-assess-feasibility-and-explore-designs-for-an-on.md` in the ideas folder). Each run
must follow the same method, so the method is researched once, here, rather than on every run (which would itself be
wasted compute). This task writes that method; NF-MV3GIZXE2PNQ's brief points every run at it.

The brainstorm's first-cut research (cited in the note) to verify and deepen:
- LLM ideas are rated more novel but slightly less feasible than experts' ideas, diversity collapses at scale (200
  unique of 4000 seeds), and LLM self-ranking is near chance, though better pairwise (Si, Yang, Hashimoto 2024,
  arxiv 2409.04109). Google's AI co-scientist uses generate, reflect, pairwise tournament and evolve.
- Agents do best on self-contained, well-specified, automatically checkable tasks; messiness hurts them more than
  humans (METR time horizons). Whole-repository migrations mostly fail (SWE Refactor Bench, arxiv 2608.23564).
- Hotspots as churn times complexity (Tornhill), toil (Google SRE book ch. 5), self-admitted technical debt
  detection (arxiv 2510.22409), opportunity solution trees (Torres).

The operator asked for the categories to come from research into best practice for finding greenfield and brownfield
work, and for the agent configuration to draw on papers, frontier labs, benchmarks and Hugging Face. Einstein
chooses its lens from the evidence each run; the catalogue is what it chooses from.

Operator decisions (2026-10-11): the scan and the selection follow a regimented scientific method about the work
itself, not its manner of fixing. Einstein's purpose is problem identification and then solution suggestion.
"Executable by AI" (not "AI fit") is a label on each suggested solution. A problem that AI cannot solve entirely is
still worth flagging and investigating, so the label never filters a problem out.

Agent decision (2026-10-11, yolo): research the method once as this RS task, not on every run. Why: the answer
rarely changes, and per-run research is the wasted compute Einstein exists to find. Alternatives: research on every
run (rejected: cost, and drift between runs); a hand-written method with no research (rejected: the operator asked
for an evidence-based configuration).

Agent decision (2026-10-11, yolo, at the operator's /unblock: "just handle it"): approved as is, ahead of NF-MV3GIZXE2PNQ. Why: nothing in it needs to change for the rows waiting on it.

Agent decision (2026-10-12, yolo): document the existing `ledger(backlogOf()).all` reader alongside
`list --json` to include archived tasks. Why: inspection proved that `list --json` returns open rows only;
the exported reader supplies the required repeat-check coverage without a runtime change. Alternatives:
add an archive CLI flag (outside this research task's scope); omit the archive (loses past dispositions).
The report records the corrected premise; the original acceptance criteria remain unchanged.
