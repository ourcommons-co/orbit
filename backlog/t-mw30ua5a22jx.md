---
id: T-MW30UA5A22JX
title: "Router baseline: record when a parent hands work to a child and when independent review is compelled"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
unblock: { kind: build, effort: easy }
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-when-should-a-parent-agent-hand-work-to-a-child.md", session: 1bad4e94-a63b-40ff-ac24-59cfbb7a4792 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: the baseline's Amendments has a section headed '2026-11-05: when a parent hands work to a child' stating the three tiers, the hidden seat, the outcome rule, the guidance and that no mid-session delegation is compelled; its substance is reviewed in the pull request, not proven by the check."
    check: { command: "grep -q '^### 2026-11-05: when a parent hands work to a child' docs/superpowers/specs/2026-11-02-model-routing-design.md", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The amendment names both departures: PH3C9DB0AD033D275CDCB2-S1-INDEPENDENT_REVIEW_GATED_BOUNDED (a compulsory seat on flagged work) and fix-before-landing (PH8E7DF347F89236ADEA99-S1-FIX_REVIEW_FINDINGS_BEFORE_LANDING, during hidden reporting)."
    check: { command: "F=docs/superpowers/specs/2026-11-02-model-routing-design.md; grep -q 'INDEPENDENT_REVIEW_GATED_BOUNDED' $F && grep -q 'FIX_REVIEW_FINDINGS_BEFORE_LANDING' $F", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-accurate
    text: "docs/plans/model-routing.md no longer has the 'Open design: when a parent should delegate' section; it links the amendment and lists this task's five siblings. Amendment item 7's open wording says it is settled by the new section."
    check: { command: "! grep -q '^## Open design: when a parent should delegate' docs/plans/model-routing.md && grep -q 'T-MW30UAPFFGWB' docs/plans/model-routing.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1ab4b-ad87-74d3-831b-ea48f70c7974, usage: { input: 59811, cache_read: 641664, output: 6412 }, context_pct: 29.5 }
---

The Router baseline's amendment item 7 and the delivery plan both leave "when should a parent delegate" to the
operator, to be recorded by a later amendment. This session settled it. Record the answer so its sibling tasks build
against the baseline. Source: the idea note in `origin`, which also holds the design-map and project-map evidence and
the Socrates critique.

The design to record:

- Forced hand-off protects independence; cost stays guidance. No delegation is compelled at a given moment mid-session.
- A routed child runs under the controller's decision (S14), and concurrent children are capped at launch.
- High and Medium changes get an automatic, independent, hidden, one-pass seat that holds nothing. At first it gathers
  evidence and prevents no defect; the amendment says so plainly.
- A tier moves to holding on outcome evidence, High first; the flip is an operator record.
- One guidance text for every model, delivered per harness.
- Severity tiers are review signals, kept separate from Router characterization and worker eligibility.

Operator decision (2026-11-05): forced hand-off exists mainly to protect independence: a separate seat where a parent should not judge its own work, enforced at a gate Orbit owns. Cost savings stay as guidance, judged from the launch log. Considered: cost or capacity as well, cost or capacity only, nothing compelled yet.

Operator decision (2026-11-05): the signal for extra oversight is the type of work, not the model that did it. Cheaper models may do basic work, trusting the Router to have given them easy work. Candidates regardless of model: certain code paths, certain types of change, the introduction of several dependencies, and a task that unblocks a number of other tasks. Stated as gut feel after asking for the design map to be consulted. Replaces the agent's recommendation of triggering on cheaper-model output.

Operator decision (2026-11-05): when a signal fires, the independent seat reports only at first; its verdict holds nothing. Considered and not chosen: must run with proof required to block (the agent's recommendation), any rejection routes to the operator, any rejection blocks. So no independent-seat enforcement exists until a later operator switch, and a flagged change can still land on CI alone in the meantime.

Operator decision (2026-11-05): keep type of work as the only signal. A new model gets no seat of its own for being new. Considered: an expiring seat for a harness-and-model pair's first units (the agent's recommendation, from CR-02-NEVER_ZERO_SUPERVISION), and showing a new model's outcomes separately with no seat.

Operator decision (2026-11-05): a signal moves from report-only to holding work on outcome evidence only, with no operator reading of reports: did a merged PR the seat flagged later need a repair? Considered: operator reads the first 10 reports against proposed limits (the agent's recommendation), operator judgement with no numbers, staying report-only for good.

Operator decision (2026-11-05): the seat's report stays hidden from the author until its signal holds work: stored against the PR and shown only in the report's totals. A flagged fault lands as it would today, so the seat protects nothing until then. Repair work must start recording defect links. Considered: shown to the author, randomly showing half.

Operator decision (2026-11-05): use three severity tiers in place of the flat signal list. High, control surfaces: guards, hooks, CI and gates, Router authority, acceptance checks changed in a task file, a test deleted. Medium, hard to undo or wide reach: migrations, install and update paths, defaults and contracts adopters depend on, a new package, a task with 3+ dependents. Routine: everything else, any model, CI and contract checks only. High and Medium get the hidden seat, and High is first to hold if outcomes support it. A task with 3+ `depends_on` is logged only. Considered: keeping `depends_on` as a Medium seat, two tiers only.

Operator decision (2026-11-05): keep every seat report hidden, with no exception. The amendment records that this departs from fix-before-landing during report-only, and a real guard hole could stay unseen until a repair. Considered: routing a High-tier finding with a reproduced failing test to the operator (the agent's recommendation), holding the PR on that trigger.

Operator decision (2026-11-05): after Socrates, build the High and Medium tiers together. Considered: High first with Medium parked (Socrates' suggestion and the agent's recommendation), guidance first only.

Agent decision (2026-11-05, yolo): the outcome rule compares later-repair rates between PRs the seat rejected and PRs it accepted in the same tier, with finding identifiers, instead of counting flagged PRs later repaired, so a reviewer that flags everything cannot qualify. Done under the operator's choice of outcome evidence with no reading, after Socrates; the operator was told. Alternatives: counting flagged PRs later repaired (rejected: a reviewer that flags everything would score well); operator reading the first 10 reports (rejected: the operator chose no reading).

Tests that prove it: the greps above, paired with tests/operator-docs.test.mjs where it pins these pages.
