---
id: BF-MVSZAR3IB9RF
title: Acceptance evidence rejects malformed expected_exit instead of defaulting to zero
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: [BF-MVRUA1UY3XNE]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: 'Acceptance evidence rejects declared expected_exit values "zero", -1, 1.5, 256, null and true before executing any check, with a diagnostic naming the task and criterion; valid 0, 1, 255 and omission retain their existing semantics. The named regression fails before the fix and passes afterward.'
    check:
      command: "grep -q 'acceptance evidence rejects malformed expected exits' tests/acceptance-evidence.test.mjs && node --test tests/acceptance-evidence.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a185c6-39a5-7bf0-84a8-28d3014cc339, usage: { input: 65997, cache_read: 1081984, output: 7418 } }
---

Reject malformed declared exit codes in acceptance-evidence auditing rather than silently rewriting them as 0.
Found while searching siblings for BF-MVRUA1UY3XNE. `ops/acceptance_evidence.mjs:440` uses
`Number.isInteger(a.check?.expected_exit) ? a.check.expected_exit : 0`; its audit validates timeouts but not exit
codes. Lint and readiness validate this field, but an audit can run independently against adapter-provided rows.

Observed on 2026-10-29: calling exported `auditTask` with task `T-000000000001`, criterion `AC1`, and
`{ command: 'exit 0', expected_exit: 'zero' }` returns `disposition: 'accepted'`, `outcome: 'pass'`, and
`expected_exit: 0`. The evidence no longer represents the declared check. Negative and over-255 integers also
reach execution even though they cannot match a normal exit. Reuse the shared expected-exit rule introduced by
BF-MVRUA1UY3XNE; do not broaden this into changes to dispatch, REFRESH, or task drafting.

## Tests that prove it

- Add `acceptance evidence rejects malformed expected exits` in `tests/acceptance-evidence.test.mjs`. Table the
  six invalid values above, asserting a task/criterion diagnostic and that a sentinel-writing command never runs.
  Include an invalid later criterion so validation precedes all execution. Run it against the parent before fixing.
- Cover 0, 1, 255 and omission with matching shell exits, preserving evidence and disposition for valid checks.
- Exercise the audit CLI with a malformed task supplied by its backlog adapter, asserting refusal and no accepted
  evidence. Existing scratch-project and adapter fixtures in the same test file provide the pattern.

The regression check intentionally starts with a named-test existence check: the new test is not implemented
by this found-work mint, so the current test suite alone cannot falsely satisfy the criterion.

## Investigation

Reproduced on parent `d5508f3b4b969b5560059d43b8029d7ae9421933`, before changing production code, with
`node --test --test-name-pattern 'acceptance evidence (rejects malformed expected exits|preserves valid expected exits|CLI refuses malformed expected exits)' tests/acceptance-evidence.test.mjs`.
Exit 1: all six malformed values, as both first and later criteria, failed with `Missing expected rejection`.
The adapter CLI case also failed: exit 0 instead of 2, both commands executed, and the task was `accepted`.
The valid-exit and omission case passed on the parent.

Root-cause hypothesis (before the fix): `auditTask` validates only timeouts at
`ops/acceptance_evidence.mjs:433-434`, then at line 440 rewrites non-integer declared exits to zero and permits
out-of-range integers. Adapter rows reach this path without lint/readiness validation. Applying the shared
`hasValidExpectedExit` predicate to every criterion before the execution loop should reject malformed values
without running even an earlier valid check. Confirmation: the failing table and adapter test pass, sentinel
files stay absent, and valid/omitted exits retain their evidence and disposition. Refutation: any malformed
value still runs a command or any valid/omitted value changes its result.

Confirmed: the shared predicate rejects all six malformed declarations as first and later criteria before
execution. The adapter CLI now exits 2 with the task/criterion diagnostic and writes no evidence. Valid 0, 1,
255 and omission preserve their expected/actual exits and accepted disposition. The AC1 command passed all
58 tests in `tests/acceptance-evidence.test.mjs` after the fix. Whole-suite AC2 remains conditional on final-head
PR CI; its local done mark is intentionally unset.

Agent decision (2026-10-29, yolo): validate every criterion with the existing expected-exit predicate before the audit execution loop. Why: independent adapter rows need the same contract as lint, and a later invalid declaration must prevent earlier commands running. Alternatives: validate inside the execution loop (rejected: earlier checks would already have run); duplicate the range rule in the auditor (rejected: independent copies could drift).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries, project first, then one per routed domain:
- Project: "what broke when acceptance evidence validated adapter criterion expected_exit"
- testing-and-verification: "Prefer regression tests that prove invalid input causes no side effects before testing successful boundary values"
- code-design-and-refactoring: "Prefer reusing a shared validation predicate over duplicating expected exit range checks at independent entry points"
- reliability-and-operations: "Prefer validating all adapter criterion declarations before executing any acceptance check"

- AAPT-09-UNIT_TEST_CASE_COVERAGE: applied: the invalid-value table and valid boundary/omission tests in `tests/acceptance-evidence.test.mjs`.
- POSD-09-ELIMINATE_DUPLICATION_CAREFULLY: not applicable: its full entry excludes one- or two-line extraction; this fix reuses an existing predicate without extracting anything.
- none found (project map): results concern task drafting, readiness dispatch or CI gating, outside this auditor validation change.
- none found (reliability-and-operations): returned applicability concerns transactional agents, free-form LLM input and healthcare reasoning evaluation.

## Found work

- T-MVT0BRXN1J26: REFRESH rejects malformed expected_exit before running criterion checks.
- T-MVT0BS6Z0UWD: Program blocking evidence rejects malformed expected_exit declarations.

Sibling search covered all `expected_exit` defaults and `hasValidExpectedExit` callers. Lint and readiness
already use the shared rule; task briefs only render it. The two independent execution gaps above were
reproduced in scratch directories and captured separately, with no scope expansion here.

Lesson: none. The violated invariant is captured by the regression tests.
