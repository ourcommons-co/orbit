---
id: T-MV9BHCOQA6VR
title: Investigate Program status change-probe CLI timing failure under concurrent suite load
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: agent, program: 2026-10-15-1, run: 2026-10-15-1-pipeline-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled reproduction identifies why the unchanged Program status change-probe CLI timing assertion can fail during the ordinary concurrent suite. A deterministic regression fails before the fix and passes afterward; preserve the probe's 50 ms own-cost bound, reload-only-on-change behavior, and stamp-only writes without retries, increased bounds, or skipped assertions. Record the root-cause hypothesis and confirming evidence before changing runtime or fixture code, and inspect the sibling run-browser probe."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes at ordinary concurrent file scheduling."
    check:
      command: "npm test"
      expected_exit: 0
route: { class: ops, detail: "AC1 passes; AC2 failed 2392/2393 in unchanged tests/ops-load.test.mjs:359 (retained holder after final caller exit), tracked as BF-MVDFWPHUUV2J. Probe-only scope forbids fixing that here; draft PR remains unmerged pending resolution and authorised validation." }
---

Found during unit 1 of run 2026-10-15-1-pipeline-0-1 under program mint slot 5. The first full local concurrent
suite (`env -u NO_COLOR npm test`) passed 2119/2120 in 642640 ms. The sole failure was the unchanged test
`program status change probe prints a reload only when the program or a run log changed`, at
`tests/ops-program-watch.test.mjs:654`: probe CLI 149.624833 ms minus bare node 64.160125 ms exceeded 50 ms.
The isolated unchanged command `env -u NO_COLOR node --test --test-name-pattern='program status change probe prints'
tests/ops-program-watch.test.mjs` passed 1/1 in 2421 ms while the full suite was still running.

The timing subtracts the fastest of three bare-node starts from the fastest of three probe CLI runs. Scheduling
noise is a hypothesis, not an established cause; a real probe cost regression or fixture assumption remains possible.
Do not treat the isolated pass as suite-green evidence. The boundary-race unit changed neither the probe nor its test.

Tests that prove it: retain the current behavior and tree-digest assertions, add a controlled reproduction for the
confirmed cause, and run the whole suite with its normal concurrency. Follow the bugfix template's hypothesis,
red/green evidence and sibling-search rules.

Agent decision (2026-10-15, yolo): track the probe timing failure as separate found work. Why: it is outside the member-boundary gate change and needs its own controlled reproduction. Alternatives: relax the timing assertion in this unit (rejected: it would weaken an unrelated acceptance check without establishing a cause); ignore the failed suite because the isolated case passed (rejected: that would lose the observed concurrent failure).


The second unchanged full concurrent suite passed 2120/2120 in 562819 ms, including the probe case. This confirms
intermittence, not the root cause; the task remains open for a controlled reproduction.

## Investigation — 2026-10-18, before runtime or fixture changes

Base: `a47d8f5`. Hypothesis: the assertion at `tests/ops-program-watch.test.mjs:875–877`
attributes unequal non-execution time to probe work. It subtracts the minimum elapsed
time of three independent empty processes from that of three probe processes; neither
measurement observes the probe's own execution. The in-process elapsed check at line
874 is also exposed to descheduling. This is a measurement defect hypothesis, not
proof of the historical run's exact scheduling or a claim that the probe is fast.

Confirmation: suspend the unchanged real probe before its entry point, measure CPU
and elapsed time in that same process, and reproduce the original assertion while
CPU work remains below 50 ms. Refutation: observed execution exceeds 50 ms without
the suspension, or the controlled suspension cannot reproduce the reported failure.
Then retain a deterministic regression and a negative control that rejects actual
work above 50 ms, including entry-point/module loading, with no retries or best-case
baseline subtraction. Keep all reload and tree-digest assertions.

Sibling search: `tests/ops-chain-watch.test.mjs:567–598` exercises the analogous
early-exit CLI in `ops/chain_watch.mjs:45–59`; it has no timing subtraction or own-cost
assertion, and preserves reload/stamp behavior plus a missing-stamp error case.
The shared `ops/change_probe.mjs` reads metadata and member run records, writing
only a changed stamp. No sibling fix is yet justified.

All attempts, timings, contention and publication evidence for measurement task #14
are recorded in `docs/plans/validation-delivery/fixture-reliability/T-MV9BHCOQA6VR.md`
and its adjacent JSONL. S1's fixture-integrity design and platform requirements remain
unchanged. No global scheduler, concurrency, shard or installed-copy change is in scope.

Confirmed before changing fixtures: attempt 01 ran the unchanged named test with a
diagnostic preload, exit 0 in 2.739 s; 11 real probe invocations used 14.739–16.334 ms
CPU. Attempt 02 added only an OS SIGSTOP before the real entry point; the controller
observed each stopped process, held it for 200 ms, then sent SIGCONT. The unchanged
test failed at line 877: 305.335459 ms probe minus 59.743166 ms empty Node > 50 ms.
All 11 probe CPU samples remained below 50 ms (30.509–49.452), while same-process
elapsed times were 244.063–267.704 ms. All preceding behavior/tree assertions passed.
This establishes false attribution of non-execution time, not the exact scheduling
history of the original failure. Neither result is suite-green evidence.

Agent decision (2026-10-18, yolo): measure the 50 ms own-cost limit as same-process user plus system CPU from a test preload before entry-point loading through exit, retaining elapsed time as diagnostics and the real CLI behavior tests. Why: it includes cold module loading and filesystem CPU work while excluding process bootstrap and time not executing; the controlled suspension falsified independent wall-clock subtraction. Alternatives: increase the bound or retry samples (rejected: hides the measurement defect); time only the imported probe function (rejected: omits CLI argument parsing and module-loading regressions).

## Acceptance result

AC1 passed: `node --test tests/ops-program-watch.test.mjs`, 48/48, exit 0,
62.957 s wall. The sibling file passed 15/15. Independent review found no important
issues. The one full suite on `a094341` used the installed side-priority slot and
ordinary concurrency: exit 1, 2392/2393, 750.921 s wall. All 48 program watcher tests
passed, with probe CPU 18.679 ms versus parent elapsed 127.348 ms.

AC2 remains unmarked: the sole failure was unchanged `tests/ops-load.test.mjs:359`,
retained holder.json after the last slot caller exited. Found work
**BF-MVDFWPHUUV2J — Investigate retained load-slot holder after the final caller exits**
records it. No unchanged retry, load-slot change or successor dispatch was made.
The task remains open and the pull request stays draft; hosted green cannot
substitute for this failed local criterion. Full logs and contention remain in #14's record.

Agent decision (2026-10-18, yolo): publish the scoped probe fix as a draft with AC2 open and record the load-slot failure separately. Why: the operator limits implementation to the program probe and the required full suite failed outside that scope. Alternatives: change the slot in this task (rejected: exceeds explicit scope); retry unchanged or close on hosted green (rejected: does not satisfy the recorded local suite criterion).

Follow-up diagnosis (2026-10-18): the failed inner slot's holder and event file
were removed by fixture teardown, so its owner cannot be classified retrospectively.
Controlled targeted comparisons reproduce retained active-group ownership after
successful caller exit in parent and current code, but require an injected child
absent from the original fixture. This does not establish that the historical
failure is unrelated to the probe changes. No implementation repair, full-suite
retry, merge or found-work dispatch followed. The detailed diagnosis and proposed
failure-evidence capture exception are in
`docs/plans/validation-delivery/fixture-reliability/T-MV9BHCOQA6VR-holder-investigation.md`.
AC2 remains unmarked and the PR remains draft.

The coordinator authorised one failure-evidence-only fixture change and one
normal-concurrency diagnostic suite through the installed side slot on 2026-10-19.
Capture validation retained the original assertion and normal cleanup, including
an evidence-write failure negative input. PR #413 stays draft, auto-merge off and
AC2 unmarked regardless of this diagnostic outcome. Details and every attempt:
`docs/plans/validation-delivery/fixture-reliability/T-MV9BHCOQA6VR-diagnostic-suite.md`.

Agent decision (2026-10-19, yolo): capture only after the immediate retained-holder assertion throws, then run the single authorised diagnostic suite. Why: preserve timing and cleanup while retaining the missing failure evidence. Alternatives: add successful-path tracing (rejected: outside the exception and changes scheduling); repair or retry the slot condition (rejected: historical cause is unconfirmed and acceptance is reserved).

Authorised diagnostic result: local `b9df9b7` passed 2393/2393 at normal concurrent
scheduling through the installed side slot, exit 0 in 716.079 s wall. The original
slot case passed and captured no inner evidence. This neither repairs nor explains
the historical failure. The coordinator was informed; **AC2 remains unmarked**,
#413 remains draft with auto-merge off, and no publication or additional run is
implied. The exact tested tree and all evidence are in the diagnostic-suite record.

## Later acceptance disposition — 2026-10-19

The coordinator reviewed the literal AC2 requirement, diff, ledger and full log
and authorised its mark and closure of only this task. AC2 requires a whole-suite
pass at ordinary concurrent scheduling, now evidenced by attempt 25 on `b9df9b7`;
AC1 retains its controlled probe red/green proof. The unchanged immediate holder
assertion passed. The earlier held-for-review decisions remain above as history.

This is not a holder fix, proof that the historical failure is independent, a
broader release gate or a merge exception. BF-MVDFWPHUUV2J remains unresolved and
undispatched, and all failed evidence stays retained. Only docs/evidence/backlog
changes follow; no executable change or extra local suite. Publication and normal
merge are authorised only with complete final-revision CI and tested-tree/platform
proof, stopping/reporting on failure. No installed update or successor dispatch.

Post-publication provenance gate: run 39174030707 passed all platform jobs and
accepted this task's audit, but the installed judge rejected a merge-tree mismatch
between recorded base a47d8f5 and actual tested merge parent 681059a. Work stopped
before merge and preserved the rejected proof. The coordinator then explicitly
authorised normal docs-only main integration, blob/reconstruction equality checks,
targeted docs checks and one fresh publication/CI proof. No executable change or
extra local full suite is authorised. See the provenance-fallback evidence record.
