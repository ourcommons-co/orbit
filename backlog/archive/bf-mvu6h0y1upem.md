---
id: BF-MVU6H0Y1UPEM
title: Replace acceptance fixture elapsed-time ceilings with observable outcomes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: The acceptance timeout fixtures assert timeout/pass outcomes, marker completion and containment without ceilings on real duration_ms; the prior 3000 ms and 15000 ms ceilings are absent.
    check:
      command: "! grep -Eq 'duration_ms[^;]*< *(3000|15000)' tests/acceptance-timeout.test.mjs tests/acceptance-evidence.test.mjs && node --test tests/acceptance-timeout.test.mjs tests/acceptance-evidence.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: A named R4 regression rejects a ceiling on a recorded real duration such as ac.duration_ms while allowing a duration lower bound and bounded readiness polling; the regression fails on the parent guard.
    check:
      command: "grep -q 'R4: duration ceilings are rejected' tests/no-clock-coordination.test.mjs && node --test tests/no-clock-coordination.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b20-7131-7032-9258-8104a3a87939, usage: { input: 79340, cache_read: 972672, output: 8239 } }
---

Found while implementing T-MVTFHYOKJ3L5. Two nearby assertions still bound elapsed wall time:
`tests/acceptance-timeout.test.mjs`, "audit honors a declared budget beyond a shortened default and writes revision
and suite provenance", requires `record.criteria[0].duration_ms < 3000`; `tests/acceptance-evidence.test.mjs`,
"a check past the timeout is killed with its whole process group and recorded as timed out", requires
`ac.duration_ms < 15000`. A delayed host or post-kill inspection can exceed a ceiling despite the asserted outcome
and cleanup being correct. The R4 static guard only recognizes inline Date.now()/performance.now() differences,
so it misses recorded duration fields.

Remove these ceilings in favor of the existing pass/timeout, finished-marker and no-survivor assertions; preserve
any meaningful lower bounds. Extend the guard narrowly to recognize these recorded duration ceilings and explain
the scope of that detection. Do not alter production timeout semantics or expand this into an AST rewrite.

Related: T-MVNF9LUWJEBU introduced R4; T-MVTFHYOKJ3L5 removes the REFRESH ceiling and fixes descendant startup
fixtures. Neither is an ordering dependency; coordinate edits to acceptance-timeout.test.mjs.

## Tests that prove it

- First add `R4: duration ceilings are rejected` with the two actual expressions as inputs to elapsedCeiling/clockHits,
  and run it on the parent guard: expected failure because the expressions are currently accepted.
- The rejection must report the file and line; lower-bound-only duration assertions and a bounded readiness poll
  must remain accepted. Keep this failure-mode coverage alongside the existing clock guard tests.
- Run the two acceptance files after removing ceilings, retaining their timeout evidence and containment checks.

## How

Follow the bugfix template: reproduce first, record one root-cause hypothesis and evidence, consult routed design
domains, make the smallest fix, rerun the regression and affected files, search for siblings without expanding
scope, and record the confirmed cause. Suite-green comes from the final PR head's ci-ok.

## Reproduction and root-cause hypothesis (2026-10-30)

Parent: `e98e1ef4bdc7a71f8078140a1fb856bff0480379`. Added only the named R4 regression, then ran
`node --test --test-name-pattern='R4: duration ceilings are rejected' tests/no-clock-coordination.test.mjs`.
It exited 1: both acceptance-file subtests failed because `elapsedCeiling` returned false for their actual
combined lower/upper-bound expressions. The guard was unchanged from the parent for this run.

Hypothesis: `tests/no-clock-coordination.test.mjs:52-57` recognizes only inline Date.now()/performance.now()
differences; it cannot recognize the same real elapsed time stored in a duration_ms property. The ceilings at
`tests/acceptance-timeout.test.mjs:151` and `tests/acceptance-evidence.test.mjs:631` consequently evade R4 and
can fail after successful completion or timeout cleanup on a delayed host. A narrow property comparison pattern
should reject both inputs and report file/line while preserving lower bounds and readiness polls. If those
inputs remain accepted, or the allowed examples become hits, that would refute the proposed recognition fix.

## Agent decisions

Agent decision (2026-10-30, yolo): Extend the existing line-based guard to literal upper-bound comparisons on .duration_ms properties and remove only the two fixture ceilings. Why: this catches the reported recorded-duration shape while preserving existing observable evidence and lower bounds. Alternatives: add exemptions for these assertions (rejected: retains load-sensitive failures); replace the guard with an AST and duration data-flow analysis (rejected: unnecessary scope and complexity for two explicit property comparisons).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then domains; all used the supplied session id and --hybrid --rerank):
- project: "what broke when acceptance timeout fixtures asserted elapsed duration ceilings instead of completion and containment"
- testing-and-verification: "Prefer observable completion and containment outcomes over recorded wall-time ceilings in timeout fixtures"
- code-design-and-refactoring: "Prefer a narrow line-based guard extension over an AST rewrite when two recorded duration comparisons evade an existing static rule"
- reliability-and-operations: "Prefer timeout outcomes and no-survivor checks over elapsed-time ceilings when host scheduling and post-kill inspection can delay completion"
- PHB8EA898F53067B36FB80-S1-BUILD_ELAPSED_CEILING_FLAKE: applied: remove the two acceptance subprocess elapsed ceilings while retaining outcomes and lower bounds.
- SEAG-14-DRIVE_OUT_LARGE_TEST_FLAKINESS: applied: keep explicit pass/timeout evidence, finished markers and bounded containment probes in both acceptance fixtures.
- SEAG-15-PREFER_INCREMENTAL_IN_PLACE: applied: one additional duration-property pattern in the existing R4 guard, with documented line-based scope.
- AAPM-S009-TIMEOUT_CANCELLATION_CLEANUP: applied: preserve no-survivor and did-not-finish checks and all existing production deadlines.

## Confirmed cause and validation

The hypothesis held: adding the .duration_ms literal comparison pattern makes both previously failing expressions
produce a file-and-line diagnostic. The full guard file passes 9 tests, including the repository scan. The named
regression also preserves lower-bound-only assertions, a bounded readiness poll, duration-to-duration ordering,
similarly named properties and explicit clock/performance exemptions; inclusive literal ceilings are rejected.
The guard remains deliberately lexical: aliases, bracket property access and reversed comparisons are not traced.
No production timeout logic or fixture startup/teardown behavior changed.

AC1's full command passed all 92 acceptance tests. AC2's full command passed all 9 guard tests. The remaining
affected backlog-lint, operator-docs and review-inventory files passed 124 tests. AC3 stays locally unset and
will be discharged by the final PR head's required ci-ok run; no local full suite was run.

## Found work

BF-MVUHSYK6M9BF — Replace PTY fixture recorded elapsed-time ceilings with observable outcomes (3 points,
no dependencies). A broader elapsed-field search found ceilings on step_elapsed, phase_elapsed and elapsed in
tests/ops-help.test.mjs and tests/ops-ui.test.mjs; these are recorded for separate work, not changed here.
The duration_ms comparison search found only the two assigned ceilings, regression strings and
tests/helpers/ci-shard.mjs's property-to-property ordering, which is not a literal elapsed ceiling.
T-MVTFHYOKJ3L5 is already in the parent; its readiness and containment changes are preserved.

Lesson: none. The violated invariant is captured by the R4 regression and guard.
