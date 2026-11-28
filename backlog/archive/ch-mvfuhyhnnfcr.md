---
id: CH-MVFUHYHNNFCR
title: Weight Ubuntu shard 1's fixed step overhead in the shard partition
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on:
  - CH-MVFUHYDFAKQ8
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "tests/helpers/ci-shard.mjs's partition starts shard 1 with a recorded fixed overhead (the seconds its named steps take outside the functional step: the acceptance audit and the performance budgets, and scan/adopt/propagation if CH-MVFUHYDFAKQ8 keeps them as steps), taken from ordinary runs and recorded beside the timing snapshot with its source runs, so the greedy placement gives shard 1 correspondingly less functional work. Every current test file is still placed exactly once, and tests/ci-workflow.test.mjs's partition and balance cases pass, with a new case showing shard 1 receives less predicted functional time by that overhead."
    check:
      command: node --test tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-2-ci-levers-0-1, unit: 3, model: gpt-6.1-sol, pr: 479, cycle_minutes: 17, ci_attempts: 1, first_pass: true }
---

Found by the cross-model critique of RS-MVEMUCQO4FEG's gate study (docs/research/gate-reachability.critique-fable.md,
finding 1). Shard 1 spends 57 to 124 s outside its functional step (#441 63, #442 65, #444 124, #445 64, run
39334954226 71) against 20 to 31 s on shards 2 and 3, yet the partition gives every shard an equal functional
share (284.7 s predicted each for `post-F-timings-39255978401`). So shard 1 is the designed Ubuntu bound, and it
bounded ci-ok outright in run 39334954226 (ended 12 s after macOS).

Depends on CH-MVFUHYDFAKQ8, which changes shard 1's named steps and so the overhead to weight. Expected effect (the
critique's estimate): 15 to 25 s off the Ubuntu bound.

## Tests that prove it

- A partition case with a shard-1 offset: shard 1's predicted functional total is lower by about the offset, and
  every file is placed once.
- Existing partition and balance cases unchanged.

Agent decision (2026-10-20, yolo): Seed shard 1 with the 78 s sum of all shard-only named steps in unit 2's ordinary PR run 39418033060, job 118611813253, recorded as one observation in a separate shard1_overhead snapshot key; keep duration_ms functional-only and print overhead and combined prediction separately. Why: this measures the post-dependency layout, includes the audit upload, and preserves existing timing consumers and per-file refresh data. Alternatives: use older multi-run overheads (rejected: they measure the prior step layout); use the whole job-minus-functional duration (rejected: that includes shared setup and teardown which do not belong solely to shard 1).
