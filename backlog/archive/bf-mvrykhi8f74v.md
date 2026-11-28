---
id: BF-MVRYKHI8F74V
title: Avoid already-passes warnings for node test checks with missing operands
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With only tests/a.test.mjs present, lint --run-checks --strict for a TODO task checking node --test tests/a.test.mjs tests/missing.test.mjs does not report that criterion as already passing. A named fixture regression fails on the parent under Node 26 and passes after the fix."
    check:
      command: "grep -q 'run-checks does not call a missing node test operand already passing' tests/backlog-lint.test.mjs && node --test tests/backlog-lint.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Plain lint stays clean for TODO tasks naming future files, real passing checks still warn, and quoted paths, globs and Node option values do not become false missing-file reports."
    check:
      command: node --test tests/backlog-lint.test.mjs tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18231-d3dc-74c0-82e8-4b7c0a055118, usage: { input: 110459, cache_read: 1821824, output: 10972 } }
---

Sibling of BF-MVR13EOVH409: lint --run-checks trusts the exit code and can warn that a TODO check already passes when Node 26 silently skips a missing operand.

## Scope and hypothesis

`ops/backlog_cli.mjs` `checkStrength` calls `criterionExit` and warns solely when the exit equals the expected
exit. Node 26 returns zero for `node --test tests/a.test.mjs tests/missing.test.mjs` with only the first file
present. In strict mode this warning incorrectly rejects the task. The acceptance audit now validates literal
operands, but the open-task check-strength probe remains unchanged by BF-MVR13EOVH409.

Confirmed on Node v26.3.0 with a temporary adopted git project, one passing `tests/a.test.mjs`, and a TODO
bugfix task with the command above: `node ops/backlog_cli.mjs lint --run-checks --strict --json` exits 1 with
`{"ok":false,"data":["check already passes: BF-000000000001 AC1"]}` despite the missing second operand.

Reproduce first through the isolated `project(t)` fixture in `tests/backlog-lint.test.mjs`, clearing inherited
`NODE_TEST_CONTEXT` so nested Node tests run. Inspect JSON warnings for the named criterion before implementing.
Consider sharing the audit's operand validation without changing shape-only lint or broadening supported shell
syntax. `done` only changes task state and does not execute checks; adding execution there is out of scope.

## Tests that prove it

- Named regression: `run-checks does not call a missing node test operand already passing`, using the exact
  existing-plus-missing input and asserting both warning absence and strict success; prove red on Node 26 first.
- Failure/compatibility cases: a fully missing operand, quoted paths, matching globs and pattern/reporter values;
  preserve existing genuine-passing warnings and plain TODO lint with a future file.

## Investigation

Reproduced before changing production code on Node v26.3.0 with:
`node --test --test-name-pattern='run-checks does not call a missing node test operand already passing' tests/backlog-lint.test.mjs`.
The named fixture failed (exit 1), showing JSON
`{"ok":false,"data":["check already passes: T-000000000001 MISSING"]}`.
The fixture clears inherited `NODE_TEST_CONTEXT` so its nested test command executes.

Root-cause hypothesis: `checkStrength` (`ops/backlog_cli.mjs:462-464` before the fix) equates
the expected exit with complete evidence, even when Node silently skips a missing literal operand.
The audit already calls `missingNodeTestFiles` after execution (`ops/acceptance_evidence.mjs:455`).
Sharing that validation before emitting an already-passes warning should suppress the false positive.
Confirmation requires the exact regression to turn green while real passing checks, quoted paths,
matching globs and option values still warn, and shape-only lint accepts future files.
If those checks fail, this hypothesis or its proposed application needs revisiting.

Confirmed on parent `c88d8d64563c130507e8134add6af1a6bb87cbc8`: the exact regression and
the quoted/missing failure test fail, while the valid-input compatibility test passes.
After exporting the existing helper and applying it to the expected-exit warning branch,
`node --test --test-name-pattern='run-checks.*node test' tests/backlog-lint.test.mjs`
passes all three tests on Node v26.3.0. Validation remains after execution, as in the audit,
and does not affect shape lint, check execution, timeouts, or the supported shell grammar.

## Agent decisions

Agent decision (2026-10-28, yolo): Export and reuse the audit's literal-operand validator after check execution. Why: it fixes the proven false warning with one shared parser and preserves command side effects. Alternatives: duplicate validation in lint (rejected: parsing would drift); preflight and skip check execution (rejected: changes execution semantics beyond warning classification).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: Project: "what broke when backlog check-strength lint trusted node test exit codes without validating missing operands"; testing-and-verification: "Prefer a real isolated CLI regression with missing operands over exit-code-only assertions when test runners silently skip files"; code-design-and-refactoring: "Prefer reusing existing operand validation over duplicating parsing when lint and acceptance audit need the same check"; reliability-and-operations: "Prefer validating required file operands over trusting successful process exits when incomplete checks can report success"
- PH68AE77803078C2DE9356-S1-WRAPPED_DECISION_LINE_FAILED_CI: applied: keep the decision above on one line and run backlog lint before publication.
- SEAG-13B-REALISM_OVER_ISOLATION: applied: regression and compatibility cases run the real lint CLI and Node tests in scratch projects.
- WELC-11-SIMPLIFY_SKETCHES_REMOVE_DUPLICATION: applied: checkStrength shares missingNodeTestFiles with auditTask.
- LLMF-05B-DETERMINISTIC_VALIDATION_AND_NO_GUESSING: applied: missing literal operands cannot support an already-passing claim.

## Found work

- BF-MVS0M44BHDYE: Reject missing node test operands during REFRESH criterion checks.
  `failedCheck` returned `null` for the same existing-plus-missing command on Node v26.3.0.
  Minted separately in this branch; the REFRESH implementation stays outside this fix.
- The acceptance audit already validates operands. `done` only changes task state and remains out of scope.

Lesson: none (the violated invariant is captured by regression tests).
