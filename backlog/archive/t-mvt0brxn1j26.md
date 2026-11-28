---
id: T-MVT0BRXN1J26
title: REFRESH rejects malformed expected_exit before running criterion checks
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: 'REFRESH refuses declared expected_exit values "zero", -1, 1.5, 256, null and true before executing any criterion, including when the invalid criterion follows a valid one. The reason names the task and criterion. Matching 0, 1, 255 and omission retain existing semantics; the regression fails before the fix and passes afterward.'
    check:
      command: "grep -q 'REFRESH rejects malformed expected exits' tests/refresh-check-timeout.test.mjs && node --test tests/refresh-check-timeout.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a186dc-0569-7df3-a4f1-46a045531a4e, usage: { input: 76479, cache_read: 1124736, output: 6710 } }
---

Validate declared criterion exits at REFRESH's independent execution boundary with the shared
`hasValidExpectedExit` predicate. Found while searching siblings for BF-MVSZAR3IB9RF.
`ops/backlog_refresh.mjs:198-202` validates timeouts but uses `a.check.expected_exit ?? 0` without exit
validation. `piles` checks command presence and completion marks, not expected exits; adapter rows can reach
this path independently of backlog lint/readiness.

Observed on 2026-10-29: exported `failedCheck` with task T-000000000001, AC1, command
`touch refresh-ran; exit 0` and `expected_exit: null` returned null (all checks pass) and created the sentinel.
Invalid non-null values also reach execution. Keep this task limited to REFRESH; acceptance evidence is handled
by BF-MVSZAR3IB9RF and program blocking evidence by T-MVT0BS6Z0UWD. The shared rule from
BF-MVRUA1UY3XNE is already available, so there are no unlanded prerequisites.

## Tests that prove it

- Add `REFRESH rejects malformed expected exits` in `tests/refresh-check-timeout.test.mjs`, using its scratch
  project/adapter fixtures and direct `failedCheck` calls as appropriate. Table all six invalid values; assert
  refusal, task/criterion diagnostics and no sentinel file, including an invalid later criterion.
- Cover matching 0, 1, 255 and omission. Exercise the REFRESH adapter flow so malformed declarations cannot
  close a task. Run the new regression against the parent before fixing and preserve it afterward.

The check begins with a named-test existence guard because the test is not implemented by this mint.

## Investigation

Reproduced on parent `4791f63821987e63983452d5b7216f0d47d1fb9f`, before changing production code, with
`node --test --test-name-pattern 'REFRESH (rejects malformed expected exits|preserves valid expected exits and omission|adapter cannot close)' tests/refresh-check-timeout.test.mjs`.
Exit 1: all 24 malformed-value/order/timeout cases failed; valid 0, 1, 255 and omission retained matching
and mismatching results. The adapter case ran both commands and committed a task closure instead of dropping
the malformed row. Explicit null returned success in the direct cases.

Root-cause hypothesis (before the fix): `failedCheck` validates only timeouts at
`ops/backlog_refresh.mjs:200-201`, then defaults explicit null to zero at line 203 and executes other malformed
declarations before comparing exits at line 214. Adapter rows reach this boundary independently of lint and
readiness. Validating every criterion with `hasValidExpectedExit` before the execution loop should refuse
malformed declarations without running even an earlier valid criterion. Confirmation: the malformed table
and adapter regression pass with task/criterion diagnostics, no sentinel files and no task closure, while
valid and omitted exits preserve matching/mismatching behavior. Refutation: any malformed declaration still
executes a command or any valid/omitted declaration changes its result.

Confirmed: preflight validation with the shared predicate passes all 24 malformed-value/order/timeout
cases without executing either sentinel. The adapter row is dropped with a task/criterion diagnostic,
and the task file, criterion marks and commit remain unchanged. Valid 0, 1, 255 and omission preserve
matching and mismatching results on bounded and unbounded execution paths. The AC1 command passes all
56 tests in `tests/refresh-check-timeout.test.mjs`. AC2 remains conditional on final-head PR `ci-ok`;
its local suite-green mark is intentionally unset.

Agent decision (2026-10-29, yolo): validate every criterion with the existing expected-exit predicate before REFRESH's execution loop. Why: adapter rows need the same contract as lint, and a later invalid declaration must prevent earlier commands running. Alternatives: validate inside the execution loop (rejected: earlier checks would already have run); duplicate the exit range rule in REFRESH (rejected: copies could drift).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries, project first, then one per routed domain:
- Project: "what broke when REFRESH validated adapter criterion expected_exit before task closure"
- testing-and-verification: "Prefer regression tests that prove malformed declarations cause no side effects and preserve valid boundary values"
- code-design-and-refactoring: "Prefer reusing a shared validation predicate over duplicating expected exit rules at independent execution boundaries"
- reliability-and-operations: "Prefer validating all adapter criterion declarations before executing any command that can have side effects"

- PH2FDFECB3D4766F3F8D9D-S1-SUITE_GREEN_MARKS_LEFT_UNSET: applied: leave AC2's local mark unset and record final-head CI evidence in the PR body.
- SDAE-18-BUSINESS_RULE_TEST_SET: applied: malformed-value/order/timeout table, valid boundary and omission checks, sentinel absence and unchanged adapter task in `tests/refresh-check-timeout.test.mjs`.
- CA-S004-BEWARE_ACCIDENTAL_DUPLICATION: not applicable: its full entry excludes code that must change in lockstep; these consumers share one expected-exit declaration contract.
- none found (reliability-and-operations): returned applicability concerns agent workflows, pooled resources, output paths and operational release practices outside this REFRESH validation change.

## Found work

Sibling search covered `expected_exit` consumers and `failedCheck` callers in ops, chain and lib.
Acceptance evidence (BF-MVSZAR3IB9RF) and program blocking evidence (T-MVT0BS6Z0UWD) already validate with the
shared predicate. Lint and readiness do too; `lint --run-checks` runs lint before executing `checkStrength`.
Brief and view consumers only render values. No additional execution gap found and no new task minted.

Lesson: none. The violated invariant is captured by the regression tests.
