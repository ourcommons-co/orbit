---
id: BF-MV3UXFVZRZ6B
title: Synchronise the Codex watcher startup in tests/ops-codex.test.mjs before its rollout is written
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-2, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: The test "0.159.3 format - a Codex tab follows a 0.159.3 rollout
      from start to question to done" in tests/ops-codex.test.mjs waits until
      the spawned `tab_status.mjs watch` child has recorded its launch time
      before it writes the rollout, as PR 175 did for tests/ops-ui.test.mjs.
      The test honours OPS_UI_TEST_WATCHER_START_DELAY_MS (the start delay PR
      175 added) for its watcher too, so a delayed child reproduces the race;
      the check below fails on the code before the fix and passes after it,
      without raising time budgets, retrying or skipping assertions.
    check:
      command: OPS_UI_TEST_WATCHER_START_DELAY_MS=500 node --test tests/ops-codex.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, and tests/ops-codex.test.mjs passes ten times
      in a row.
    check:
      command: npm test && for i in 1 2 3 4 5 6 7 8 9 10; do node --test tests/ops-codex.test.mjs >/dev/null || exit 1; done
      expected_exit: 0
kind: bugfix
actuals: { run: 2026-10-13-1-fixtures-0-1, unit: 2, model: gpt-6.1-sol, pr: 279, cycle_minutes: 67, first_pass: true }
---

Found by program 2026-10-11-3, run 2026-10-11-3-tooling-0-2, unit 1 (PR #175), under `found`; the program's
boundary minted it under mint slot 1.

PR #175 fixed BF-MV3PAEWTUNU6: the live tab status watcher in tests/ops-ui.test.mjs could start after the test
wrote its Codex rollout, and the watcher's age filter (`since`, taken at its launch) then skipped the rollout as
older than the session. tests/ops-codex.test.mjs has the same shape: it spawns `tab_status.mjs watch --tool=codex`
and appends the rollout at once, with no readiness signal. The unit found it but did not reproduce it
independently. That test passes `--term=TERM-7`, so the focused-terminal lookup PR #175 used as the readiness
signal is not called there: the fix needs its own signal (for example one the watcher's first poll gives).

Root-cause hypothesis: the parent writes the rollout before the child records `since`
(tests/ops-codex.test.mjs:102-122; ops/tab_status.mjs:341). A marker from the first
`lsof` poll (ops/tab_status.mjs:311) will show the ordering. The current reader has
a two-second age margin (ops/tab_status.mjs:171), so a 500 ms delay alone need not
lose the first title; the regression must also assert readiness before writing.
It confirms the hypothesis if the delayed child fails that ordering assertion
before synchronisation and passes all title transitions after synchronisation.

Agent decision (2026-10-14, yolo): Signal readiness through a fixture-only lsof shim and keep readiness and the original title waits as separate bounded phases. Why: the first poll follows launch-time capture, preserves the fixed terminal and matches the PR175 ops-ui fixture. Alternatives: use focused-terminal discovery (rejected: removes the fixed-terminal path this fixture exercises); add a production readiness flag (rejected: changes runtime code solely for a test).

Confirmed: with the delay preload and readiness assertion, but before adding the
wait, the AC1 command exited 1 (10/11 tests): the readiness marker was absent
immediately before the rollout write. With the bounded readiness wait, that same
command exited 0 (11/11), preserving working, waiting, idle and exit assertions.
The `lsof` shim emits no rollout paths, and the `ps` shim supplies no daemon;
this test reads only its synthetic session source. Runtime code is unchanged.

Sibling inspection: tests/ops-ui.test.mjs:413 already waits for focused-terminal
readiness. Its readiness and first-title flakes are tracked by BF-MV3YEARP2C7F
and BF-MV6LQO9HM6GW (units 3 and 4). The in-process daemon watcher fixture in
tests/ops-codex.test.mjs deliberately supplies an older daemon-held rollout and
an explicit `since`; it has no spawned-child launch/write race. No new sibling
discovery.

Review caught a temporary wall-clock deadline tightening the original 150-sleep
bound under load: the initial suite failed this fixture at 4532 ms. The final
version instead shares the original poll count across startup and first title,
leaving later title bounds unchanged; the delayed AC1 check passes 11/11.
That initial suite also reobserved the TOKENS row-refresh failure assigned to
BF-MV4Z6C15JNX9 (unit 5); its isolated check passed without changes.

The counter-based full run reached readiness but timed out before the first title
(waitFor at tests/ops-codex.test.mjs:135, 4801 ms). A follow-up hypothesis is that
the Node-based `lsof` and `ps` doubles add avoidable interpreter launches between
startup and reading the rollout. A local comparison measured each empty Node
command at 60 ms versus 4 ms for a shell builtin, even after the suite's peak
load. Use shell builtin doubles for these two empty external queries, retaining
the same marker ordering, poll budget and title assertions; verify through the
delayed regression, ten fixture runs and the full suite.

Final review ruling: AC1 references the PR175 fixture, whose readiness wait and
original title waits are separate phases. Sharing the startup/title counter
imposed an extra constraint absent from that pattern. Restore the original
150-by-30-ms loop for every title and give the new readiness phase its own
bounded 150-by-30-ms loop. Existing title budgets are unchanged; the combined
maximum elapsed allowance includes the newly required startup handshake.
Counter starvation is a hypothesis, not proved by the timeout output.

Final verification: delayed startup passes 11/11; the final fixture passes under
full-suite load and ten consecutive file runs pass. The final full `npm test`
passes 1754/1755, failing only the separate Codex live-tab first-title case in
tests/ops-ui.test.mjs:378,422, already assigned to BF-MV6LQO9HM6GW (unit 4).
AC2 stays unmarked, and this task stays open, routed as an Ops blocker. The unit
does not change that sibling watcher or weaken the full-suite check.

Boundary ruling (2026-10-13, program 2026-10-13-1): PR #279 merged at 8007b61 with the
whole suite green in CI on ubuntu-latest and macos-latest (run 38460139858). The local
failure was the listed pre-existing flake owned by BF-MV6LQO9HM6GW, which passes in
isolation; under the boundary's decision on known suite flakes, the CI test jobs are the
suite-green proof, so AC2 is marked, the Ops route is cleared and the task is closed.
