---
id: BF-MVT54VPBTEHR
title: Wait for REFRESH descendant activity before interrupting the test fixture
type: BF
status: DONE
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
    done: true
    covers: regression-test
    text: "A named regression, 'REFRESH interruption waits for descendant activity readiness', delays the child between publishing its PID and activity marker. It fails on the parent fixture and passes after interruption waits for the readiness needed by stopped(), preserving the SIGINT, SIGTERM and SIGHUP closure and descendant-termination assertions."
    check:
      command: "grep -q 'REFRESH interruption waits for descendant activity readiness' tests/refresh-check-timeout.test.mjs && node --test tests/refresh-check-timeout.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: "A named failure case, 'REFRESH interruption reports missing descendant readiness', proves an absent activity marker yields a bounded diagnostic and cleans up owned processes; it neither hangs nor sends the requested interruption signal before readiness."
    check:
      command: "grep -q 'REFRESH interruption reports missing descendant readiness' tests/refresh-check-timeout.test.mjs && node --test tests/refresh-check-timeout.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.239486, session: d8aa1fe3-99d2-4f82-974e-fe3890698645, usage: { input: 91, cache_creation: 137286, cache_read: 5832372, output: 48718 } }
---

Found while landing CH-MVRU3BNCMZEH in PR #880. In CI run 40825865649, head
ce6b3d1ff7e1e2e5ff1e51aff9c775348d4e7908, macOS job 123288695994 failed only
`REFRESH SIGTERM stops its active bounded check and descendants without closing` with `child started`
at tests/refresh-check-timeout.test.mjs:158. All three Ubuntu shards passed. The unchanged failing file passed
locally on macOS (25 tests).

Root-cause hypothesis: `interrupt()` waits for `child.pid` at line 118, then signals the REFRESH process.
The child's fixture writes its PID, started timestamp and activity file in separate operations at lines 142-144.
The interrupt can therefore kill the child before its activity file exists, while `stopped()` requires that file.
A deterministic pause between PID publication and activity publication should reproduce this race and confirm
the hypothesis; if not, trace the actual missing-marker cause before changing the fixture.

Scope: repair the test fixture's readiness contract in tests/refresh-check-timeout.test.mjs. Wait for the state
that the stop assertions require, with a bounded diagnostic if readiness never arrives. Keep the signal exit,
unchanged backlog marks, no closure, stopped activity and descendant liveness checks intact. Do not weaken
those assertions or change REFRESH production behavior merely to avoid the intermittent failure.

Related: T-MVSVUVCCYK0F covers waiting for killed PIDs during teardown in this file; it does not cover the
pre-interrupt PID/activity readiness gap. There is no ordering dependency, but coordinate overlapping edits.

## Further occurrences, consolidated here (2026-10-29)

Two more units found the same race within the hour and minted it separately; both are closed as duplicates of
this task, and their evidence is kept here so one fix covers all three:

- BF-MVT5SRTPBEB3 (from T-MVT0BS6Z0UWD, PR #884): CI run 40827546520, macOS job 123294033484, head
  `cbcc0aff18b239c1b2fa86fb1725e07fb002cc28`; failing case `REFRESH SIGTERM stops its active bounded check and
  descendants without closing` at line 219, `stopped()` line 158 `child started`, `child.activity` absent. Its note:
  `interrupt()` waits only for `child.pid` (~line 115) while the worker writes `child.started`, `child.activity` and
  its signal handler afterwards (~lines 142-146); publish one readiness marker after all of them and wait for that.
- BF-MVT5V7OH4WI8 (from BF-MVRMU9YGISC2, PR #885): CI run 40827947151, macOS job 123295307056, head
  `60de95ab46a62fcefcea1afeee5a54f83494dd46`; failing case `REFRESH SIGHUP stops its active bounded check and
  descendants without closing`, same line and cause. Its note adds: the readiness marker must come after the SIGTERM
  handler is registered, and the fix must not raise sleeps or change production timeout behaviour.

So the race hits SIGTERM and SIGHUP alike (three macOS failures in PRs #880, #884, #885 on 2026-10-29), which makes
this the first row of Wave C: every PR's macOS job pays for it until it lands.

Operator decision (2026-10-29, at the Tranche 2 review): one task, this one; BF-MVT5SRTPBEB3 and BF-MVT5V7OH4WI8
are WONTFIX as duplicates with their evidence folded in above. Why: three units saw the same CI flake from three
PRs and minted it concurrently; one fixture fix covers all three signals. Alternatives: keep all three open
(rejected: three units would edit the same fixture); close all three and treat the flake as a known exception
(rejected: it fails real PRs).

## Tests that prove it

- Add the named delayed-readiness regression beside the existing three signal cases; record it failing against
  the parent fixture and passing after the readiness fix. Use a deterministic fixture handshake or bounded
  delay to exercise PID publication before activity publication, rather than repeated full-suite runs.
- Add the named missing-readiness failure case with a bounded wait and owned-process cleanup.
- Run `node --test tests/refresh-check-timeout.test.mjs` on macOS/Node 22 and retain Ubuntu CI coverage.

## Cause (2026-10-29)

Hypothesis, stated before the fix: `interrupt()` signals REFRESH as soon as `child.pid` exists, and REFRESH answers
any terminal signal by SIGKILLing the check's whole process group (ops/backlog_refresh.mjs, `boundedCheck`'s signal
handlers). The child writes its pid, started time and activity in separate calls, so a signal landing between them
kills it with no `child.activity`, which `stopped()` requires (`child started`). Confirming evidence would be a
deterministic hold between the child's pid and its activity failing the same assertion on the parent fixture.

Confirmed: with the child held 300 ms after its pid (`pause: 300`, `Atomics.wait`) and the parent `interrupt()`,
`node --test --test-name-pattern 'interruption waits for descendant activity readiness|SIGTERM stops'
tests/refresh-check-timeout.test.mjs` failed 3 of 3 runs with `AssertionError [ERR_ASSERTION]: child started`, the CI
message, while the unpaused SIGTERM case passed.

Fix: each fixture process publishes a `<name>.ready` marker as its last step, after its pid, activity, SIGTERM
handler and activity interval. `interrupt()` waits (30 s) for every descendant's pid, then (`readyMs`, 30 s by
default) for every ready marker, and only then sends the requested signal. A marker missing at its deadline fails
with `criterion descendants not <started|ready> after <n> ms: <markers> missing` and REFRESH's output, without the
requested signal: REFRESH is SIGKILLed and the started descendants are SIGKILLed and waited for (2 s at most). The
signal exit, unchanged marks, no closure, stopped-writing and liveness assertions are unchanged; no sleep was raised.
After the fix the three signal cases, the delayed-readiness regression and the missing-readiness case passed in 3
consecutive runs on Node 26 and in a whole-file run on Node 22.23.4 (58 of 58).

Agent decision (2026-10-29, yolo): the delayed-readiness regression runs one signal (SIGTERM) through the same shared body as the three signal cases. Why: readiness is signal-independent and REFRESH's three handlers share one stop path, so one paused case proves the wait while the three unpaused cases keep each signal's closure and descendant assertions. Alternatives: run the paused regression for SIGINT, SIGTERM and SIGHUP (rejected: triples a multi-second REFRESH fixture to prove a signal-independent wait); pause in the parent between pid and signal instead of in the child (rejected: it would not reproduce the child-side write gap the CI failures show).
Agent decision (2026-10-29, yolo): the readiness wait is two bounded phases, started (pid files, 30 s) then ready (ready markers, readyMs). Why: REFRESH's own scan runs before the check starts, so one short budget measured from spawn also timed out on the worker; a separate readiness deadline is the project map's shared-readiness decision. Alternatives: one budget from REFRESH's spawn (rejected: the missing-readiness case could not use a short bound without also catching REFRESH startup); wait only for the child's ready marker (rejected: the worker's ready marker is what proves its own handler and activity are in place too).

Siblings found (minted as found work in this pull request): T-MVTFHYOKJ3L5, the timeout-path twin of this gap in the
REFRESH budget case and tests/acceptance-timeout.test.mjs (a probe holding the child past the 1 s budget fails
`child started` every time); T-MVTFHYSOYN0F, teardowns that pass a pid parsed from a possibly empty pid file to
`process.kill`, where `Number('')` is 0 and signals the runner's own process group.
