---
id: T-MW1M7LEIMIZ5
title: Study same-session continuation against relaunch from a handover in the chain run logs
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-investigate-adapting-programs-or-retiring-in-fav.md", session: bf035935-94f4-4ba5-b7d8-e20a5800b28d }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/handover-continuation.md has Method, Findings and Recommendations sections; its substance is reviewed in the pull request, not proven by the check. Method names every run folder read (by run id, never by a home path), states that `cost_usd` on a chain run's `unit-end` and `agent-usage` is cumulative for the worker session and that per-unit cost is the delta between consecutive units of one session, and gives the rule for pairing a `context` reading with the handover it preceded. Findings report, for continued and fresh-session units separately: per-unit cost, work and landing minutes, context pct at handover, cache read share, and ci_attempts, each with its sample size; a measure the logs cannot supply says `unknown`, never 0."
    check:
      command: "test -f docs/research/handover-continuation.md && grep -q '^## Method' docs/research/handover-continuation.md && grep -q '^## Findings' docs/research/handover-continuation.md && grep -q '^## Recommendations' docs/research/handover-continuation.md && grep -qi 'cumulative' docs/research/handover-continuation.md && grep -q 'unit-end' chain/run.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Recommendations say, for the drain loop (T-MW1M7LR0RHTS) and for chain briefs, when a worker should continue its session into the next task and when it should relaunch from a handover file, each recommendation tied to a Findings row; anything the data cannot settle is marked **proposed** with the experiment that would settle it. The doc names no project, person or home folder (tests/scan.test.mjs)."
    check:
      command: "grep -q 'T-MW1M7LR0RHTS' docs/research/handover-continuation.md && grep -q 'proposed' docs/research/handover-continuation.md && node --test tests/scan.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "The Findings say that unit `ci_attempts` since #727 sum every non-cancelled branch run rather than the contract's definition (T-MW1G3UHXXI25), so that measure is read with that caveat."
    check:
      command: "grep -q 'T-MW1G3UHXXI25' docs/research/handover-continuation.md"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 10.065455, session: 422a09aa-69e5-4f35-a9f6-3a02088011ff, usage: { input: 70, cache_creation: 242971, cache_read: 5718140, output: 75516 }, context_pct: 24.4 }
---

A research note, docs only, on what the chain run logs already say about reusing one worker session across
units against relaunching a fresh session from a handover file. The drain loop (T-MW1M7LR0RHTS) dispatches one
fresh headless agent per task; this study says whether that is the right default and what the handover protocol
(chain/briefs/AGENT.md section 5, docs/BATCH.md section 6) taught that the drain's brief should keep.

Where the data is, on the machine that ran the programs: `<main checkout>/.orbit/chain/<run>/log.jsonl` (events
`agent-launched`, `unit-start`, `context` with `pct`, `handover-written`, `handover-ready`, `agent-usage` with
`usage` and `cost_usd`, `pr-opened`, `unit-end` with `cost_usd` and `ci_attempts`) and the settled metrics in
`batches/<program>/REPORT.md` (`cycle_time`, `cache_rate`, `first_pass_share`). Program 2026-10-27-1's ops-fixes run
is the clearest case: one session carried units 3 to 8. Its logged `cost_usd` is cumulative (5.2, 9.2, 12.8, 16.3,
23.7, 30.3 USD); the per-unit deltas (5.3, 3.9, 3.7, 3.5, 7.4, 6.5 USD) sit in the same range as the program's
fresh-session units (3.4 to 9.8 USD). The brainstorm first read the running total as a cost climb and withdrew that
after Socrates: the question is open, which is why it is a study and not a fix.

Questions to answer: does continuation change per-unit cost, work time or landing time; how full is the context
at handover and does fullness predict the next unit's cost or ci_attempts; what share of input is cache read in
each mode; what does a handover file carry that a task brief does not, and which of it the next unit used.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): examine boundary sessions before deciding their fate, for what they teach about handover protocol, resource caching, context transfer and context-window caps being reached and worked around. "Not saying what programs use is ideal, and could be improved for sure, but might be worth preserving."
- Operator decision (2026-11-04): keep spend and time logs, along with reports and metrics, to inform Einstein, ongoing learning and meta-harness work. Keep the evidence; do not assume hard caps survive: "Often the caps are arbitrary and disrupt work for no good reason."

Tests that prove it: the docs kind's greps above, paired with `grep -q 'unit-end' chain/run.mjs` so the field the
Method describes exists; tests/scan.test.mjs guards generality. The collection commands may be scratch scripts, as
docs/research/delivery-baseline.md's were; the Method must let a reader recompute every figure from the logs.

Agent decision (2026-11-05, yolo): carry the p15-drain plan's added terms into this task's criteria for manual dispatch. Why: program 2026-11-04-1 ended on its wall clock before this stage started, and the operator chose to dispatch the remaining tasks by hand, so a dispatched agent reads this file and not the plan. Alternatives: point the task at batches/p15-drain/PLAN.md (rejected: a prose pointer has no check and is easy to miss); start a new program for two tasks (rejected: the operator chose dispatch).

Agent decision (2026-11-05, yolo): read the worker sessions' own transcripts beside the chain run logs, for request counts, per-request input size, refusals and whether handover text reached the successor, and mark every such figure "(transcript)". Why: the logs give tokens and cost per unit but not how many requests made them or what a successor did with a handover, and the transcripts' token sums equal the logs' for 36 of 38 units, so the two sources agree. Alternatives: logs only (rejected: "which of it the next unit used" would be `unknown` and the cost difference would have no mechanism); commit a per-unit data file from both sources (rejected: the task is docs only and the rules in Method recompute every figure).

Agent decision (2026-11-05, yolo): mint no found work. Why: the one defect the handovers kept reporting, `gh pr merge --auto` refused before the required check reports, is already T-MW2ALA3B5DYA, and the brief changes this note recommends are for T-MW1M7LR0RHTS to take or decline under its AC10. Alternatives: mint a task per recommendation (rejected: eight of the twelve are marked proposed and the operator has not chosen between programs and the drain); mint one task for the brief's friction lines (rejected: the drain task's own brief is where that line would go, so it would duplicate that task's scope).
