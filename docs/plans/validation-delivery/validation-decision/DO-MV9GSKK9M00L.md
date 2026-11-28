# DO-MV9GSKK9M00L — adopting-project documentation evidence

## Status and scope

Documentation is implemented. The operator amended AC2 on 2026-10-19 to accept the exact preserved
local run with its single named BF-MVD9FJJZGLYK timeout, then close this documentation task. This
is **acceptance under a task-specific amended criterion**, not a green local full suite, a repaired
PTY defect, proven causal independence or release qualification. Every other local test and the
documentation checks must pass; final-revision required Ubuntu/macOS CI and tested-tree proof remain
mandatory before merge. The change is limited to ADAPTER guidance, runbook status, task/evidence
records and preserving #14's post-merge evidence. No runtime/test code, workflow, concurrency,
installed copy or platform placement changed.

## AC1 review

Checked the documentation against `.github/workflows/test.yml`, `chain/base-verdict.mjs`,
`docs/BATCH.md` and the final measurement. It names the six current job definitions, required PR
Ubuntu/macOS, verified exact-tested-tree main reuse, full fallback and merge-group coverage,
backlog lint/scan, revision-bound reuse switch and the reader's stricter backlog exception.
The adapter's default “not checked” result is not described as evidence; re-exporting the judge
requires matching workflow/job/artifact contracts or a project-specific implementation.
`CI_RUNNER` and self-hosting are labelled proposed. Two registrations do not create capacity.
The 729-second median and 1.70 latest-ten publication measure are scoped to the report's sample.
EN-MV9GSKJYWB8L remains BLOCKED and CH-MV9F0FMXJBYP remains DEFERRED.
The criterion presence check passed; scan/operator-docs/review-inventory passed 23/23 before the suite.

## Preserved failed local attempt — accepted by the amended AC2

One attempt at revision `902a78de02c7c9dda861f80005f1cc5c73237ef4`, tree
`143753561925c4476262d0f145b308ae99c42cf2`, using
`orbit load run --priority side -- env -u NO_COLOR npm test`:

- 2026-10-19 00:15:03.437684 to 00:26:48.964013 UTC.
- **2392/2393 passed**, one failure, zero cancelled/skipped, exit 1.
- Wrapper wall 705.523 s; test-runner duration 704770.135708 ms.
- Installed revision `5a499b0685e3222500ea2373fa3eda2789b7ba99`; worktree clean before and after.
- Slot acquired 00:15:03.853 UTC, released 00:26:48.956 UTC, no queued/wait event or competing
  slot acquisition in the captured interval. No second suite or stress/sampling workload was started.
- Load averages before: 2.428/2.663/3.831; after: 12.414/8.664/7.477. Endpoints neither locate a
  peak nor establish which processes contributed or whether contention caused the failure.

The sole failing case was `tests/ops-ui.test.mjs:2169`, “BACKLOG PTY driver rejects Opened output
from a live shell without a surviving raw-mode view”. After **15006.931 ms**, `spawnSync` returned
status `null` rather than expected `1`. The driver had printed failure JSON with `sent: true`,
`opened: false`, `escaped: false`, canonical/echo true, `send-o` at 0.0278 s, and output
`o open file` / `Opened fixture`. This is the same case and failure shape recorded by
**BF-MVD9FJJZGLYK** before this task; the historical task names driver teardown or loop overrun
as unproven possibilities. This observation does not establish which mechanism occurred.

The single isolated diagnostic of that exact case passed **1/1**, zero skips, 849.987 ms total.
Runtime/test files match #14's preceding green full-suite revision `d713155`; the intervening diff
contains only docs/backlog files. That supports a pre-existing intermittent failure, but does not
prove causal independence. No fix or new controlled reproduction is claimed. The isolated pass itself supplies no acceptance clearance; closure rests on the operator-amended criterion below.

Complete log, ledger, slot snapshots, historical task snapshot and isolated output are preserved under
`validation-closeout-2026-10-19/task15/` in the configured ideas directory. Full-suite log SHA-256:
`9e094e2c6d53ecf8c95a4c923fc48b2d0586b29b30e29d99bec4016deadd0a13`.
The failed run remains the task's local acceptance evidence. It is not pooled into #14's fixed
implementation observations or replaced by hosted success.

## Operator-amended acceptance

The operator asked to explicitly carve the known PTY timeout out of AC2 and mark the task done.
The amended criterion binds acceptance to the exact revision, counts, named case and preserved log
above. Any additional local failure is outside its scope. All differences since that tested revision
must be documentation/backlog-only. No test is disabled or filtered out of a full suite.

AC2 is now a documentation/evidence review item: its executable check runs the scan, operator-docs
and review-inventory tests. The local-failure identity and hosted proof remain explicit review items.
The audit must not classify AC2 as a green local suite or an npm-test covered dependency. AC3 separately retains the required hosted whole-suite gate and its npm-test coverage marker; that marker refers only to hosted coverage.
This supersedes the earlier unselected proposal to merge while leaving AC2 unmet. It does not extend
the earlier install-task exception, close BF-MVD9FJJZGLYK, alter #14's measured failure counts, remove
local suites, or satisfy any broader release/qualification gate.

The first publication on head `99965c25fa204de2a931cb6fe920f39077f4154c` passed all required checks
in run **39180915190**, attempt 1. Both Ubuntu functional shards and the macOS functional suite ran.
The proof judge accepted tested tree `377f26de6c9ba6f694dfa3a1827e1357ce6d6a75` and workflow blob
`d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`; Ubuntu jobs **117833311305/117833311309**, macOS
**117833311234**, all executing attempt 1. Run-created to ci-ok was 746 s. Its audit had zero task
records because that publication closed none. It is not the final closing revision's CI evidence.

The closing publication must pass the same required platform gate. Its full run, tested-tree proof,
acceptance audit and post-merge results are recorded in PR #415's Landing evidence without another
push merely to record post-merge observations. No second local full suite is required by this
amendment; the original failed log remains unchanged and is not pooled into #14's fixed sample.

The first amendment draft lacked the task kind's required suite-green criterion and backlog lint
rejected it. AC3 was added to retain that complete hosted gate explicitly; no schema rule, runtime
test or guard was changed. The local carve-out remains confined to AC2.
