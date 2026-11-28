---
id: BF-MVU7K3OASDD2
title: Gate the LOAD pending-salvage fixture on the driver acknowledgement
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The LOAD pending-salvage test holds its first reload until the PTY driver acknowledges its pending key. A named regression delaying that key two seconds fails on the parent and passes after the fix, with exactly one salvage after publication. A missing acknowledgement fails with its filename within a bounded wait."
    check:
      command: "node --test --test-name-pattern='remaining producer: LOAD|LOAD salvage readiness' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b3c-80b1-7ec0-8460-503d6e512fff, usage: { input: 77891, cache_read: 1970944, output: 11589 } }
---

Found during T-MVTSY2QFM8L2's sibling search. In `tests/ops-ui.test.mjs`,
`remainingRefreshPicker` writes `reload-started`, then waits `reloadDelayMs`
(400 ms normally, 1000 ms with salvage). The test named
`remaining producer: LOAD enables salvage after the pending refresh publishes and resumes polling`
sends its first `s` after that marker. If the driver is descheduled past the sleep,
the key can arrive after publication and trigger an extra salvage. The 400 ms
default sits below the no-clock-coordination rule's literal threshold.

## How

Reproduce before changing the fixture: delay the pending `s` two seconds using
the PTY driver's `delayMs` option and assert only the post-publication `s` salvages.
Record the parent failure and a root-cause hypothesis, then consult the routed
design map. Reuse the sibling driver's `sentFile` acknowledgement and a bounded
fixture wait for keys that target `pane.started`. Keep production polling and
publication deadlines unchanged. Check the LOAD controlled-scheduling cases and
existing `holdFirstReload` cancellation cases. Search nearby callers for the same
coordination pattern and record the confirmed cause.

## Tests that prove it

- A named delayed-driver case retains the expected generation/salvage trace with
  the pending key held two seconds; show that it fails on the parent.
- Suppress the acknowledgement and assert an explicit missing-file diagnostic,
  with no publication or salvage silently released by the timeout.
- Run the affected LOAD cases and the no-clock-coordination guard locally;
  use the final PR head's ci-ok for suite-green evidence.

## Reproduction and hypothesis

Parent: `fd143fb2b0e5ce8b598b2cc379d21b0aa388b866`. Before adding any wait,
added a named two-second `delayMs` case and passive `sentFile`/trace observations.
Command: `node --test --test-name-pattern='remaining producer: LOAD enables salvage.*pending driver held two seconds' tests/ops-ui.test.mjs`.
Result: exit 1; `picker left raw mode before input`. The trace shows generation 1
completing with `pendingKeysSent: false` (808 ms after reload start), before the
two-second pending key was sent. A preliminary count-only regression passed:
the late pending key can salvage and the intended ready key can be ignored,
leaving the same count. The retained regression also checks acknowledgement at
generation 1 completion so that outcome cannot pass.

Hypothesis (before fixing): the `reload-started` marker in
`tests/ops-ui.test.mjs:3421` and the following fixed `reloadDelayMs` pause do not
order driver input before publication. A descheduled driver sends its pending
`s` after load has rebound salvage, which can enter salvage's cooked-terminal
execution before the next driver input. Waiting for every pending key's
`sentFile` before the first reload continues should restore the intended order.
Confirmation: the delayed case passes with generation 1 completing only after
acknowledgement and exactly one subsequent salvage; suppressing acknowledgement
fails explicitly without completing a reload or salvaging. A continued early
publication or extra salvage would refute the hypothesis.

## Confirmed cause and change

The passive trace confirms that a fixed producer sleep never guaranteed pending
input delivery. `remainingRefreshPicker.run` now publishes the full list of
expected `sentFile` acknowledgements before startup, and the preload polls for
them with a five-second deadline before continuing a reload. Expiry records the
missing filenames and throws; the wrapper preserves that diagnostic even when
the PTY deadline also expires. `holdFirstReload` still waits for cancellation
after delivery. Production code, polling intervals and publication deadlines
are unchanged; deliberate producer latency still exercises real timer behavior.

The delayed regression and missing-acknowledgement control both passed after the
fix (three targeted cases, exit 0). The delayed case checks the original event
trace, salvage only at generation 1, and acknowledgement before generation 1
completion. The negative control verifies only initial publication, delivery of
the pending key, no subsequent action, and no completed reload or salvage.

Sibling search: `rg -n 'afterFile:' tests` and inspection of the nearby refresh
helpers found the LOAD controlled-scheduling pending salvage using this same
helper (covered by the fix), plus TOKENS/LOAD cancellation cases whose explicit
hold must remain. WORKTREES already gates its pending keys; its pending timer
case is cancelled by production. MERGE QUEUE's delay exercises a producer that
outlasts polling and has no pending-window key. No additional same-pattern work
was found outside this scope.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations

Queries: project: "what broke when ops-ui pending reload fixtures used sleeps instead of driver acknowledgements"; testing-and-verification: "Prefer driver acknowledgements over fixed sleeps when testing input during a pending asynchronous refresh"; code-design-and-refactoring: "Prefer reusing an existing fixture handshake over changing production polling when fixing a scheduling race in tests"; reliability-and-operations: "Prefer bounded acknowledgement waits that fail with missing filenames over releasing pending work on timeout". All CLI searches used `--hybrid --rerank` and the supplied session ID; four fitting entries read, at most two per domain.

- PHC2C97534AF5934D6FD7C-S1-OPS_UI_PTY_FLAKE_UNDER_LOAD: applied: controlled driver delay and passive publication trace localize the fixture race without widening production budgets.
- SEAG-14-SPEED_UP_LARGE_TESTS: applied: pending-key ordering uses acknowledgement polling; deliberate latency remains for tests of timer behavior.
- POSD-17-WHEN_IN_ROME: applied: reuse the sibling PTY driver's `sentFile` and the existing bounded-wait/error-file pattern.
- SDAE-22-SPECIFY_RETRY_RULES: applied: read-only file polling has a five-second deadline and an explicit missing-filename terminal failure.

## Agent decisions

Agent decision (2026-10-30, yolo): retain passive acknowledgement state in the regression trace and gate pending keys with the existing sibling protocol. Why: a salvage count alone can pass with the wrong key running the action, while an explicit gate fixes ordering without changing production. Alternatives: lengthen the sleep (rejected: still depends on scheduling); rely only on the salvage count (rejected: the parent passed that weaker check).

Lesson: none. The violated ordering invariant is captured by the regression and
failure-mode test.

## Local validation

- AC1: the prescribed LOAD check passed, 15 tests, exit 0.
- `node --test tests/no-clock-coordination.test.mjs`: 9 tests passed, exit 0.
- AC2 remains pending the final PR head's `ci-ok` evidence. Closure is proposed
  conditional on green CI and merge; no local suite-green mark is set.
