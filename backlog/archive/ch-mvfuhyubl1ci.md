---
id: CH-MVFUHYUBL1CI
title: Print the macOS runner's availableParallelism and Node's default test concurrency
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
    text: "The macOS functional step prints one line with the runner's os.availableParallelism() and the test concurrency Node uses there (its documented default, availableParallelism() - 1, unless a flag is set), the way each Ubuntu shard's CI_SHARD line prints parallelism. A tests/ci-workflow.test.mjs case pins the line. The macOS suite's files and flags are otherwise unchanged; raising --test-concurrency is out of scope."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-20-2-ci-levers-0-1, unit: 4, model: gpt-6.1-sol, pr: 480, cycle_minutes: 13, ci_attempts: 1, first_pass: true }
---

Found by the cross-model critique of RS-MVEMUCQO4FEG's gate study (docs/research/gate-reachability.critique-fable.md,
finding 9). On #441 the macOS job's per-file durations summed to 1,265.8 s over a 376.8 s functional step (overlap
about 3.4) on macos-26-arm64. That implies Node runs four or more files at once there, or that the reporter's
durations include queue time. Whether macOS is CPU-bound (then only a larger runner or less work helps) or
concurrency-limited (then raising `--test-concurrency` there is a cheap lever) hinges on this one number, which
nothing prints today. It distinguishes the two readings of the 3.4 overlap (if the core count is four or fewer, the
reporter's durations include queue time); it does not by itself show CPU saturation.

Depends on CH-MVFUHYDFAKQ8 only because both edit the macOS functional step.

## Tests that prove it

- A workflow pin on the printed line.
