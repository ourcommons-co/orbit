---
id: T-MW4MLLYXYY77
title: Activate planner selection after executable-plan acceptance
type: T
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW4MLLC07S2F
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "The selected plan controls the order a drain launches in, behind a mode the project sets; with the mode off the drain launches as today. The test 'the selected plan controls the drain launch order' in tests/plan-select.test.mjs proves both."
    check:
      command: "grep -q 'the selected plan controls the drain launch order' tests/plan-select.test.mjs && node --test tests/plan-select.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "A proposer outage, a NOPLAN verdict or a LIMIT leaves the deterministic launch order in force, and a replay of the same inputs gives the same order. The test 'a proposer outage, NOPLAN or LIMIT leaves the deterministic launch order' in tests/plan-select.test.mjs proves it."
    check:
      command: "grep -q 'a proposer outage, NOPLAN or LIMIT leaves the deterministic launch order' tests/plan-select.test.mjs && node --test tests/plan-select.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: docs-updated
    text: "docs/DRAIN.md no longer calls the compiled order shadow only and says what the mode does and how to turn it off; docs/CONFIG.md documents the key; docs/plans/target-rollout.md records the evidence; changelog.d/t-mw4mllyxyy77.md says what the next orbit update changes."
    check:
      command: "! grep -q 'It is shadow only' docs/DRAIN.md && test -f changelog.d/t-mw4mllyxyy77.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/plan_select.mjs }
    - { kind: path, ref: ops/plan_compile.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: doc, ref: docs/DRAIN.md }
  outputs:
    - { kind: path, ref: ops/drain.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/plan-select.test.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC3] }
  effects:
    writes: [ops/drain.mjs, ops/plan_select.mjs, ops/plan_compile.mjs, plugin/lib/config.mjs, tests/plan-select.test.mjs, docs/DRAIN.md, docs/CONFIG.md, docs/plans/target-rollout.md, changelog.d/t-mw4mllyxyy77.md]
    changes: [config-schema, run-log, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

This task stays DEFERRED: the review changes no status, and the operator moves it to TODO when its trigger
holds. The trigger below is unchanged, word for word. The task had no kind and no criteria; it now has both, and
a spec block.

Where things stand: the compiler and the selector run in shadow only. ops/drain.mjs says of the compiled order
"No launch reads them" and prints "shadow: launches nothing differently", and docs/DRAIN.md says "It is shadow
only". No config key switches it on; the mode AC1 names is new, and the task chooses and documents the key.

The trigger's clauses, as far as the code shows: dependencies and ORDER, NOPLAN and LIMIT are covered in shadow;
write locks and budgets partly; route capabilities at harness level only; invalidations and proposers are not
built; control of the launch order, the point of the task, is not met. Rows for invalidation have no task that
produces them, so the trigger's "invalidations" clause may need its own work before this can be moved to TODO.

One thing has changed since this was written: most unattended work is now launched by Morse, which schedules by
its own order and never runs a drain. This task changes a drain's order only; whether Morse's schedule should read
the selected plan too is a separate decision.

All three checks fail today. plugin/lib/config.mjs is on the Router's medium severity list: `consequence: high`.
Points: 5. Files this task creates: changelog.d/t-mw4mllyxyy77.md.

Trigger (operator rollout decision, 2026-11-09): The compiler and selector control drain launch order; contracts cover dependencies, exact route capabilities, invalidations, budgets, write locks, ORDER/NOPLAN/LIMIT, deterministic replay and proposer outage.

No calendar delay or minimum production sample blocks activation. Use contract tests, available historical replay,
fault injection and bounded native integration. Keep research measurements as post-activation evaluation goals;
never label missing evidence as passing. Track implementation, functional verification, effective enablement and
operational observation separately in [the rollout checklist](../docs/plans/target-rollout.md).

Original evaluation goal (preserved, no longer an activation prerequisite):

Trigger: on 20 past drains the selector beats the historical order on ≥60% and its probability is within ±15 pp of realised. §9 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).
