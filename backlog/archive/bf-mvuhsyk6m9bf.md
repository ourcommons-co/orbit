---
id: BF-MVUHSYK6M9BF
title: Replace PTY fixture recorded elapsed-time ceilings with observable outcomes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: The help and BACKLOG PTY fixtures and the incomplete-registry probe retain completion, timeout diagnostics, meaningful lower bounds and containment evidence without the reported recorded wall-time ceilings.
    check:
      command: "! grep -Eq '(step_elapsed|phase_elapsed|failure.elapsed) < (12.5|13|25|12)|5 <= elapsed < 8' tests/ops-help.test.mjs tests/ops-ui.test.mjs && node --test --test-name-pattern='help PTY|BACKLOG PTY|BACKLOG.*(cumulative|slow progressing)|PTY ownership' tests/ops-help.test.mjs tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: A named R4 regression rejects the actual PTY elapsed-property ceilings and Python chained elapsed comparison with file/line diagnostics; it fails on the parent guard and preserves lower bounds and bounded readiness polls. Document the narrow lexical scope without an AST rewrite.
    check:
      command: "grep -q 'R4: PTY elapsed ceilings are rejected' tests/no-clock-coordination.test.mjs && node --test tests/no-clock-coordination.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b50-5b7c-7e23-816d-253df629425b, usage: { input: 80325, cache_read: 1292800, output: 10479 } }
---

Found during BF-MVU6H0Y1UPEM's sibling search. R4 recognizes inline clock differences and that task adds
.duration_ms properties, but these recorded real-time ceilings still evade it:

- tests/ops-help.test.mjs:241: event.step_elapsed >= 2.7 && event.step_elapsed < 12.5 in the cumulative-latency case.
- tests/ops-help.test.mjs:256-257: failure.step_elapsed >= 10 && failure.step_elapsed < 13, and
  failure.elapsed >= failure.step_elapsed && failure.elapsed < 25 in the stalled-step case.
- tests/ops-ui.test.mjs:3869: failure.phase_elapsed >= 10 && failure.phase_elapsed < 12 in the stalled BACKLOG phase.
- tests/ops-ui.test.mjs:4182: Python `assert 5 <= elapsed < 8`, where elapsed is time.monotonic() - started,
  in the incomplete PTY registry probe.

This is a source finding, not a captured runtime failure. A descheduled parent or delayed inspection can exceed
these bounds after the expected timeout/completion and cleanup. Remove only unjustified ceilings; preserve
deadlines, lower bounds, exact progress and input counts, last-progress diagnostics, registry errors and reaping.
Keep production code unchanged. Extend the existing R4 line-based rule narrowly for these reported forms and
explain its limits. Do not broaden this into general data-flow analysis or weaken containment assertions.

Related: BF-MVU6H0Y1UPEM (acceptance duration_ms forms), T-MVOB8MOJ54IP (landed BACKLOG phase budgets),
BF-MVTHB30KYNOC (separate Ops menu driver), T-MVTFIWA2UGEM (separate pty-run teardown). No ordering dependency;
coordinate changes to no-clock-coordination.test.mjs. Backlog/archive and git-log searches found no owning task
for these exact PTY ceilings.

## Tests that prove it

- Before the fix, add `R4: PTY elapsed ceilings are rejected` using the five actual expressions in
  elapsedCeiling/clockHits; record the parent failure. Assert file/line diagnostics, not only a boolean.
- Preserve accepted lower-bound and readiness-poll cases as failure-mode coverage against overbroad detection.
- Run the help/BACKLOG stalled-step and incomplete-registry negatives: they must still report their original
  budget/progress or missing-registry error and prove the owned processes ended. A ceiling's removal must not
  make a survivor or a missing timeout outcome pass.

## How

Follow the bugfix template: reproduce first, record one root-cause hypothesis and evidence, consult routed
design domains, make the smallest fixture/guard fix, rerun the regression and affected tests, search siblings
without expanding scope, and record the confirmed cause. Suite-green comes from the final PR head's ci-ok.

## Reproduction and root-cause hypothesis (2026-10-30)

Parent: `13eddcd1358dad10913dd5fcc782066c84dc6e02`. Added only the named R4 regression, then ran
`node --test --test-name-pattern='R4: PTY elapsed ceilings are rejected' tests/no-clock-coordination.test.mjs`.
Exit 1: all five input subtests failed because clockHits returned [] instead of each expected file:2 diagnostic.
The guard was unchanged from the parent, including the already-landed BF-MVU6H0Y1UPEM duration_ms coverage.

Hypothesis: the CEILING patterns at tests/no-clock-coordination.test.mjs:57-61 recognize inline JavaScript clock
differences and .duration_ms only. Recorded step_elapsed, phase_elapsed, elapsed properties and the Python
numeric chained elapsed assertion consequently evade R4. Their ceilings can fail after the fixture achieves its
required outcome when scheduling or inspection is delayed. Narrow lexical patterns should reject all five
reported expressions with file/line diagnostics while retaining lower bounds and bounded readiness polls.
Acceptance of any reported expression or rejection of the allowed cases would refute that recognition fix.

## Agent decisions

Agent decision (2026-10-30, yolo): Extend R4 for the reported event/failure elapsed properties and Python numeric chained elapsed assertion, and remove only the five reported ceilings. Why: existing timeout/completion and containment checks already prove the intended outcomes, and limiting receiver names keeps the separate Ops menu fixture out of scope. Alternatives: exempt the ceilings (rejected: retains scheduler-sensitive failures); trace arbitrary clock aliases with an AST (rejected: unnecessary scope for these lexical forms).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then domains; all used the supplied session id and --hybrid --rerank):
- project: "what broke when PTY timeout fixtures asserted elapsed-time ceilings instead of progress and process containment"
- testing-and-verification: "Prefer observable completion and process containment over recorded wall-time ceilings in PTY timeout fixtures"
- code-design-and-refactoring: "Prefer a narrow lexical extension over an AST rewrite when known elapsed comparisons evade an existing line-based guard"
- reliability-and-operations: "Prefer timeout diagnostics and no-survivor evidence over elapsed-time ceilings when delayed scheduling can postpone cleanup inspection"
- PHB8EA898F53067B36FB80-S1-BUILD_ELAPSED_CEILING_FLAKE: applied: remove the help fixture's total elapsed ceiling while retaining exact key progress and timeout evidence.
- SEAG-14-DRIVE_OUT_LARGE_TEST_FLAKINESS: applied: preserve explicit timeout/registry errors and bounded process-exit proofs in both PTY test files.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: extend the existing R4 patterns in place and document receiver/alias and multiline limits.
- none found (reliability-and-operations): returned applicability conditions concerned service dependencies, worker pools and external tools, not these PTY fixture assertions.

## Found work

BF-MVUJN80Y4JMV — Replace remaining Ops PTY elapsed aliases with observable outcomes (3 points, no
dependencies). Five r.ms ceilings remain in BACKLOG negatives, plus two ms and one diagnostic.step_elapsed
ceiling in the separate Ops menu fixture. The initial receiver-independent property matcher exposed the latter
in the R4 repository scan; the final rule deliberately recognizes event/failure only. These findings are captured
separately without changing those fixtures. The BACKLOG timestamp-identity tolerance is retained: it checks
consistency of recorded phase/total timestamps, not a ceiling on the completed operation's duration.

BF-MVUK8V4X48LA — Preserve the worktree refresh missing-acknowledgement diagnostic under delayed scheduling
(2 points, no dependencies). The affected-file run and an isolated rerun failed this untouched negative with a
generic PTY publication deadline instead of the expected wt-key-1-sent diagnostic. BF-MVT5KLOACDTI already owns
the other observed failure, the worktree picker's controlled-child-scheduling case with no initial publication.

## Confirmed cause and validation

The hypothesis held: the two narrow patterns now report file/line diagnostics for all five inputs that the
parent accepted. R4 remains line-based and explicitly does not trace other receiver names or aliases, bracket
properties, reversed comparisons or arbitrary Python expressions. Its existing duration_ms rule is preserved.
Only the five reported ceilings were removed from the fixtures. Driver/caller deadlines, meaningful lower bounds,
exact key counts, last-progress diagnostics, missing-registry error text and all process-exit checks remain.
No production code changed.

AC1's exact command passed all 25 selected tests with no skips, including the help stalled step, BACKLOG stalled
Escape phase and unpublished-registry negative. AC2's exact command passed all 15 guard tests, including the
repository scan, accepted lower bounds/readiness polls and inclusive ceiling cases. Found-work lint passed;
its non-suite criteria fail before implementation, as intended. The affected-file run completed 342/344 tests:
the two untouched worktree-picker cases named above failed, and both failed again in an isolated rerun. All
changed-fixture tests passed. The PR records these failures rather than claiming local affected-file green.
AC3 stays locally unset and is discharged only by the final PR head's required ci-ok; no local full suite is run.

Lesson: none. The violated invariant is captured by the regression and guard.
