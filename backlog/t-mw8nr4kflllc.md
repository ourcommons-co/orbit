---
id: T-MW8NR4KFLLLC
title: Wait for detached dispatch writers before sibling test fixture cleanup
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-09
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
    - { kind: path, ref: tests/helpers/drain-fixture.mjs }
    - { kind: path, ref: tests/helpers/provider-launch.mjs }
  outputs:
    - { kind: path, ref: tests/router-gate-exceptions.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/dispatch-headless.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/drain-prelaunch.test.mjs, ac: [AC1] }
  effects:
    writes:
      - tests/router-gate-exceptions.test.mjs
      - tests/dispatch-headless.test.mjs
      - tests/drain-prelaunch.test.mjs
      - backlog/t-mw8nr4kflllc.md
      - tests/fixtures/review-coverage-extra/dispatch-writer-cleanup.json
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "router-gate-exceptions and dispatch-headless fixtures wait boundedly for detached writers before deleting their folders, including failed-assertion cleanup; a named delayed-writer case demonstrates the old unsafe ordering and passes after the fix. Missing completion reports a bounded failure."
    check: { command: "node --test tests/router-gate-exceptions.test.mjs tests/dispatch-headless.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, evidenced by the final PR head's ci-ok."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1e3fe-b3f2-7b53-8053-bbe71ddb1bdd, usage: { input: 108106, cache_read: 3292928, output: 15265 }, context_pct: 27 }
---

Found while fixing T-MW7AP1T5BGQ3. tests/router-gate-exceptions.test.mjs:199-205 starts the headless launcher,
reads run.json and returns without waiting for exit.json; its t.after removes state with retries. This is the same
race as router-gates. tests/dispatch-headless.test.mjs:60-64 releases waiting stubs, sleeps 300ms, then removes
base; tests that return while a monitor runs (and assertion failures before existing waits) depend on that delay.

Hypothesis: monitor output writes race recursive removal. Inspect ops/dispatch_headless.mjs's documented completion
marker; use bounded completion waits and process ownership for abnormal paths, not longer sleeps or retries.
Keep production behavior unchanged; coordinate any production-file need with router PR #1208.

Reproduce first with a named delayed-writer lifecycle case next to the affected tests; show that cleanup cannot
remove the folder before writer completion. Include a missing-completion failure case with bounded diagnostics.
Consult routed design domains before fixing, record evidence and cause, then run the named tests and 10 repeated
runs under orbit load run --priority side if the original ENOTEMPTY cannot be produced on demand. Search callers
for siblings without expanding scope. Whole-suite evidence comes from CI, not a local npm test.

Additional caller to cover: tests/drain-prelaunch.test.mjs:184-197 waits for the stub's session record, then checks
a refused second launch, but never awaits the first monitor's exit.json. Its drainProject/backlog fixture removes
base in t.after. Include this caller in the regression check (`node --test tests/drain-prelaunch.test.mjs`) and
verify its first launch has completed before teardown even when a following assertion fails.

## Verified spec scope (2026-11-16)

The proposed writes are confined to the three test callers. The headless helper in tests/router-gate-exceptions.test.mjs already waits for waitExit and exit.json on success; preserve that and cover abnormal cleanup. tests/dispatch-headless.test.mjs still sleeps 300 ms before removal, and tests/drain-prelaunch.test.mjs still awaits the session without awaiting monitor completion. Reuse the existing ownership helpers and ops/dispatch_headless.mjs completion contract without changing production routing or launch behavior.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.

## Reproduction and hypothesis (2026-11-16)

Before the fixture fix, `node --test --test-name-pattern='delayed writer' tests/dispatch-headless.test.mjs`
failed at “cleanup must retain the folder while the delayed writer is active”. The provider is released at teardown
but delays its final output for 800 ms; fixture cleanup's 300 ms nap removes the folder first (lines 61–65 in the parent).
This deterministically reproduces unsafe ordering, not the filesystem-dependent ENOTEMPTY symptom.

Root-cause hypothesis: caller teardown treats launch/session readiness or elapsed time as detached monitor completion.
An assertion can skip success-path waits, leaving the monitor writing into a removed fixture. Confirm with the named
lifecycle test passing after teardown waits for exit.json and monitor exit; refute if removal still precedes completion.
Production publishes exit.json after evidence/final output (ops/dispatch_headless.mjs:511), then calls completeWorker;
therefore also await monitor exit before removing HOME/project/state. Own launched groups before any assertions so
missing completion can fail boundedly and kill/reap the group before removal. No production writes are needed.

## Scope characterization update (2026-11-16)

The affected review-inventory R16 check reports three missing import-selection edges after reusing endGroups and
waitExit in the callers. Add tests/fixtures/review-coverage-extra/dispatch-writer-cleanup.json solely to declare those
helper-to-caller coverage edges; no runtime or shared-helper writes are needed. The no-clock check also requires an
explicit reason for the missing-completion test's real deadline ceiling; the ceiling tests the bound itself.

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when detached dispatch test fixture cleanup preceded monitor completion"; "Prefer completion handshakes over sleeps when testing detached writer teardown"; "Prefer existing process ownership helpers over new abstractions when fixing fixture teardown"; "Prefer bounded completion waits and owned process termination when detached writers fail to complete"
- PH063C1DBE20A6F7AC6680-S1-WAIT_FOR_WRITERS_BEFORE_FIXTURE_REMOVAL: applied: all three callers await writer completion before removing fixtures.
- SEAG-14-SPEED_UP_LARGE_TESTS: applied: dispatch teardown polls exit.json instead of sleeping 300 ms; lifecycle providers use explicit release gates.
- SEAG-09-CODE_IS_A_LIABILITY: applied: reuse waitExit and endGroups without a new shared lifecycle framework.
- SDAE-22-SPECIFY_RETRY_RULES: applied: bounded completion waits report the run path and monitor; finally ends owned groups before removal.

## Cause and sibling audit

Confirmed cause: readiness is earlier than completion, and successful-body waits are skipped when assertions fail.
Dispatch teardown now releases held providers, waits for each owned launch's exit.json and monitor exit, and uses
endGroups before removal on both normal and abnormal paths. Router preserves its success wait and adds an early
completion/ownership hook before project/HOME/state removal. Drain defers backlog-fixture removal until the first
launch's marker and monitor exit; a release-gated provider proves session readiness is insufficient, including the
following-assertion failure case. The dispatch delayed-writer regression now uses a finish-file handshake so runner
slowness cannot accidentally satisfy its completion condition. Missing completion names the run, PID and stderr.

Searched direct dispatch_headless callers throughout tests. router-gates, router-launch-log, router-launch-record,
router-dispatch-decision, drain-report-back and mirror-dispatch already explicitly wait or own launched groups;
synchronous monitor callers need no detached wait. No additional missing-success-completion sibling found, and no
production scope expansion. Assertion-path hardening elsewhere was not claimed as verified by this task.

Agent decision (2026-11-16, yolo): retain caller-local completion hooks and reuse waitExit/endGroups. Why: fixes the three verified callers without altering production behavior or shared fixture contracts. Alternatives: increase cleanup sleeps/retries (rejected: gives no writer ordering); introduce a new shared lifecycle API (rejected: expands scope and caller migration without need).

Lesson: none (the lifecycle invariant is covered by regression tests).

## Validation and proposed closure

AC1 passed: `node --test tests/router-gate-exceptions.test.mjs tests/dispatch-headless.test.mjs` (49 tests),
plus `node --test tests/drain-prelaunch.test.mjs` (22 tests). The named delayed-writer, missing-completion,
router failed-assertion and both real drain launch cases passed ten consecutive repetitions under
`orbit load run --priority side` (50 lifecycle test executions). The original ENOTEMPTY was not reproduced on demand;
the deterministic ordering failure above supplies the before-fix evidence. Affected checks were run, with the missing
coverage edges and clock-bound annotation corrected locally. No local whole-suite run was made. AC2 remains unset;
DONE is proposed closure conditional on final-head ci-ok and merge, with CI evidence recorded in the PR body.
