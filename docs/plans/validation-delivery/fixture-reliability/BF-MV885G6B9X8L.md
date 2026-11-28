Configuration **C3**; dispatch base and installed revision
`5a499b0685e3222500ea2373fa3eda2789b7ba99`; workflow blob
`d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`; full-suite priority **side**.

# BF-MV885G6B9X8L — investigation and measurement record for #14

This is an unresolved manual dispatch, not an accepted implementation or a
program-stage sample. Preserve it in RS-MVA7HZQGJ4PK's denominator. The original
bug is reproduced historically, but its fix is already on the dispatch base.
AC1 remains unmarked and the task is BLOCKED, routed product for duplicate or
coverage-only disposition. No implementation or assertion change is justified
by the current reproduction. No installed-copy update or successor dispatch ran.

## Ownership and authority

Fetched origin/main and confirmed HEAD is `5a499b0`, containing PR #329's merge
`fc550ec`. Installed-copy classification returned `other`. Task status was TODO;
there were no live batch claims or scan errors, and the agent-holds scan found
only the dispatched session holding this task worktree. The only initial open PR
was #406 (documentation). The operator subsequently authorised concurrent #10
and #12; #12's live worktree concerns Ops UI/PTY tests. This task inspected
`tests/design-map.test.mjs`, `tests/design-map-mcp.test.mjs`, resident production
code and helpers; it edited no shared helper or permanent test file. #11 remains
separate. No ownership conflict was observed.

Yolo authorises branch publication and required-check auto-merge. S1's fixture
integrity design is unchanged. The operator went away overnight; no answer was
assumed and the premise blocker is recorded instead of silently amending AC1.
No guards or hooks were bypassed. The explicit runbook instruction to route a
failed reproduction governs this result.

## Controlled evidence

Hypothesis recorded in the task before probes: PR #329's frozen request clock
already prevents the 300 ms request deadline from winning against child startup.
The earlier regression delays after writing the log; this probe delays before
that write. All probes run real children over the existing scratch HOME/map
fixture, with stripped inherited Orbit environment.

1. Copy the current `tests/design-map.test.mjs` to a temporary module in the same
   directory. In `residentFailureFixture` only, insert the following between the
   generated child's readline import and its `for await` loop:

   ```js
   ${delayAt==='before startup'?'await new Promise(resolve=>setTimeout(resolve,350));':''}
   ```

   Add named cases beside the failure cases, each calling
   `residentFailureFixture(t, failure, 'before startup')` for death, malformed
   and timeout, with the unchanged 30-second test watchdog. Run:

   ```sh
   env -u NO_COLOR node --test --test-name-pattern=BF-MV885G6B9X8L tests/.resident-startup-probe.test.mjs
   ```

   All three passed on the unmodified current fixture: 1.541, 0.909 and 0.991 s;
   command 3.642 s. Exact starts (2/1/1), one cause-specific warning, repeated-query
   BM25 fallback, timeout's 299/300 ms boundary and PID cleanup remained asserted.
   This is a passing current-base probe, not new red-to-green evidence.

2. Extract `tests/design-map.test.mjs` from `9347d27`, the historical parent before
   PR #329, into another temporary module in `tests/`. Insert
   `await new Promise(resolve=>setTimeout(resolve,350));` before its generated
   child's first `appendFileSync`, and name the death case
   `resident historical delayed startup death is bounded and falls back once
   (BF-MV885G6B9X8L probe)`. Run:

   ```sh
   env -u NO_COLOR node --test --test-name-pattern='historical delayed startup death' tests/.resident-historical-probe.test.mjs
   ```

   Exit 1; 0 pass / 1 fail; command 1.019 s. The original starts-log read raised
   ENOENT. This diagnostic uses the historical test with current production code;
   it is not a checkout/run of the whole historical repository. Timeout and retry
   semantics are unchanged, though other resident APIs evolved. The request timer
   in `ops/design_map_resident.mjs:65`
   stops the child before its first log write; timeout has no `died` flag, so the
   retry branch does not run. The historical assertion then reads a nonexistent
   file. This confirms the original mechanism, not a remaining bug on current main.

3. In the current-base probe, replace only its startup-log write with a separate
   PID audit log outside the map fixture, keeping the delay and behavior. Run all
   three named missing-acknowledgement cases. Exit 1; 0 pass / 3 fail; command
   13.010 s. Death fails `0 !== 2`, malformed fails `0 !== 1`, timeout fails
   `timed out waiting for resident request receipt` after 10.499 s. All four
   audited child PIDs were absent afterward. Missing acknowledgement is not
   silently accepted; failure teardown kills the waiting child.

The timeout negative also emitted an unhandled `embedding session closed`
rejection after the test ended. Found work BF-MVCBI89SXSQ7 records that distinct
pending-promise cleanup issue. Temporary probe modules and logs were moved out
of the repository scan/test inputs after the investigation; no diagnostic mutation
is present in published tests. The 350 ms waits are injected adverse inputs only,
not replacement readiness observations or increased production/fixture deadlines.

## Siblings and lesson

Healthy resident reuse reads the PID log after successful responses. Python's
3-second startup deadline does not select between competing failure modes. No
other 300 ms startup/death selector was found. Caller/MCP cleanup observation
belongs to BF-MV8969RUQ0T0 (#11); it was neither modified nor dispatched.

Found work: **BF-MVCBI89SXSQ7 — Drain pending resident fixture searches when
startup acknowledgement fails**. No duplicate cleanup-observation task was minted.
Lesson: none; the new negative-path finding belongs in a regression test.

## Local validation, timings and contention

The adjacent JSONL contains every test attempt and slot/load observations, with
UTC timestamps and monotonic wall durations. Intentional historical and negative
failures are retained. Setup `npm ci` exited 0 (0.595 s tool wall, 586 ms npm).
Early read-only inspection mistakes were an unsupported `orbit load status`,
missing guessed paths and a backlog read before installing yaml; none was a test
attempt or guard refusal. They were corrected by reading actual CLI/source paths.

Initial headroom: memory normal, CPU sample 3%, load1 9.98, 523 processes / 2666
limit. The load classifier reported fit with low-idle and git-maintenance warnings;
no configuration was changed and no unrelated process was killed. The slot was
empty before all targeted probes. #12 was working concurrently; measurements are
shared-host observations, not an isolated CPU benchmark.

The required AC1 command passed 3/3 on unchanged current tests. Its command result
does not establish the criterion's requested new failing regression, so AC1 is
unmarked. Full-suite and publication results follow when observed; missing platform
evidence must not be inferred from a local green run.

## Final local result and handoff

The one full suite ran through the installed command:

```sh
orbit load run --priority side -- env -u NO_COLOR npm test
```

Exit 0: **2,381/2,381 passed**, zero failures/cancellations/skips. Node reported
671.687 s; command wall time was **672.442 s**, from 11:35:21.562 to
11:46:34.007 UTC. Runtime: macOS arm64, Node v26.3.0. Normal npm concurrency and
the required color environment were preserved. There was no full-suite retry.
The suite tested the unmodified implementation/test tree at `5a499b0` plus this
evidence/backlog diff. AC2 is marked; the task remains BLOCKED with AC1 unmarked.

The slot acquired at 11:35:21.996 UTC, 0.434 s after command launch (includes
CLI startup, not an isolated queue latency). No holder or waiter preceded it;
no waiters appeared in the 30-second samples. Sampled load1 peaked at 18.062.
The final tail was program-check/program fixtures. #12 remained independently
active, but no second full-suite process was observed. Acquisition and release
events are retained in JSONL. No process was killed to improve throughput.

Independent read-only review inspected the saved probes/logs and found no
actionable issue in the evidence, blocker disposition or found-work task.
It explicitly did not certify the then-pending suite/platform results.

| Local attempt | Wall seconds | Exit | Meaning |
| --- | ---: | ---: | --- |
| 01-parent-delayed-start | 3.642 | 0 | Current fixture already passes |
| 02-historical-delayed-start | 1.019 | 1 | Expected historical ENOENT |
| 03-missing-startup-negative | 13.010 | 1 | Expected missing-ack failures; secondary rejection recorded |
| 05-ac1 | 1.928 | 0 | 3/3; command success does not satisfy all of AC1 |
| 06-backlog-lint | 0.509 | 0 | Task metadata valid |
| 07-fast-checks | 19.189 | 0 | 3/3 scan/review-inventory |
| 08-full-suite | 672.442 | 0 | 2,381/2,381; AC2 met |

The separate PID cleanup probe observed four children, zero survivors (exit 0).
No human-response wait occurred; the overnight premise decision remains pending.
This unresolved dispatch must not be counted as accepted work for #14.

Hosted attempts, per-job queue/setup/test/audit durations, tested-tree proof and
post-merge verdicts are recorded in the PR body to avoid an evidence-only second
CI run. Final publication checks are retained in the adjacent JSONL.
