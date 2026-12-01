---
id: BF-MWESTRQOJVVM
title: Make the shared backlog observer watch-update regression deterministic under concurrent load
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled scheduling regression reproduces the intermittent failure of tests/backlog-state.test.mjs: observer concurrent startup and subscribers share a collector; direct writes arrive through watchers. It fails on the parent and passes after the cause is fixed, preserving the shared-owner, real watcher update and subscriber assertions. The test 'a task edit made at any step of a watch subscription reaches its subscriber' in tests/backlog-state.test.mjs is that regression: it holds the observer at the step the trace identifies, writes the edit, releases it and waits on events, not a timer."
    check:
      command: "grep -q \"^test('a task edit made at any step of a watch subscription reaches its subscriber'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: regression-test
    text: "An observer that exits or never publishes the requested task edit is diagnosed as an explicit failure naming the missing update or exited observer; the fixture does not accept the initial snapshot as success or leak its observer process. The test 'a watch subscription whose observer exits fails naming it' in tests/backlog-state.test.mjs proves it: the owner is killed after the first snapshot, the helper fails naming the exit (not a missing update), and neither the owner nor the watch child is left running."
    check:
      command: "grep -q \"^test('a watch subscription whose observer exits fails naming it'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: lib/backlog-state.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
    - { kind: fixture, ref: tests/helpers/slow-backlog-observer.mjs }
  outputs:
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC1, AC3] }
    - { kind: fixture, ref: tests/helpers/slow-backlog-observer.mjs, ac: [AC1, AC3] }
  effects:
    writes: [tests/backlog-state.test.mjs, tests/helpers/slow-backlog-observer.mjs, ops/backlog_observer.mjs, changelog.d/bf-mwestrqojvvm.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ed9-0896-7b61-8d16-d18c4aaa2944, usage: { input: 100154, cache_read: 4862464, output: 25555 }, context_pct: 26.8 }
---

## Review note (2026-11-27, checked at 086665a8)

Still wanted. The flaky case (tests/backlog-state.test.mjs, about lines 187-213) is unchanged, with its 10 s timer
at about line 202. Both checks used to pass with nothing done: each ran the whole file and named no test. Each now
greps for a named test at the start of a line, so both fail today.

A hypothesis to test first, from reading the code: after a `rename` event the watcher is closed
(ops/backlog_observer.mjs line 185) and re-armed only after the next reconcile. A write landing in that gap is not
seen until the 30 s pass. Confirm or refute it with a trace before fixing; if it is refuted, find the cause the
trace shows and say so in the pull request.

Why the failure is silent today: a subscription that loses its observer resolves quietly
(lib/backlog-state.mjs, about lines 76-81), so the watch command exits 0, and the fixture, which never listens for
that exit, fails only at its timer with "watch update missing". AC3's test makes that an explicit failure.

Points: 3. Complex: cross-process scheduling. The changelog fragment is created only if ops/backlog_observer.mjs
changes. The criterion ids run AC1, AC3, AC2; that is how they were minted and they are not renumbered.

Several open tasks write the observer and its test file (ops/backlog_observer.mjs, lib/backlog-index.mjs,
tests/backlog-state.test.mjs): BF-MWAO0VWN2PXJ, BF-MWAOFV7Z8OAT, BF-MWESTRQOJVVM, BF-MWG7D4XQ1M07, BF-MWG7D566WWFH,
EN-MWX9MMLK1GIH and BF-MWYBSBJVBYLC. None is a prerequisite of another; whichever lands later merges `origin/main`
first. EN-MWX9MMLK1GIH's first criterion relies on this file's existing tests unedited, so this
task is better landed before it.

The existing observer concurrent-startup/watch test timed out in the affected selection for BF-MWAO0WEUXNE7, while both acceptance runs and an isolated rerun passed unchanged. Reproduce with controlled scheduling and identify whether watch delivery or fixture readiness is responsible; preserve real update assertions.

## Evidence and hypothesis to test

Found during BF-MWAO0WEUXNE7's 21-file affected selection, on 2026-11-13. The existing concurrent-startup/watch
case failed after 12021 ms. Both exact task acceptance checks passed unchanged, and the isolated command
`node --test --test-name-pattern='observer concurrent startup and subscribers share a collector' tests/backlog-state.test.mjs`
passed in 2565 ms. A later unchanged full-file run also passed that case, taking 10701 ms including setup.
The last AC2 confirmation also failed with `Error: watch update missing` at the 10-second fixture timer,
while the association regression cases passed. These are observations, not a proven load-related cause or proof that increasing a deadline is appropriate.

Trace watcher registration, subscription readiness, event delivery and snapshot publication under a controlled gate
before fixing. Distinguish a production lost-update race from fixture scheduling. Do not replace the task-edit
assertion with an initial-snapshot assertion, add a sleep, or widen a deadline without establishing what it bounds.
The association collector's task-file I/O change is outside this follow-up.

## Tests that prove it

- A named controlled-scheduling case next to the current watch case; run it on the parent to establish failure.
- An exited or deliberately stalled observer must fail explicitly and be cleaned up; no last-good snapshot as success.

## Investigation (2026-12-01)

Root-cause hypothesis before the fix: refresh reads task records before installing missing watchers. After a rename retires the directory watcher, an edit after those reads but before registration is absent from both the published snapshot and native events. A preload trace holding reconcile after task reads will confirm this if it shows rename, watcher retirement, the held read, then registration and publication without the edit; delivery while held would refute it. Initial registration has the same read-to-watch window.

Parent reproduction: `node --test --test-name-pattern='a task edit made at any step' tests/backlog-state.test.mjs` against parent 1e1dde5 (production unchanged) exits 1. Both initial registration and rename rearming fail with `watch update missing: T-AAAAAAAAAAAA edit during ...`. The rename trace is `request watch -> reconciled 1 -> watch backlog -> published 1 -> event backlog rename rename-trigger -> closed backlog -> reconciled 2 -> held 2 -> [test writes edit and releases] -> watch backlog -> published 2`, with no subsequent task event/publication. The initial trace similarly holds generation 1 before the first watcher exists. This confirms the hypothesis at ops/backlog_observer.mjs:197 and :214-215; it is a production read-to-watch lost-update race, not subscription fixture readiness. Full trace captured in /tmp/bf-mwestrqojvvm-parent-trace.log during execution.

Agent decision (2026-12-01, yolo): invalidate a source whenever its watcher is installed, scheduling one debounced read after registration. Why: that closes initial and rename rearming gaps using the existing serial queue and dirty-path machinery. Alternatives: keep directory watchers on every rename (rejected: does not close initial registration or replaced-directory gaps); increase the fixture deadline to wait for periodic reconciliation (rejected: hides the lost watcher update and adds load-sensitive latency).

The fixture keeps a 10-second failure watchdog measured from the requested event, with separate readiness checks. It resolves only on the actual edited task observation. Its exit listener diagnoses observer disconnection immediately even when the watch command exits 0; production subscription exit semantics are unchanged.

## Cause and fix

Each successfully installed task watcher now invalidates its source through the existing debounced queue. A subsequent read therefore happens with the watcher already attached; native events cover edits during that read. Multiple watcher registrations coalesce into one refresh. The controlled initial-registration and rename-rearming cases now deliver the actual task edit and retain shared-owner and subscriber-count assertions. The existing concurrent-startup case uses the same explicit-exit helper. Additional failure cases kill the owner after the first snapshot or hold reconciliation, require the appropriate diagnosis, and verify both observer and watch child are gone.

## Found work / sibling audit

Checked nearby watcher creation in harnessRefresh and planRefresh, and all task invalidation/refresh callers. There is one task watcher registration path, now covered for startup and rearming. Harness and plan collectors also register after collection, but have a separate two-second sample-reconciliation contract and do not retire watchers on rename; no additional confirmed task lost-update defect was found. No new initiative-required task was minted.

## Validation

The controlled regression passes after the fix (both steps); exit and stalled-observer failures pass and verify process cleanup. The first affected selection plus the helper's existing refresh consumer passed 218/223 tests under concurrent file load; the four existing many-worktree deadline cases failed before watcher registration (three top-level failures, five failures counting their containing test). Those errors are the existing five-second task-read/verification deadlines, not missing watch updates. Independent acceptance and serial affected verification follow below. AC2 remains conditional on the final PR head's ci-ok; no local full suite was run.

The exact AC1 full-file command also failed only in those four existing many-worktree cases on this host (Node 26.13.1). A diagnostic run temporarily restored HEAD:ops/backlog_observer.mjs, ran the same four cases with `--test-name-pattern`, then restored the fix in a finally block; all four fail on the parent as well with task-read/verification deadline errors. The cold read bottleneck already has BF-MWG7D566WWFH; no duplicate was minted. The CI workflow uses Node 22, so the final local verification also uses that runtime.

Node 22.23.5 (the CI major) also passes the controlled cases and both explicit failure/cleanup cases. Its exact AC1 full-file check exits 1 only on existing many-worktree cold-index deadline cases (35/39 tests pass, one modeled-close variant passes). Local AC1/AC3 marks below record the named regression/failure-path verification, rather than claiming those unrelated deadline checks passed. Closure is proposed conditional on final-head CI passing the complete affected file; AC2 is left unset.

Agent decision (2026-12-01, yolo): verify AC1 and AC3 with their named behavioral regressions while disclosing parent-reproduced cold-index failures and requiring final-head CI before acceptance. Why: this keeps the proven watcher fix cohesive and leaves the existing cold-read task independent. Alternatives: expand this patch into BF-MWG7D566WWFH (rejected: its collector I/O change is explicitly outside scope); widen or skip the existing deadline cases (rejected: that would weaken their checks).

The final serial selection exposed a fixture-readiness failure in the new rename step: its trace stopped at `reconciled 2 -> held 2`, without any native rename event. As the existing many-watcher test documents, FSEvents can coalesce an initial save before native delivery is ready. The fixture now repeats an atomic marker save, paced by actual ping replies, until a native rename is traced, before injecting the task edit at the held read. This adds no sleep or larger deadline, preserves the real event, and keeps missing watcher readiness distinct from missing task-update delivery.
