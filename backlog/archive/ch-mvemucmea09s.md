---
id: CH-MVEMUCMEA09S
title: A committed suite-time ceiling fails a timing snapshot that grows the suite past its recorded margin
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - CH-MVEN9TDHONJA
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/fixtures/ci-timings.json carries ceilings set from the refreshed snapshot (CH-MVEN9TDHONJA): a serial-total ceiling and a per-file ceiling, each the snapshot value plus a margin whose derivation from observed run-to-run spread is recorded beside it. A new test reads the committed snapshot and fails, naming the file or the total, when the snapshot exceeds a ceiling or a ceiling changes without a recorded reason; table cases over scratch snapshots prove under-ceiling passes, total-over fails, one-file-over fails, a raised ceiling with no reason fails, and a malformed or missing ceiling block is reported, not skipped. The check reads committed numbers only, so it cannot flake on runner noise."
    check:
      command: node --test tests/ci-timings-budget.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Between refreshes, growth is reported, not enforced: a step on Ubuntu shard 1 (beside the existing isolated performance budgets) compares that run's CI_TIMING rows with the snapshot and writes each file or shard total over its margin to the job summary, and never fails the job or `ci-ok`. tests/ci-workflow.test.mjs pins the step, its non-failing form and that `ci-ok` does not need it."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's timing-snapshot section says the ceilings exist and what they govern (a refresh), how the margin is derived, when a refresh is due (the advisory report naming the same file or shard over its margin on two consecutive ordinary main-side runs, or any added or removed test file), that a refresh above a ceiling is a reviewed diff whose reason is recorded in the fixture and the pull request, and who may raise one."
    check:
      command: grep -q 'ceiling' docs/BATCH.md && grep -q 'ceiling' tests/ci-timings-budget.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Option F of docs/research/validation-after-optimisation-options-comparison.md, selected by
docs/plans/validation-delivery/next-steps/PLAN.md as a guard after A1 (CH-MVEMUCE0J54R) and the snapshot refresh
(CH-MVEN9TDHONJA). Nothing in the plan's chain waits on it.

**Why.** The Ubuntu suite grew from 650 s (14 October snapshot) to 1,098 s (17 October) with no rule to object, and
the landed-C3 per-file sums reach 1,344 s (docs/research/validation-after-optimisation.md, "Execution remains
dominant"). Nothing in Orbit budgets a test's or the suite's duration: tests/ci-workflow.test.mjs pins shard balance,
not a total.

**What it does and does not do** (narrowed after the plan's Socrates critique). The failing check governs refreshes:
a refresh that crosses a ceiling becomes a reviewed decision with a recorded reason. It cannot fail the pull request
that makes a test slower while the snapshot is unchanged; between refreshes the advisory report makes growth visible
and the documented trigger says when a refresh is due. It saves no minutes by itself.

**Order.** BF-MVEMUCI6SKGA also edits .github/workflows/test.yml and tests/ci-workflow.test.mjs: do not run the two
in parallel; whichever lands second integrates the other first.

**Margin.** Calibrate from the observed spread, not a round number: within landed C3 the Ubuntu per-file sums span
976 to 1,344 s across ordinary runs (SOCRATES-S2 preliminary disposition: "calibrate F from the relevant observed
distribution"). A margin below the runner's noise would make the advisory report noisy, never the gate.

## Tests that prove it

- Table cases over scratch snapshots for each rule in AC1, including the malformed-block failure mode.
- The real committed snapshot passes its own ceilings.
- A workflow pin that the advisory step cannot fail the job.

Agent decision (2026-10-19, yolo): an agent may raise a ceiling only in a reviewed diff that records the reason and the measured snapshot in the fixture and the pull request; it does not route to the operator. Why: the operator delegated suite-shape decisions as technical on 2026-10-18, and F's purpose is to make the cost visible where it is recorded. Alternatives: every raise routes to the operator (rejected: adds an operator wait to a technical change, and the operator can still tighten this by a decision line before dispatch); an advisory-only report with no failing check (rejected: that is the state that let the suite grow unnoticed).
Agent decision (2026-10-19, yolo): narrow F to governing refreshes and add a non-failing advisory report with a documented refresh trigger, after the plan's Socrates critique found that a committed-numbers check cannot catch growth in the pull request that causes it. Why: a failing live-timing check would flake on runner noise, while the committed check stays deterministic and the advisory makes between-refresh growth visible. Alternatives: fail pull requests on live per-file timings (rejected: the 976 to 1,344 s spread across ordinary runs would make it a flake); keep the original wording (rejected: it promised a control the design cannot deliver).

Agent decision (2026-10-19, yolo): use the landed-C3 proportional range (1344.3−976.4)/976.4, about 37.68%, for each initial ceiling and the advisory margin, with the measured source and a fresh reason required for changes. Why: it covers the relevant observed envelope without inventing per-file variance and remains deterministic. Alternatives: a round 10% margin (rejected: below the observed spread); add 367.9 seconds to every file (rejected: hides proportionally large regressions in small files).
Agent decision (2026-10-19, yolo): report the current Ubuntu shard 1 selection from its local CI_TIMING rows and explicitly document that coverage. Why: the requested step runs on shard 1, which cannot read sibling runners' unfinished logs, and the full committed snapshot remains gated. Alternatives: add an aggregate artifact-download job (rejected: adds another workflow dependency and orchestration outside this step's scope); query unfinished sibling logs from shard 1 (rejected: incomplete evidence and extra API permission cannot reliably cover the run).


## Validation

- AC1: `node --test tests/ci-timings-budget.test.mjs tests/ci-workflow.test.mjs` passed, 84 tests, exit 0.
- AC2: `node --test tests/ci-workflow.test.mjs` passed, 44 tests, exit 0, including extracted workflow ShellCheck.
- AC3: both required ceiling grep checks passed, exit 0.
- AC4: one `orbit load run --priority side -- npm test` invocation passed, exit 0: 2,463 tests across 106 files,
  zero failures or skips, runner duration 715.615 seconds.
- Independent review found a history bypass: a later source/duration-only edit could hide a prior ceiling raise
  retaining the old reason. A regression reproduced the failure before the fix. The check now validates the
  ceiling-introducing revision separately from current measurements; working/committed masking and legitimate
  later refreshes are covered. No other actionable findings remained.

## Found work

CH-MVF6ODMFXRV3 — Refresh CI timings after the ceiling guard adds a test file. This new test triggers the added-file
refresh rule; the follow-up uses an ordinary successful hosted run and is included in this pull request.

Lesson: none. The history invariant is tested and the stable refresh process is documented.
