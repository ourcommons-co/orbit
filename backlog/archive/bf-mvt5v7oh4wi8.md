---
id: BF-MVT5V7OH4WI8
title: Wait for REFRESH descendant readiness before interrupting checks
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "REFRESH interruption fixtures wait for complete descendant readiness before sending SIGINT, SIGTERM or SIGHUP. A named case, 'REFRESH interruption waits for descendant activity readiness', forces a pause after child.pid is published but before child.activity exists; it fails on the parent and passes after the fixture handshake is corrected."
    check:
      command: "grep -q 'REFRESH interruption waits for descendant activity readiness' tests/refresh-check-timeout.test.mjs && node --test --test-name-pattern='REFRESH interruption waits|REFRESH SIG' tests/refresh-check-timeout.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "A descendant that never becomes ready fails within the existing bounded wait with startup diagnostics and is cleaned up. Existing cancellation cases still prove both worker and child stop writing, do not finish naturally, and leave task status, criterion marks and branch HEAD unchanged."
    check:
      command: node --test tests/refresh-check-timeout.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

## Summary

Found during BF-MVRMU9YGISC2 in PR #885, macOS job 123295307056 of CI run 40827947151,
head `60de95ab46a62fcefcea1afeee5a54f83494dd46`. The only macOS suite failure was
`REFRESH SIGHUP stops its active bounded check and descendants without closing`, at
tests/refresh-check-timeout.test.mjs:219. `stopped()` failed at line 158 with `child started`
because `child.activity` did not exist. Menu-generation regression cases all passed.
The isolated command `node --test --test-name-pattern='REFRESH SIGHUP stops' tests/refresh-check-timeout.test.mjs`
passed locally; that idle-machine pass is not the required regression.

## Hypothesis and scope

In `project().interrupt`, lines 114-120 wait only for existence of `child.pid` before
signalling REFRESH. The fixture child's `activity()` script writes its PID, then its
started timestamp and activity file, then registers its SIGTERM handler (lines 139-145).
Cancellation can kill it between those writes, so `stopped()` mistakes an interrupted
startup for a cleanup failure. Confirm with a deterministic pause between PID publication
and complete readiness; refute if that schedule cannot reproduce the missing activity file.

Reproduce and record the failure before the fix, consult the routed design map, then
publish a complete readiness marker after the fixture's required state and signal handler
exist and wait for it before cancellation. Keep the real REFRESH cancellation path, signal
exit codes, descendant assertions and existing wait bound. Do not increase sleeps or change
production timeout behavior. Search sibling interruption fixtures and record separate work.

## Tests that prove it

- A controlled pause after PID publication cannot trigger premature interruption; the named
  regression fails before and passes after the fixture handshake fix.
- Missing readiness yields a bounded, diagnostic failure and cleans up all owned processes.
- All three signal cases still assert no close-out commit, unchanged task bytes and marks,
  stopped activity and no natural completion.

Related but separate: T-MVSVUVCCYK0F fixes teardown waiting after a kill; this task fixes
startup readiness before the interrupt. Coordinate edits to the shared fixture if necessary.

Operator decision (2026-10-29, at the Tranche 2 review): WONTFIX as a duplicate of BF-MVT54VPBTEHR (same race,
same fixture, same fix shape; this occurrence is the SIGHUP case). The evidence above (run, job, head, failing
case) and the note that the readiness marker must follow the signal-handler registration are copied into that
task's "Further occurrences" section; the fix lands there.
