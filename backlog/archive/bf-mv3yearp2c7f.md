---
id: BF-MV3YEARP2C7F
title: Reproduce and fix intermittent Codex watcher fixture readiness timeout
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-4, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A controlled reproduction identifies why watcher readiness can exceed the fixture's bound before a rollout is written; a regression test fails before the fix and passes afterward without weakening expected title/state behavior. The final ops-ui test file passes ten consecutive runs, and sibling watcher fixtures are checked for the same startup assumption.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-13-1-fixtures-0-3, unit: 3, model: gpt-6.1-sol, pr: 284, cycle_minutes: 63, ci_attempts: 2, first_pass: false }
---

On unit 3 merged head 5a07246, npm test failed the ops-ui Codex live-tab test at waitForReady (tests/ops-ui.test.mjs:383): the ready file was absent after 100 sleeps of 30 ms, with empty watcher stderr. Full suite: 1393 passed, 1 failed, 406883 ms. Isolated recheck passed in 1599 ms; two earlier full local suites and macOS PR CI passed. The previous task BF-MV3PAEWTUNU6 synchronized rollout writes after readiness, but this failure happens before any rollout is written. Investigate startup timing and fixture process lifecycle; do not treat it as the previously fixed stale-rollout race.

## Investigation (unit 3)

Root-cause hypothesis: the fixture conflates a loaded child starting Node (and the fake focused-terminal subprocess) with a three-second readiness bound. `ops/tab_status.mjs:341` captures `since` before `watch` calls `focusedTerminal` at :254; the fake osascript then writes the marker. A healthy child delayed before module execution produces no stderr and no marker by the 100 × 30 ms limit at `tests/ops-ui.test.mjs:382`, even though no rollout has been written. A controlled four-second startup should reproduce this exact assertion and should later reach readiness and all original title states if startup has a separate bounded budget; an early process exit would refute the healthy-delay explanation.

Before-fix reproduction on c9b7fbf: `OPS_UI_TEST_WATCHER_START_DELAY_MS=4000 node --test --test-name-pattern="a Codex tab follows its rollout" tests/ops-ui.test.mjs` failed at waitForReady in 3199 ms, marker absent, stderr empty. The sibling `tests/ops-codex.test.mjs:138` has the same assumption with 150 × 30 ms; Claude title waits and the Codex first-title race remain the separately assigned unit 4 work.

Agent decision (2026-10-14, yolo): share a bounded 15-second readiness wait across the two Codex watcher fixtures, with early-exit and live-timeout diagnostics. Why: startup needs its own budget under suite load, and the marker must still precede rollout creation. Alternatives: extend title waits (rejected: weakens a different contract and belongs to unit 4); replace readiness with a fixed startup sleep (rejected: remains a race and wastes time on fast starts).

The named `R3: Codex watcher readiness tolerates delayed startup before writing its rollout` case injects four seconds into Node startup and reuses every original terminal/state assertion. Before the fix it failed at readiness after 3203 ms with empty stderr. After the fix it passed all four title transitions; readiness does not publish a rollout or relax title waits. The sibling `tests/ops-codex.test.mjs` now uses the same startup wait; with `OPS_UI_TEST_WATCHER_START_DELAY_MS=6000`, all 11 tests passed. No runtime code changes are needed. The sibling first-title waits and Claude startup/title behavior remain for unit 4; the search found no other marker-based watcher startup waits.

Real-child failure-path tests fail with the former polling implementation and pass with the new helper: an exit with code 7 reports its stderr immediately, and a live child without a marker fails at the explicit deadline. The watcher subprocess had no error in the controlled delayed-start reproduction: after the extended readiness wait it reaches all expected states and exits normally, confirming insufficient fixture startup allowance rather than a rollout timestamp or process-exit failure.

Verification environment: the first full ops-ui run inherited `NO_COLOR=1`: 76/87 passed, including both Codex cases; 11 failures were color/style/gutter/spinner/YOLO assertions already covered by BF-MV5ALKJGR946 (unit 10). Verification below explicitly unsets NO_COLOR to exercise their expected colored environment; those fixtures are not changed in unit 3. Review found no blockers, and its coverage suggestion was applied: the early-exit test now checks both a child exiting during polling and an already-exited child.

AC1 verification: ten consecutive final `node --test tests/ops-ui.test.mjs` runs with NO_COLOR unset passed 87/87 each (87.3–89.2 seconds per run), including the four-second delayed-start regression and all original title checks. Scan and review-inventory checks passed with the new files staged; backlog lint passed. The controlled mechanism is confirmed, but the original historical scheduling delay cannot be reconstructed retrospectively.

Full local suite run 1 (NO_COLOR unset, CHAIN_PROVIDER=codex retained): 1755/1759 passed in 518.1 seconds. Only the listed fixture families failed: Codex first-title wait at tests/ops-ui.test.mjs:379,424 in both the original and delayed cases (readiness succeeded), and phase-progress `zsh SIGINT` at :1134 (plus its parent failure). BF-MV6LQO9HM6GW owns the first-title wait; BF-MV5HTLZP288V AC1 owns Bash and zsh SIGINT/SIGTERM cancellation. The isolated command `env -u NO_COLOR node --test --test-name-pattern="a Codex tab follows its rollout|R3: Codex watcher readiness|phase progress: cancellation" tests/ops-ui.test.mjs` passed all seven parent/subtests. Run 2 follows the program's listed-flake ruling. AC2 remains pending its suite/CI proof.

Full local suite run 2: 1757/1759 passed in 514.1 seconds, with only the listed TOKENS row refresh at tests/ops-tooling.test.mjs:1323 (BF-MV4Z6C15JNX9, unit 5) and delayed Codex first-title at tests/ops-ui.test.mjs:379,424 (BF-MV6LQO9HM6GW, unit 4). The focused TOKENS case passed 1/1 in 2.35 seconds; Codex original/delayed titles and all cancellation cases had already passed the seven-test isolated recheck. No readiness failures occurred in either loaded suite.

AC2 proof under the program's listed-flake ruling: PR #284 CI run 38473724279 passed both test jobs on implementation commit 7c934cb (macos-latest: 6m13s; ubuntu-latest: 9m39s). Both full local runs and all isolated results are recorded above; the test jobs run the full npm test payload. The task can now be marked and closed in this pull request. Final metadata/cursor commit still goes through the same CI gate before merging.
