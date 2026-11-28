# T-MV9BHCOQA6VR — program probe investigation evidence for #14

Configuration **C3**, dispatch base `a47d8f5f9ad5f655cac961cba1513b0864bf7826`,
installed revision `5a499b0685e3222500ea2373fa3eda2789b7ba99`, workflow blob
`d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`. Full-suite priority: **side**.
Only runbook #13 is implemented. No installed update, scheduler/concurrency/shard
change or successor dispatch. S1's fixture-integrity design remains applicable.

Initial task status TODO; no batch claim or conflicting worktree/PR. The dispatched
worktree's own session lock is present. The only open PR was documentation #406.
Installed base-verdict returned green for the requested base via tested-tree reuse
from run 39100992661: Ubuntu jobs 117597085897/117597085904 and macOS 117597085874,
all executing attempt 1; tested tree `c64c26bc45038f487e93f4d350cbf70b5b4c93ae`.
Setup and initial load observations are in the adjacent JSONL.

## Cause and controlled evidence

The task body records the hypothesis before runtime or fixture edits. The original
assertion at `tests/ops-program-watch.test.mjs:877` subtracted unrelated minima of
three wall-clock probe launches and three empty Node launches. Those intervals
include unequal startup, descheduling and parent resumption. Subtraction does not
identify the probe's execution cost. The adjacent in-process elapsed assertion is
also exposed to descheduling.

The first diagnostic used a test-only CommonJS preload on the **unchanged** real
`program_watch.mjs --changed` command. It recorded `process.cpuUsage()` and elapsed
time from before entry-point loading through the exit event. Attempt 01 passed:
11 probe CPU samples 14.739–16.334 ms. This was a baseline, not suite-green proof.

Attempt 02 used the same command and preload, adding only `SIGSTOP` before loading
the real entry point. A separate controller observed each PID in stopped state,
held it for 200 ms, and sent `SIGCONT`; teardown resumed any remaining owned PID.
All 11 probes remained below 50 ms CPU (30.509–49.452), while elapsed was
244.063–267.704 ms. The unchanged test failed with **305.335459 ms probe minus
59.743166 ms bare Node**. All preceding reload/tree assertions passed. This
confirms the false attribution mechanism. It does not retrospectively prove the
exact scheduling of the historical failed full run.

The retained named regression uses a real 200 ms `Atomics.wait` after the timing
preload and before CLI loading. This is an adverse non-execution interval, not a
readiness wait. Before the fix, the original fastest-of-three algorithm was
extracted into the helper and the regression failed: **235.432541 ms attributed
own cost**, elapsed 296.059208 ms (attempt 03). No runtime code changed.
After replacing that algorithm, attempt 04 passed all four scoped tests: the
controlled interval measured 43.084 ms CPU / 256.000 ms elapsed; the ordinary
probe measured 14.285 ms CPU / 13.693 ms elapsed, 37.689 ms bootstrap and 72.534 ms
parent elapsed. Actual pre-entry CPU work of at least 75 ms was rejected by the
same 50 ms assertion. Missing telemetry failed closed; malformed CLI invocation
retained exit 2, error text and empty stdout.

Commands (all attempts, including intentional red results, remain in JSONL):

- 01/02: `env -u NO_COLOR node --test --test-name-pattern='program status change probe prints' tests/ops-program-watch.test.mjs`, with the diagnostic preload, without/with controlled OS suspension.
- 03: `env -u NO_COLOR node --test --test-name-pattern='program change-probe own cost excludes' tests/ops-program-watch.test.mjs` against the extracted old measurement.
- 04: `env -u NO_COLOR node --test --test-name-pattern='program change-probe|program status change probe prints' tests/ops-program-watch.test.mjs` after the measurement fix.

## Measurement boundary and scope

`tests/helpers/cli-cost-preload.cjs` starts after Node bootstrap but before the cold
ESM entry-point graph is loaded. It measures user **plus system** CPU, including
all process threads, imports, argument parsing, filesystem work and output until
exit. A dedicated pipe carries the measurement; stdout/stderr and the filesystem
contract remain intact. One invocation is asserted, without retries or baseline
subtraction. Parent elapsed, child elapsed and bootstrap elapsed are diagnostics.
This measures own CPU execution, not an end-to-end response-time SLA: waiting for
I/O or scheduling is visible in elapsed time but is not CPU work. The in-process
probe retains its separate 50 ms own-cost assertion. Production is unchanged.

The measurement API semantics were checked against current Node documentation
through Context7 (`/nodejs/node`, process.cpuUsage, preload ordering and exit).
CPU values are user/system microseconds and may exceed wall time when multiple
threads execute. Thus the measurement does not discount parallel work.

Sibling search covered `ops/change_probe.mjs`, both watcher early-exit paths and
their tests, plus timing/minimum/subtraction patterns across `tests/` and `ops/`.
The run-browser probe has no timing subtraction; its reload, unchanged-tree and
missing-stamp assertions remain unchanged. No confirmed sibling defect to mint.

Agent decision (2026-10-18, yolo): measure the 50 ms own-cost limit directly in the cold CLI process and keep elapsed time as diagnostics. Why: controlled suspension demonstrated that independent wall-clock minima misattribute non-execution time. Alternatives: widen the limit or retry (rejected: hides the defect); time only an imported function (rejected: misses CLI/module-loading regressions).

## Validation and publication

- AC1: `node --test tests/ops-program-watch.test.mjs`, attempt 05: **48/48**, exit 0,
  62.957 s wall / 62.830 s Node. Normal probe 17.839 ms CPU; controlled pause
  49.257 ms CPU / 264.584 ms elapsed. AC1 marked when this check passed.
- Sibling: `node --test tests/ops-chain-watch.test.mjs`, attempt 06: **15/15**,
  exit 0, 16.037 s wall. This overlapped the first 16 seconds of AC1.
- Independent read-only diff review found no important issues. Its scoped run
  (attempt 07) passed **4/4**, Node duration 3.231 s; separate wall/host contention
  was not captured. Normal probe CPU 16.653 ms; controlled pause CPU 19.990 ms /
  elapsed 220.697 ms. This is additional targeted evidence, not a full suite.

Targeted checks, the one final concurrent full suite and hosted platform results
are recorded as they complete. The JSONL includes before/after load, slot holder,
queue and process-count observations; long runs add 30-second samples. These are
samples, not a complete scheduler trace. Original log hashes preserve attempt
identity. Two targeted files may overlap; no competing full suite is started.
Hosted results are recorded in the PR body to avoid evidence-only CI reruns.
Human response time is not precisely instrumented; gaps are not claimed as compute
time or accepted-work throughput. This manual dispatch is not a qualification stage.

Lesson: none — the violated measurement invariant is covered by the regression.

## Final local suite — AC2 not satisfied

Attempt 10: `orbit load run --priority side -- env -u NO_COLOR npm test`,
2026-10-18 06:11:03.846–06:23:34.772 UTC, **750.921 s wall**, Node 750.106 s,
**exit 1, 2392/2393 passed**, zero cancelled/skipped. Tested code commit `a094341`
and tree `1f5c7db7713b4417721a42d024b546701ff5728a`; runtime/test/helper files did
not change during or after this run. Evidence JSONL was appended while it ran.

All 48 program watcher cases passed under ordinary concurrent scheduling:
CLI CPU **18.679 ms**, child elapsed 38.834 ms, bootstrap 54.584 ms, parent elapsed
**127.348 ms**; in-process CPU 0.386 ms. The controlled pause used 18.770 ms CPU /
221.033 ms elapsed. Program test-file duration 91.753 s.

The sole failure was `load run serialises concurrent callers across directories,
prioritises queued programs, and lowers side niceness`, `tests/ops-load.test.mjs:359`:
`holder.json` still existed after the last caller completed (expected false, got
true). Its preceding priority/niceness/interval assertions passed. Both the slot
runtime and its tests are unchanged from the dispatch base. This is distinct from
the already repaired start-record publication case, which passed. Its root cause
is not established here; found work **BF-MVDFWPHUUV2J** records the investigation.

The installed outer slot acquired at 06:11:04.301 (0.455 s after invocation) and
released at 06:23:34.763. No holder/waiter preceded it; no sampled waiter appeared;
the final holder is absent. Thirty-second samples peaked at load1 **61.565** and
739 processes. A point-in-time ancestry sample also found CPU activity outside
the suite tree (including terminal Node processes and browser/system work).
The snapshots cannot apportion all contention or prove its cause. Raw output is
retained, with local paths redacted, in `T-MV9BHCOQA6VR-local-suite.txt`; hashes and
all slot events/samples are in JSONL.

No second suite or unrelated implementation followed. AC2 stays unmarked and the
task stays open; publication is a **draft**, not merge approval. Hosted platform
proof will be retained in the PR body and cannot replace the failed local check.
The separate found-work task is minted only. No task was dispatched.

Publication checks: attempt 11 scan/review-inventory passed 3/3 in 19.768 s.
Attempt 12 backlog lint failed because the draft found-work metadata used
`origin.by: agent` without the run/unit required by that schema. This manual
dispatch has no run/unit: restoring the mint CLI's standalone `operator` origin
fixed the metadata, without inventing a program. Attempt 13 lint passed in
0.557 s and the found-work readiness check passed. T-MV9BHCOQA6VR is routed to
operator/ops with AC1 marked and AC2 open. No code changed after the full suite.

## Follow-up holder diagnosis — no acceptance retry

At the operator's request, eight bounded diagnostic checks compared the slot on
parent `a47d8f5` and current `ccfddf4`, with no further full suite or implementation
change. The historical fixture holder/events were deleted by teardown; saved
slot events were the outer suite's. A controlled late group member reproduces
successful caller exit with retained ownership on both revisions, but the original
fixture creates no such member, so its cause and any indirect scheduling effect
of the probe changes remain unresolved. The two host peaks were a minute apart;
later ancestry snapshots establish mixed suite/other work, not peak attribution.
The full diagnosis, limitations, all eight attempts (including misplaced-injection
controls), owned-child cleanup and proposed diagnostic-only exception are in
[T-MV9BHCOQA6VR-holder-investigation.md](T-MV9BHCOQA6VR-holder-investigation.md)
and its adjacent JSONL/check outputs. #413 stays draft; AC2 stays open.

## Authorised diagnostic follow-up — acceptance held

The coordinator subsequently authorised failure-only capture in the slot fixture
and exactly one diagnostic full suite. Capture was checked red/green and with a
controlled evidence-write failure. Tested revision `b9df9b7` passed **2393/2393**,
exit 0, **716.079 s wall**, through the installed side slot at ordinary concurrency.
The slot case passed, producing no inner capture. This is non-reproduction, not a
holder fix or proof of historical causation; AC2 stays unmarked and #413 stays
draft with auto-merge off. The diagnostic revision is local, unpushed, and has no
new hosted platform proof. Exact diff, all attempts and full output are in
[T-MV9BHCOQA6VR-diagnostic-suite.md](T-MV9BHCOQA6VR-diagnostic-suite.md).

## Later coordinator acceptance disposition — 2026-10-19

After separate review of the literal criteria and diagnostic evidence, the
coordinator authorised AC2's mark and closure of **only T-MV9BHCOQA6VR**: the
normal concurrent suite passed on `b9df9b7`, alongside AC1's controlled red/green
probe proof. The earlier held-for-review wording above is retained as history.
This is not a holder fix, independence proof, broader release gate or merge
exception. BF-MVDFWPHUUV2J remains unresolved; every failed run is preserved.
Only docs/evidence/backlog changes follow the tested executable revision.
One final closing publication and normal merge are authorised after complete
final-revision CI/platform proof; no additional local suite, installed update,
CI rerun on failure or successor dispatch is authorised.
