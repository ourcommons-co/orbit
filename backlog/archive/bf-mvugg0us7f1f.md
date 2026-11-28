---
id: BF-MVUGG0US7F1F
title: Register siblingPicker PTY sessions from the MINT fixture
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
    text: A controlled writer in another process group of the MINT siblingPicker PTY session is ended before zshFixture scratch deletion after ordinary return, driver deadline and caller kill. Each named case fails on the parent where fx.env omits OPEN_VIEW_SESSIONS; an unrelated sentinel survives.
    check:
      command: test -f tests/mint-sibling-pty-teardown.test.mjs && node --test tests/mint-sibling-pty-teardown.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: An ownership query failure preserves scratch and reports the failure; a MINT driver exiting before a background job starts cleans up successfully. Existing MINT and other sibling picker behavior stays intact.
    check:
      command: test -f tests/mint-sibling-pty-teardown.test.mjs && node --test tests/mint-sibling-pty-teardown.test.mjs tests/ops-backlog.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18c06-5b72-7440-84dd-e3f94d1c8395, usage: { input: 142216, cache_read: 6293888, output: 19502 } }
---

Found during T-MVTFIWA2UGEM's sibling search; structural ownership gap, not observed failing in existing tests.

`tests/ops-backlog.test.mjs`'s three "sibling producer: MINT work type retains raw mode" cases create their
`fx` with local `zshFixture` and pass it to `siblingPicker`. Unlike `openViewFixture` used by the other sibling
picker tests, this fixture's returned `fx.env` has no `OPEN_VIEW_SESSIONS`. `tests/helpers/sibling-producer-fixture.mjs`
spreads that environment into the Python driver's spawn. `sibling-producer-pty.py` already calls
`open_view_processes.fork()`, but without the registry variable it records nothing. Its leader-group cleanup
cannot own a background job in another group after ordinary return, its deadline or the caller timeout.
T-MVTFIWA2UGEM gives zshFixture a session cleanup for `pty-run.py`; its `runTty` sets the registry only for that
launch, so siblingPicker still receives no registry. The fix can stand alone using the established session-owner
pattern; it does not require that task to land first.

Root-cause hypothesis: ownership is lost at the zshFixture-to-siblingPicker environment boundary. Confirm with a
controlled writer in a separate group of the actual MINT picker session, recording pid/pgid/sid outside scratch.
Refute if the writer is already registered and ended before removal. Reproduce before changing the fixture.

Use the existing registered fork and an owner that outlives the driver. Consider exposing the fixture's registry
in the environment supplied to siblingPicker, while composing cleanup with existing ownedProcesses/removeAfterScans.
Do not alter production MINT UI, unrelated sibling timing, or deadlines to make the regression pass.

Tests to write in `tests/mint-sibling-pty-teardown.test.mjs`: three separately named ordinary-return, driver-deadline
and caller-kill cases. A writer publishes identity atomically outside scratch, waits for a release file, then
recreates scratch until killed; assert it is ended at the removal callback, the scratch stays absent, and an
unrelated sentinel survives. Include an empty/no-job path and inject a failed process ownership query, requiring
scratch retention and successful cleanup only after a later valid query. Follow the controlled fixture patterns in
`tests/pty-run-teardown.test.mjs`, `tests/ops-menu-pty-teardown.test.mjs` and `tests/open-view-teardown.test.mjs`.

Related: BF-MVOJV9N9C63J originally registered the sibling driver's sessions for openViewFixture;
T-MVTFIWA2UGEM owns the separate pty-run.py driver. Consult the bugfix design-map routing after reproduction and
hypothesis, record cause and evidence here, and retain the failing-parent/passing-fix regression. Local targeted
criteria precede proposed closure; suite-green remains pending until the final PR head's ci-ok passes.

## Reproduction and root cause (2026-10-30)

Parent: `194934d98beeefdf212ef8e11ed8a6514faae389`. Before any ownership fix, mechanically extracted the existing
`zshFixture` / `removeAfterScans` into `tests/helpers/backlog-zsh-fixture.mjs` so both the original MINT tests and
this regression use the same fixture. Its ledger stays supplied by the original caller; cleanup and environment
were unchanged. A removal callback exposes the exact boundary without replacing the scan wait.

Command: `node --test tests/mint-sibling-pty-teardown.test.mjs`.
The ordinary-return, driver-deadline and caller-kill cases each failed with `owned writer still running at removal`.
Their atomically published identities were respectively pid/pgid/sid `63019/63019/62911`, `63404/63404/63266`,
and `64892/64892/64734`; every diagnostic said `registry: (no registry)`. Each writer acknowledged publication
only after the driver ended and the test released it. The no-job case passed. Emergency cleanup uses a registry
outside scratch to contain even the failing parent runs.

Hypothesis confirmed: ownership is lost at the fixture-to-siblingPicker environment boundary. Parent
`tests/ops-backlog.test.mjs:1483` owns only explicitly tracked groups and removes through `removeAfterScans`;
its environment at line 1507 has no session registry. `tests/helpers/sibling-producer-fixture.mjs:57` forwards
that environment. `tests/helpers/open_view_processes.py:17` registers only when `OPEN_VIEW_SESSIONS` is set;
`sibling-producer-pty.py` finally kills only the leader group. The controlled writer's different pgid and live
state at removal confirm this; an already registered, ended writer would have refuted it.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries (project first, then one per routed domain; hybrid/rerank with the dispatch session id):
- Project: `What broke when siblingPicker and zshFixture PTY session cleanup changed?`
- Testing: `Prefer controlled real PTY writers and removal-boundary assertions over timing retries when proving session teardown`
- Code design: `Prefer a shared fixture owner over duplicated cleanup when callers pass a session registry across an environment boundary`
- Reliability: `Prefer retaining scratch on an unknown process ownership query over deleting resources before owned sessions are proven ended`
- PH882303D25C89E8C82A50-S1-ZSHFIXTURE_ENOTEMPTY_ORPHANED_WRITER: applied: session cleanup precedes the removal callback in backlog-zsh-fixture.mjs; no retry increase.
- SEAG-13B-REALISM_OVER_ISOLATION: applied: regression runs siblingPicker, real MINT work-type fzf, Python fork and OS process queries.
- REF-03-ELIMINATE_DUPLICATED_CODE: applied: original backlog callers and teardown regression share the extracted fixture instead of copying it.
- CLAG-03-DEFER_CLEANUP_AVOID_OS_EXIT: applied: the fixture after-hook owns cleanup after ordinary return, deadline and caller kill; failed inspection retains scratch for a later valid attempt.
Four fitting entries read in total, two in testing and one in each other domain. No additional searches.

## Fix and scope

The shared fixture now exposes `OPEN_VIEW_SESSIONS` in `fx.env`. The sibling driver's existing registered fork
therefore records the PTY before it can create jobs. The fixture's `ownedProcesses` removal callback ends those
sessions through the established Python owner, asserts successful inspection/cleanup, then calls the unchanged
`removeAfterScans`. This owner survives driver exit and outer cancellation. No production UI, sibling driver,
picker timing or deadline changed.

Agent decision (2026-10-30, yolo): share zshFixture with the regression and compose session cleanup inside its existing removal callback. Why: the test exercises the actual MINT fixture boundary and keeps group/scan ownership in one path. Alternatives: copy the fixture into the regression (rejected: a copy could pass without protecting MINT callers); change siblingPicker to own cleanup itself (rejected: the caller must retain ownership after driver cancellation and scratch belongs to the fixture).

## Sibling search / Found work

Searched all `siblingPicker` callers and PTY fork/registry sites. Other sibling callers use `openViewFixture`
directly or through `remainingProducerFixture`, which already exports the registry and owns cleanup.
The separate unregistered `pty-run.py` path remains covered by existing task T-MVTFIWA2UGEM / PR #966;
its backlog zshFixture runner now lives in `tests/helpers/backlog-zsh-fixture.mjs`. No new found-work row.

Lesson: none — the violated ownership invariant is retained as a regression test.

## Local validation / proposed closure

- AC1 command passed: 5 tests, 0 failures. All three writer cases were red before the fix and green after it.
- AC2 command passed: 341 tests, 0 failures, covering the regression plus unchanged backlog and UI behavior.
- `orbit test affected` selected backlog-lint, mint-sibling-pty-teardown, operator-docs, ops-backlog,
  ops-test-affected, review-inventory and test-affected; the listed files passed together: 357 tests, 0 failures.
- Static safety, environment isolation and coverage routing passed: 53 tests, 0 failures.
- Backlog lint passed; PR design-map record passed format validation and resolved all four codes.

Closure is proposed conditional on the final PR head's required `ci-ok` success and merge. AC3's `npm test`
command is unchanged and its local mark remains unset; the suite is run through CI, not locally.
