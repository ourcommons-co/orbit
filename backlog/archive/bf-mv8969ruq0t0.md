---
id: BF-MV8969RUQ0T0
title: Make resident cleanup fixtures wait for observed child termination
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Controlled delayed child termination reproduces the cleanup-observation failure before the fixture fix; resident caller and MCP EOF cleanup then wait on termination with real bounded deadlines and still reject surviving children.
    check:
      command: node --test --test-name-pattern='terminating a resident caller|MCP hybrid search' tests/design-map.test.mjs tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found during the BF-MV87RQJCY3XP sibling audit. The MCP hybrid search cleanup test
in `tests/design-map-mcp.test.mjs` sends EOF, waits for its caller to exit, then
immediately expects `process.kill(pid, 0)` to report ESRCH. Sending SIGKILL from
the caller does not guarantee its child's termination has been observed before
the caller exits. The resident-caller test in `tests/design-map.test.mjs` uses a
fixed 50 iterations of 10 ms to observe the same condition. Investigate these
cleanup timing assumptions separately; no production behavior change is intended.

## How

First reproduce delayed termination observation using a controlled child fixture,
and record a failing named test before fixing anything. Confirm or refute the
hypothesis that caller exit can precede child termination observation. Replace
incidental timing assumptions with bounded condition waits, retain child PID and
process-group cleanup assertions, and inspect nearby callers. Keep scratch HOME
and stripped inherited ORBIT variables. Record evidence and run the whole suite
once at the end.

## Tests that prove it

- A named regression beside the cleanup tests that fails before the fix under
  controlled delayed termination observation and passes afterwards.
- A deliberately surviving child must still fail the cleanup check at its bounded
  deadline; terminate it in teardown so the failure case leaks no process.

Agent decision (2026-10-15, yolo): mint cleanup observation as separate found work. Why: it shares scheduler sensitivity but is outside the assigned request-failure fixture scope. Alternatives: fix it in the current task (rejected: broadens scope before reproduction); ignore the immediate PID assertion (rejected: leaves a concrete timing assumption untracked).

## Investigation (#11 only, 2026-10-18)

Hypothesis before the fix: caller exit confirms signal delivery, not that a child
PID/process group has ceased to be observable. A controlled child held unreaped
after SIGKILL should remain visible after the signalling caller exits and exhaust
the cleanup fixtures' fixed poll counts. Explicitly releasing its reaper should
then satisfy a bounded condition wait. If the child is already unobservable while
reaping is held, this reproduction refutes the hypothesis.

Dispatch base: `d76cd1a`. The resident caller check is at
`tests/design-map.test.mjs:1378`; current MCP successors are at
`tests/design-map-mcp.test.mjs:367,452`. The older immediate assertion and
"MCP hybrid search" name are absent on this base; the current checks use 100 polls.
Production signal delivery is at `ops/design_map_resident.mjs:10` and does not
wait for termination. No production change is planned. Startup (#10, PR #329
and investigation #408) and BF-MVCBI89SXSQ7 remain out of scope.

Confirmed before fixing: attempt `02-parent-delayed-reaping` ran the new named
regressions against the unchanged cleanup loops (extracted verbatim), exit 1.
The resident case failed with `embedding child survived its caller` and the MCP
case with `encoder survived parent shutdown`. A separate caller successfully
sent group SIGKILL and exited 0 while the killed child's PID remained observable;
its Python parent withheld waitpid until explicit release. Both cases cleaned up
in teardown. Command:
`env -u NO_COLOR node --test --test-reporter=tap --test-name-pattern='controlled delayed child reaping' tests/design-map.test.mjs tests/design-map-mcp.test.mjs`.

Attempt 01 exposed a harness assumption first: macOS reports EPERM for a
zombie-only process group. It was not the regression result. Its two owned
reapers were terminated after the faulty teardown failed to release them; the
corrected harness releases them in finally and attempt 02 verified cleanup.

Agent decision (2026-10-18, yolo): use one test-only monotonic cleanup deadline with explicit PID and process-group probes, matching the existing 10-second resident observation budget. Why: real delayed reaping defeats both fixed-count checks and must not be mistaken for a leak; a live child must still fail at the deadline. Alternatives: increase the poll counts (rejected: retains incidental timing); await only caller exit (rejected: the controlled reproduction disproves that condition).

## Validation

AC1 passed 11/11; both touched test files passed 195/195. Scan/inventory and
backlog lint passed. The first full suite used installed
`orbit load run --priority side -- env -u NO_COLOR npm test`: exit 1,
2388/2389 passed, 712.975 s wall. The only failure was the untouched
`tests/run.test.mjs:219` case `launcher: reports no guard as none, and a guard it
stopped as stopped`: its pgrep probe returned 3 rather than expected 1 at line
230. An isolated rerun passed 1/1, which does not turn the full run green.
The operator authorised one additional full suite after failure/process
inspection. Attempt 12 exited 1, 2388/2389 passed, 703.809 s wall: all #11 cases
and the original guard case passed, but the install cancellation case failed at
`tests/install.test.mjs:389` with `the install command kept mutating after Ctrl-C`.
This exact failure is already tracked by T-MV72Z1BV9W7Q. A temporary controlled
parent-delay diagnostic reproduced it with `finished=true` before SIGINT and
installer exit 130; no repository test or production code was changed for that
investigation. It supports the existing fixture timing hypothesis, without
claiming the full run's exact ordering or fixing the earlier pgrep error.
Pre/post-run inspection found no resident-fixture survivors. AC2 remains
unmarked; no third full suite, unrelated fix, task closure or merge is authorised
by these failed results. The PR remains draft pending a green local criterion.
All attempts and contention are recorded in
`docs/plans/validation-delivery/fixture-reliability/BF-MV8969RUQ0T0.jsonl` and its
adjacent Markdown. No installed update or further task dispatch occurred.

Agent decision (2026-10-18, yolo): retain the reviewed fixture fix in a draft PR with AC2 unmarked after the authorised additional suite failed. Why: the same install cancellation assertion already tracked by T-MV72Z1BV9W7Q failed, and a controlled diagnostic exposes its independent timing assumption; no green local suite exists. Alternatives: run another full suite (rejected: the operator authorised one additional attempt and required investigation on failure); fix the install fixture in this task (rejected: the operator limited implementation to #11).

## Completion after the separately landed repair

The operator confirmed PR #412 merged and authorised incorporation of current
main plus affected checks and one installed side-priority full suite. Main
`3bf6a7e` had verified complete Ubuntu/macOS evidence from run `39097977740`;
its merge exception was not applied to this task. It merged cleanly as
`d2f3ef458b646c394b18d198d34708f98a69f05d`, preserving all resident-cleanup blobs.

AC1 passed again, 11/11 (attempt 16, 4.317 s). The imported install tests passed
19/19 (attempt 17, 43.659 s); scan/inventory and backlog lint passed. The single
authorised full suite (attempt 20) passed **2390/2390, exit 0, 758.183 s wall**,
2026-10-18 05:16:59.282–05:29:37.470 UTC. Its checkout was clean before and after
at exact revision `d2f3ef458b646c394b18d198d34708f98a69f05d`. The complete log is
`docs/plans/validation-delivery/fixture-reliability/BF-MV8969RUQ0T0-local-suite.txt`,
SHA-256 `19b3549c1850ff718b1fe3cb8c341a4c55b3111443a687816e987716485578f5`.

Both criteria now hold; this task is closed in #411 under the normal CI gate.
All earlier failed attempts and the unexplained original pgrep error are retained.
The same local suite can support T-MV72Z1BV9W7Q's outstanding AC2; that separate
task and its marks remain unchanged, as requested. No installed update or next
task dispatch occurred.
