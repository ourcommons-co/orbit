---
id: T-MVURL6L0CBYX
title: Reproduce and fix remaining leftover-trash recovery test stalls
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named post-claim trash recovery progress regression reproduces the remaining stalled recovery boundary on the parent and passes after the fix. Both existing one-owner and failed-delete retry scenarios retain their deletion, malformed-owner refusal and delayed-handoff assertions and the 90-second outer bound. Capture the process and phase that actually stalls before choosing a fix."
    check:
      command: "rg -qF 'post-claim trash recovery progress' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='post-claim trash recovery progress|leftover trash run|leftover trash recovery contention' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "A named post-claim trash recovery refusal case deliberately prevents the relevant progress milestone, reports the observed phase and owned processes within a bounded deadline, and proves all fixture processes end before scratch removal. It must not pass by ignoring the failure or extending the 90-second outer bound."
    check:
      command: "rg -qF 'post-claim trash recovery refusal' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='post-claim trash recovery refusal' tests/ops-worktrees.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; record the final PR head's required ci-ok evidence in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c5b-9474-78b0-b796-07d1e45b1e7e, usage: { input: 85840, cache_read: 2489344, output: 18223 } }
---

Found during T-MVUELNERO5EX's local affected-test run on 2026-10-30, based on main
194934d9 (the seedling title commit was f544e487). T-MVUHPQZ8PYFB / PR #977 is already
in this ancestry and bounds claim-lock acquisition. These failures are local; no CI
failure is claimed. The title task does not change cleanup behavior.

The run used `node --test --test-concurrency=4` on the files returned by `orbit test affected`.
A second affected run and focused title checks overlapped on the same macOS host. The first
run reported:

- `orbit wt clean: a leftover trash run logs failed deletes for retry and refuses malformed ownership`:
  94,648 ms, ETIMEDOUT, status null / SIGTERM, phase null. Before cleanup, the caller was
  a live `SNs` zsh and its child a running `RN` `/bin/sh`; run.old's owner was the caller.
  The deletion, release and handoff-release markers were false. Their stdout/stderr were sockets.
- `leftover trash recovery contention` / `one deletion after failed publisher releases the claim`:
  92,889 ms, ETIMEDOUT, phase `refused`. The stopped publisher had been released and
  `handoffRelease`, `release` and `deleting` were true. The old run's owner was a live
  `SN` zsh with a running `RN` taskpolicy child; the caller was still live. Their output
  descriptors were sockets. The fixture retained diagnostic rows and ended its owned group.

Reproduce first next to the existing cases in tests/ops-worktrees.test.mjs using
`tests/helpers/trash-recovery.mjs`. Record the exit/pipe-closure distinction, phase,
owner records, process states and last marker; retain failing-parent/passing-fix evidence.
Hypothesis to confirm or refute: the functional fixture still executes a background-priority
child that can fail to reach its next milestone under concurrent host load, independently
of the now-bounded claim lock. Confirmation needs a controlled delay at the actual stalled
boundary; evidence of a lock wait, pipe-retention-only wait or another cause refutes it.
Do not presume that taskpolicy itself is broken or change production nice/taskpolicy/ionice
policy to get a test green. Consult the routed design map after localisation and hypothesis.

Related: T-MVUHIBY1GBD8 captured the earlier load-related failures and was closed with
T-MVUHPQZ8PYFB's lock fix. BF-MVULJC6PXPT1 covers a separate foreground publication-lock
wait and is not a prerequisite. This task covers the remaining observed recovery progress
failures, not that foreground path.

Tests that prove it: use temporary HOME and scratch adopted repositories with inherited
ORBIT_* variables removed; drive the real recovery command, substitute only the confirmed
external process boundary when necessary, and use explicit progress barriers. Keep the
one-owner/delete, retry-log, malformed-owner and production-priority integration assertions.
Add the refusal negative control and assert owned-process cleanup before removing scratch.
Mint any independently confirmed siblings rather than expanding this task's scope.

## Reproduction and hypothesis (before the fix)

Parent: c6c6432dd28894786af843ce18c4e64c7d8471f8. The unchanged focused cases
passed (7 tests, 15.1 s). Added the named `post-claim trash recovery progress`
case and observer fields only; no functional fix was present.

`node --test --test-name-pattern='post-claim trash recovery progress' tests/ops-worktrees.test.mjs`
failed with exit 1. The retry subcase took 92,534 ms including teardown, retaining
its 90,000 ms command deadline. A PATH policy-child double stops immediately before
rm after probing the real claim lock from another zsh process. Snapshot:
`phase=priority-child`, `lastMarker=before-rm`, `claimFree=true`,
`exited=false`, `closed=false`, pre-cleanup status/signal null, ETIMEDOUT.
Caller/owner PID 92737 was `SNs` zsh; child PID 93055 was `TN` /bin/sh (the
controlled STOP, still niced by real nice). `run.old.pid=92737`; handoff/release/
deleting markers absent. Both processes' output descriptors were Unix sockets.
Cleanup then reaped the group; returned signal SIGTERM. This is a live-command
progress failure, not pipe retention after caller exit, and not claim-lock waiting.
The concurrent variant passed on this first attempt; that result alone is not
reproduction evidence for that subcase.

Root-cause hypothesis: the functional recovery fixture depends on host-priority
child progress at `ops/agents.zsh:1327` (gentle command before rm). The retry fixture
executes real nice plus the platform policy tool; the one-owner fixture substitutes
nice but still executes a platform policy child. A controlled stop at that external
boundary after ownership publication reproduces the remaining wait independently
of the bounded lock. Confirmation is an owned live caller waiting on that child
with the lock free; caller exit with held pipes, a held claim lock, or a different
last milestone would refute it. The retry experiment confirms this dependency;
it does not prove a defect in taskpolicy or claim to recreate host CPU starvation.
Proposed fix: isolate only the priority launch in these functional fixtures, retain
real recovery and deletion, the existing priority-argument integration assertions,
and add a withheld-deletion negative control with diagnostics and observed cleanup.

The final injection uses an explicit `priority-release` barrier: after any CONT,
the child stops again unless the marker exists. A single STOP did not reliably hold
the concurrent child's boundary. Re-running the same regression command before the
fix with that barrier failed both subcases (exit 1):

| Scenario | Duration including cleanup | Caller / owner / child | State at deadline |
| --- | --- | --- | --- |
| One owner after delayed handoff | 92,429 ms | 82233 / 83630 / 83651 | caller SNs zsh, owner RN zsh, child TN /bin/sh; handoffRelease/release/deleting true |
| Retry and malformed owners | 92,372 ms | 5189 / 5189 / 5279 | owner SNs zsh, child TN /bin/sh; handoffRelease/release/deleting false |

Both snapshots: `phase=priority-child`, `lastMarker=before-rm`, `claimFree=true`,
`exited=false`, `closed=false`, status/signal null before cleanup; output descriptors
Unix sockets. The published owner was the live sweeper, not the stopped publisher.
The helper ended each owned group. This confirms the post-claim dependency in both
scenarios. The 90-second wait was not increased.

## Fix and validation

`tests/helpers/trash-recovery.mjs` now supplies validating, argument-recording nice
and taskpolicy executables in the fixture bin. The concurrent fixture keeps its nice
barrier; both continue into the actual rm (or the retry fixture's failing-rm double).
The real `_wt_sweep_trash`, lock, owner records and log handling remain unchanged.
The existing wt-clean integration cases and priority source contracts remain intact.
The helper records caller/child, phase, last marker and separate exit/close facts.

The refusal case stops rm after the real claim and owner publication. Its 250 ms
progress budget begins only after observing the stopped child, inside the unchanged
90-second outer deadline. It asserts ETIMEDOUT, the live owner and child, free claim
lock, the retained item, and ESRCH for the caller, child and group while scratch still
exists. Fixture teardown independently verifies registered recovery groups are gone
before removing scratch, including when an assertion fails.

First passing focused run after the fix: 11 tests, exit 0, 23.1 s. The named progress
subcases took 2,960 ms and 1,397 ms; the refusal control passed in 2,527 ms. Final
criterion and affected-file results are recorded below. Suite-green remains pending
until the final PR head's required ci-ok run passes; no local full suite is run.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Consulted through the registered MCP after reproduction and the hypothesis, before
the fix. Retrieval reported JEV missing credentials and used cross-encoder order.
Queries (project first):
- project: "What broke when leftover trash recovery tests in ops-worktrees.test.mjs waited for background priority child progress?"
- testing-and-verification: "Prefer controlled external process boundaries and explicit progress barriers over host scheduling in functional tests"
- code-design-and-refactoring: "Prefer a narrow test seam at the confirmed external dependency over changing production policy to fix a flaky test"
- reliability-and-operations: "Prefer bounded progress waits with process diagnostics and verified child cleanup when a subprocess stalls"
- none found (project map): no returned applicability matched this post-claim scheduling dependency.
- AIST-S004-MOCKING_DEPTH_BALANCE: applied: isolate the external priority boundary while retaining real filesystem, lock, deletion and retry behavior.
- SEAG-13B-SEAMS_DEPENDENCY_INJECTION: not applicable: its full entry excludes dynamic function substitution; the existing shell PATH already supplies the needed seam, with no production injection framework.
- SDAE-22-SPECIFY_RETRY_RULES: applied: retain the outer deadline, give withheld progress a defined diagnostic failure, keep retry ownership/log assertions and verify cleanup before scratch removal.

## Agent decisions

Agent decision (2026-10-30, yolo): neutralize only priority launch in the functional recovery fixtures and preserve production policy. Why: controlled post-claim child delay reproduces both local stalls with the lock free and caller alive. Alternatives: change production nice/taskpolicy/ionice policy (rejected: no product-policy defect is demonstrated); extend the 90-second timeout (rejected: hides the scheduling dependency and violates the task's bound).

## Found work

Searched recovery callers and priority uses across tests and ops/agents.zsh. The two
wt-clean integration fixtures already substitute nice and taskpolicy. The foreground
publication-lock sibling remains covered by BF-MVULJC6PXPT1 (DEFERRED); this task does
not change it. No independently confirmed new sibling, and no new task minted.

Lesson: none. The violated fixture invariant is captured in the regression and
refusal tests.

Final local criteria: AC1 exact check exit 0 (9 tests, 18.7 s); AC2 exact check
exit 0 (1 test, 2.5 s). Both marked done. Affected recovery/inventory files:
`node --test tests/ops-worktrees.test.mjs tests/review-inventory.test.mjs`, exit 0
(83 tests, 97.2 s). AC3 remains locally unset; closure is proposed conditional on
the final-head ci-ok evidence recorded in the PR body.
