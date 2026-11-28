---
id: T-MVUG9Z1SU8AG
title: Localise the shared menu reader exit check failing under file-level test load
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Localise the shared menu reader exit failure with process-state and timing evidence. Retain a named controlled-delay regression that fails on the parent and passes after the minimal supported fix, or record a deterministic refutation. Distinguish live owned readers from exited or reused PIDs and retain the requirement that readers stop when their owner exits; do not merely widen the five-second wait."
    check:
      command: "rg -q 'shared menu readers exit under controlled' tests/ops-ui.test.mjs && node --test --test-name-pattern='shared menu readers exit under controlled' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "A named failure-mode case rejects a genuinely surviving owned reader and an unreadable process query with useful identity/state/timing diagnostics. Keep fixture-owned cleanup and an unrelated-process sentinel; run the whole Ops UI test file locally after the fix."
    check:
      command: "rg -q 'shared menu readers exit diagnostics' tests/ops-ui.test.mjs && node --test --test-name-pattern='shared menu readers exit diagnostics' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes on the final PR head, evidenced by required ci-ok."
    check:
      command: npm test
      expected_exit: 0
---

Found while validating BF-MVTHB30KYNOC on base
`a63b56c723b9f2b3386fed8b378fe4bdf84e8449`. The full command
`node --test tests/ops-menu-pty-teardown.test.mjs tests/ops-ui.test.mjs` reported
`shared menu readers exit when the owning shell disappears without cache teardown`
failing after 6134.077 ms. An immediate isolated run with
`node --test --test-name-pattern='^shared menu readers exit when' tests/ops-ui.test.mjs`
passed in 2767.710 ms. This is an observed intermittent failure, not a proven
production leak. The whole-file run overlapped a separate generality scan;
contention is a candidate to reproduce, not a diagnosed cause.

The complete first run exited 1: 258 passed, one failed, zero skipped, in
896.585 s. Exact failure at `tests/ops-ui.test.mjs:1029:10`:
`AssertionError [ERR_ASSERTION]: both the FIFO publisher and the chain reader stop after their owner exits`
(`actual: false`, `expected: true`). No reader identity or state was included.

The unchanged test at `tests/ops-ui.test.mjs:1021-1029` uses `zshFixture`, starts
`_ops_cache_start`, reads `_OPS_STATER` and `_OPS_CHAINER`, then polls
`process.kill(pid, 0)` for up to five seconds. It does not use the menu PTY helper
changed by BF-MVTHB30KYNOC. Capture each reader's PID, process state, ownership and
exit timeline on failure before choosing between a fixture probe, readiness or
production lifecycle fix. The current boolean failure cannot distinguish them.

No matching task was found by searching backlog and archive for the test name,
shared menu readers, publisher exit and owner disappearance. Related:
BF-MVTHB30KYNOC (different PTY clock), BF-MVOOB8PGIOLP (PTY ownership); neither
must land first.

## How

Follow the bugfix template: reproduce on the unchanged parent, localise to a
file/line and state one confirming/refuting hypothesis before changing code.
Consult the routed design map, make the smallest evidenced fix, retain the
regression and failure control, run affected files and the whole Ops UI file,
and search siblings without expanding scope. Keep suite-green pending for CI.

## Tests that prove it

- A named `shared menu readers exit under controlled ...` case with deterministic
  delay or process-state injection tied to the observed cause and parent-red evidence.
- A named `shared menu readers exit diagnostics ...` negative control for a live
  owned survivor and failed process inspection; preserve cleanup and a foreign sentinel.
- Existing shared menu reader, publisher and complete Ops UI cases locally.

The two named-check commands deliberately require their case names to exist;
an empty Node name filter must not count as reproduction or completion.

Additional observation (2026-10-30, T-MVUNJDC73X7B): on base
`40e8aa5386824d925c7e5f383244aa1ac7f4a5a8`, the unchanged owner-exit case failed
after 5779.235 ms during
`node --test tests/backlog-lint.test.mjs tests/ops-brainstorm.test.mjs tests/ops-ui.test.mjs tests/review-inventory.test.mjs tests/seedling-land.test.mjs tests/static-safety.test.mjs`.
The isolated recheck
`node --test --test-name-pattern='^shared menu readers exit when' tests/ops-ui.test.mjs`
passed in 5303.494 ms (5893.966 ms total). No menu reader or UI code changed in that
unit. This is further local intermittent evidence, not a diagnosed production leak
or a new CI-red observation; retain this existing task instead of minting a duplicate.

## Resolution with T-MVUHPQAMV2SE (2026-10-30)

This is the same `tests/ops-ui.test.mjs` owner-exit assertion. The controlled
reaping test in T-MVUHPQAMV2SE records the real FIFO and chain readers live before
owner exit, then holds their reap: both become owned zombies while signal-0
continues succeeding. The original five-second wait fails on that boundary.
The fix uses tri-state process inspection and the fixture group/UID, accepts
ended zombies, rejects live owned readers and unreadable ownership, and leaves
an unrelated sentinel alive. This proves a fixture probe defect; the historical
uninstrumented failures cannot prove which process state they observed.

Named checks `shared menu readers exit under controlled` and
`shared menu readers exit diagnostics` are included in that task's PR. See its
body for parent-red commands, measurements, design-map consultation and final
validation. Proposed closure is conditional on the final required ci-ok.

Local validation: the two exact named commands passed (1 and 2 tests); the whole
Ops UI file ran as part of the 323-test affected run, all passing without skips
in 690.451 s. AC1/AC2 are marked; suite-green remains unset locally and is to be
evidenced by the PR's required ci-ok, with T-MVUHPQAMV2SE.
