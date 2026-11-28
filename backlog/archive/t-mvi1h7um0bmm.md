---
id: T-MVI1H7UM0BMM
title: PTY teardown probe counts a PID or group id reused by the same user's process as the surviving session
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 4 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The `PTY teardown: <harness> reports its deadline and reaps a writing session killed mid-exec` cases in tests/ops-ui.test.mjs prove the session and its process group are gone without failing when the PID or group id has been reused by another process of the same user: `sessionAbsent` reports absent when `kill(target, 0)` succeeds but no process with that id (or in that group) carries the session's marker (or another recorded identity of the session), and still reports present while the session itself survives. A named case injects a successful kill with ps rows of a same-uid process lacking the marker and passes; it fails on the code before the fix. The existing EPERM cases from BF-MVGE7RU9ONX8 and the live-session case still pass."
    check:
      command: node --test --test-name-pattern "PTY teardown" tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-1-1, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 631, cycle_minutes: 20, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 4 of run 2026-10-21-2-affected-loop-0-1 (BF-MVGE7RU9ONX8, PR #535), recorded in its unit-end:
"tests/ops-ui.test.mjs's PTY teardown probe (sessionAbsent) still counts a PID or group id reused by another
process of the same user as the surviving session (kill answers success, and ps shows this uid), so on a busy
machine that reuse fails the test after waitSessionAbsent's 2 s; matching the session's command (its marker) would
close it."

Verified at the program boundary on e94d3f0: `sessionAbsent` (tests/ops-ui.test.mjs:737-747) returns false as
soon as `kill(target, 0)` succeeds (:739), without checking which process now holds the id; PR #535 only taught
it that EPERM from another user's process means absence. The session's processes carry a marker
(`pty-teardown-${harness}-${process.pid}-${attempt}`, :797, :835), and `psRows` (:732) already reads ps.

Fix shape (the implementer chooses): have `rows` also return the command, and treat a live id as the session only
when one of its processes (or its group's) carries the marker. Keep the injectable `kill`/`rows` seams the EPERM
cases use. Units 5 and 6 of program 2026-10-21-2 (BF-MVHDYJIS5B1X, BF-MVHDYJN6V8F4) edit the same file's
fixture; start from main after they land.

## Tests that prove it

- A named case beside `PTY teardown probe: EPERM from a PID or group id reused by another user reports the
  session absent`: a successful kill with ps rows of a same-uid process without the marker reports absent; run it
  red on the parent commit.
- The failure mode: a same-uid process that does carry the marker (the session surviving) still reports present,
  and `waitSessionAbsent` still fails with `survived teardown`.

## Investigation

Root-cause hypothesis: `sessionAbsent` returns present immediately after a successful signal-0 probe, and its
EPERM fallback checks only the uid. Neither path verifies the command marker. A controlled successful probe with
same-uid rows lacking the marker should therefore reproduce the false survivor; matching the marker in the
target PID or process group should fix it while a marked survivor still fails the teardown wait.

Confirmed against parent e689f9e: before changing the probe, added the named successful-kill reuse case and ran
`env -u ORBIT_MAIN node --test --test-name-pattern 'PTY teardown probe: successful kill' tests/ops-ui.test.mjs`.
It exited 1 at `pid: no matching session command`, `false !== true`: signal-0 succeeded for an unrelated process
of uid 501, while the matching marker belonged only to an unrelated PID/group. The existing four PTY teardown
tests passed on that parent.

The fix reads untruncated command text from ps and checks uid plus marker within the probed PID/group after
either a successful signal-0 or EPERM. Every real teardown wait now receives its fixture's marker. The new
reuse table covers the PID, group and both IDs; marked PID/group survivors still reject the wait, failed process
queries still fail, and the real marked live-session control still rejects before SIGKILL and passes afterward.
`env -u ORBIT_MAIN node --test --test-name-pattern 'PTY teardown' tests/ops-ui.test.mjs` passed all six tests.
No production change. Suite-green remains pending final-head CI; do not mark AC2 locally.

Sibling search: all `sessionAbsent`, `waitSessionAbsent` and `psRows` callers are in this test file and now pass
the marker. Nearby signal-0 checks belong to separate zshFixture teardown controls; no new failure was established.
