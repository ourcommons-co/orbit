---
id: BF-MV71BQ2ZS5FG
title: Reproduce and fix Claude live-tab first-title timeout under full-suite load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-13-1, run: 2026-10-13-1-fixtures-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled reproduction identifies why the Claude live-tab fixture ('live tab status: a Claude tab follows its session from a fake session source, with no keypress') can publish no first title after its session status turns busy under full-suite load (waitFor(1) at tests/ops-ui.test.mjs:378, called at :397). A regression test fails before the fix and passes afterward without increasing waits, retrying or skipping assertions, and keeps the idle, busy, waiting and later status assertions. The ops-ui test file passes ten consecutive runs."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency.
    check:
      command: npm test
      expected_exit: 0
---

Found in unit 1 of program 2026-10-13-1 (run 2026-10-13-1-fixtures-0-1, PR #277), on base 6ae8628,
under program mint slot 1. The unit's full suite with CHAIN_PROVIDER=codex exported passed 1754/1755,
failing the Claude live-tab fixture: no first title was published (tests/ops-ui.test.mjs:378,397).
The isolated case passed. No open task named it.

Related, not the same: BF-MV6LQO9HM6GW is the Codex live-tab first-title timeout after watcher
readiness (the rollout watcher, :422). Its AC1 asks for sibling watchers to be inspected for the same
cause, and the boundary's decision on 2026-10-13 asked that unit to include this Claude case. If that
unit's fix already removes this failure with recorded evidence, close this task with that evidence and
a regression test for the Claude case; otherwise trace this one on its own.

Root-cause hypothesis (unconfirmed): the Claude watcher reads the fake session file by polling, and
under suite load the busy write lands between polls while the 250 ms idle settle and the 3 s waitFor
budget are not enough; or the watcher has not started reading the session source before the first
status is written. Distinguish absent detection from slow publication. Use temporary HOME and
fixture processes, not a live terminal or a real session.

Implementation evidence (2026-10-14): a fixture-only 4000ms startup delay reproduces the missing first title before the fix. The old 250ms idle settle consumed the three-second title budget before the watcher started. A fixture-only acknowledgement of the first successful session-file read now gates the initial state transition, using the existing watcher-readiness helper. The three-second title budget and all idle/busy/waiting/later assertions remain intact. The two mint watcher siblings use the same acknowledgement. Fixture HOME is temporary; osascript and session sources remain stubbed. Repeated-file and whole-suite evidence will be recorded at the final branch gate.

Final verification (2026-10-14): `env -u NO_COLOR npm test` passed all 1795 tests at normal concurrency, with no skips (507.8 seconds). An earlier full run exposed a missing review-inventory registration for the new design-map module, now corrected, and the pre-existing MERGE QUEUE stale-row failure tracked by BF-MV4Z6C15JNX9; that case passed unchanged in isolation and in the final full run. No assertions, waits or concurrency limits were weakened.
The final fixture version passed ten consecutive complete ops-ui runs (90 tests each), including the controlled delayed-start regression. The selected real-fzf case also passed ten separate runs, but its historical cause remains unconfirmed under T-MV73DGN4B35J.
