---
id: BF-MVGE7S0GG0PX
title: The CI evidence collector counts a run its own pull request cancelled as an ordinary first-attempt failure
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/helpers/ci-evidence.mjs leaves out of the ten-run window a run whose test jobs were cancelled because the same pull request published again (every executed job concluded `cancelled`, or the run's conclusion is `cancelled`), and still lists it under that pull request's full publications. A fixture built from run 39369271316 (#458's first publication, cancelled by its second; shown as `failure`, 114 s) proves it is excluded from the window and from p50/p90, while a run with a real red test job stays in."
    check:
      command: node --test tests/ci-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found reading program 2026-10-20-1's stage report (2026-10-20): the collector's ten-run table listed run
39369271316 for PR #458 as `failure` at 114 s. That run was cancelled by #458's second publication; every job was
cancelled, nothing failed. It took a window slot from an ordinary run and would skew p50 and p90 low. The stage
report's author noted it by hand.

## Tests that prove it

- The cancelled-by-republication fixture: excluded from the window, kept in the PR's publications.
- A real red: kept.

## Cause

Reproduced first: `node --test tests/ci-evidence.test.mjs` on the parent commit (02a96be) with the new R1 tests failed
two of them. The window was `[39369371794, 39369271316, 39280507122, ...]`, and run 39369271316 alone gave a 114 s
`failure` sample. The live jobs API for 39369271316 shows run `conclusion: cancelled`, `scope` success, all four
test jobs `cancelled` (each started, then stopped mid functional step), and `ci-ok` `failure` because its needs
were cancelled.

Hypothesis (confirmed): `ordinary()` in tests/helpers/ci-evidence.mjs accepted a run when every test job was
`active` (started and not skipped). A cancelled job has `started_at` and a conclusion other than `skipped`, so it
passed, and nothing looked at the run's conclusion. It would have been refuted if a test job had concluded
`failure`; none did.

Fix: `ordinary()` also rejects a run with no `failure` test job when every test job concluded `cancelled`, or when
a one-attempt run concluded `cancelled`. The run's conclusion belongs to its latest attempt, so a red first attempt
whose re-run was cancelled stays in. `fetchEvidence` uses the same `ordinary()`, so the live collector skips the run
during window selection, and it comes back only through the branch-history fetch, under the PR's publications. With
the fix all 13 tests pass, including the real-red, mixed-shard and cancelled-retry cases.

Siblings: none. docs/research/gate-reachability.collect.mjs reads only run ids it is given (it picks no window), and
chain/base-verdict.mjs already treats a cancelled run as `unknown`.

Agent decision (2026-10-21, yolo): exclude a run on the AC's cancellation signals (all test jobs cancelled, or a one-attempt run cancelled) unless a test job failed, without proving that a later publication of the same PR exists. Why: the AC defines the condition this way, and a run cancelled by hand has no verdict either. Alternatives: require a later run of the same PR in the records (rejected: in fetchEvidence selection runs before the branch history is read, so this adds a lookup to cover a case the AC leaves out); exclude on run.conclusion alone (rejected: it hides a real red test shard cancelled alongside the others, and a first-attempt red whose re-run was cancelled).
