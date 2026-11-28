---
id: T-MVT0BS6Z0UWD
title: Program blocking evidence rejects malformed expected_exit declarations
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
    text: 'Program blocking evidence refuses declared expected_exit values "zero", -1, 1.5, 256, null and true with a task/criterion diagnostic before executing any targeted check, including an invalid later target. Malformed exits never confirm a blocking claim. Valid 0, 1, 255 and omission preserve matching and mismatching exit semantics; the regression fails before the fix and passes afterward.'
    check:
      command: "grep -q 'program blocking evidence rejects malformed expected exits' tests/program.test.mjs && node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1863c-4a5d-7063-8cd5-0044bcd75049, usage: { input: 73911, cache_read: 2187136, output: 8795 } }
---

Validate declared target-criterion exits before program blocking-evidence execution, reusing
`hasValidExpectedExit`. Found while searching siblings for BF-MVSZAR3IB9RF.
`chain/program-intake.mjs:44-45` defaults null to zero and validates only integer type, allowing out-of-range
integers to reach a comparison that cannot match a normal process exit. `blockClaimErrors` validates the
claim relationship, not the target check's exit declaration.

Observed on 2026-10-29: exported `checkBlockingEvidence` with an unfinished planned target T-000000000101
depending on found task T-000000000102, a matching AC1 command claim, and target check
`{ command: 'touch intake-ran; exit 0', expected_exit: 256 }` executed the sentinel command and returned
`confirmed: true`, recording expected_exit 256 and exit 0 as proof of a blocker.

Keep this task limited to program evidence validation. Acceptance evidence is handled by BF-MVSZAR3IB9RF,
REFRESH by T-MVT0BRXN1J26. The shared rule from BF-MVRUA1UY3XNE already exists; no unlanded dependency is needed.

## Tests that prove it

- Add `program blocking evidence rejects malformed expected exits` in `tests/program.test.mjs`. Use the
  existing `intakeProject` and planned target/found prerequisite fixtures, or a minimal direct context for
  `checkBlockingEvidence`; run the new test against the parent before fixing.
- Table six invalid values, a later invalid target, sentinel absence, `confirmed: false` and task/criterion
  diagnostics. In particular, 256 with shell exit 0 must never count as a confirmed blocker.
- Cover valid 0, 1, 255 and omission with matching exits (no blocker) and genuine mismatches (blocker), plus
  a boundary verification assertion that invalid declarations are rejected rather than admitted.

The check begins with a named-test existence guard because the test is not implemented by this mint.

## Investigation

Reproduced on parent `c40e95426337d6a01bd016d859ed9d50a4daba41`, before changing production code, with
`node --test --test-name-pattern 'program (blocking evidence (rejects malformed expected exits|preserves valid expected exits)|boundary rejects malformed expected exits)' tests/program.test.mjs`.
Exit 1: all 18 malformed-value/target-order cases failed; the eight valid-exit cases passed. In particular,
256 with shell exit 0 returned `confirmed: true` with executed evidence, and boundary verification returned
`admitted` instead of `rejected`. A passing earlier target hid the malformed later declaration behind the
ordinary passing-check reason.

Root-cause hypothesis (before the fix): `chain/program-intake.mjs:44-45` defaults explicit null to zero and
checks only integer type inside the execution loop. Out-of-range integers therefore reach the comparison
at line 77, while later malformed declarations cannot prevent earlier commands executing or returning.
`blockClaimErrors` checks claim relationships, not exit declarations. Applying `hasValidExpectedExit` to
all remaining claim targets before execution should reject these declarations without side effects.
Confirmation: the malformed table and boundary test pass with task/criterion diagnostics and no sentinel
files or evidence; valid 0, 1, 255 and omission retain matching/mismatching behavior. Refutation: any invalid
value still executes a targeted check, or a valid/omitted declaration changes its result.

Confirmed: preflight validation with the shared predicate passes all 29 focused tests. Malformed first and
later targets produce an expected-exit task/criterion diagnostic and empty evidence, with neither sentinel
executed; boundary verification records rejection. Valid 0, 1, 255 and omission preserve both matching and
mismatching exit behavior. The AC1 command passes all 146 program tests; the other affected files pass all
118 tests (backlog lint, operator docs, review inventory and static safety). `ops/backlog_cli.mjs lint` and
`git diff --check` pass. AC2 remains conditional on final-head PR `ci-ok`; its local mark stays unset.

Agent decision (2026-10-29, yolo): preflight all remaining claim targets with the existing expected-exit predicate before the execution loop. Why: malformed later targets must prevent earlier checks running or short-circuiting validation. Alternatives: validate each target immediately before executing it (rejected: earlier commands would already have run); duplicate the exit range rule locally (rejected: copies of the same declaration contract could drift).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries, project first, then one per routed domain:
- Project: "what broke when program blocking evidence validated target acceptance expected_exit declarations"
- testing-and-verification: "Prefer regression tests that verify invalid declarations cause no side effects and preserve valid boundary exit values"
- code-design-and-refactoring: "Prefer reusing a shared validation predicate over duplicating exit-code rules at independent execution boundaries"
- reliability-and-operations: "Prefer validating all target criterion declarations before executing any blocking-evidence command"

- PHB8D751CDC367107FBCAC-S1-VERIFY_BLOCKERS_BY_RERUNNING_TARGET_CHEC: applied: preserve target-check execution as the admission proof; the boundary regression rejects malformed declarations before proof can be recorded.
- AAPT-09-UNIT_TEST_CASE_COVERAGE: applied: invalid-value/order table and valid boundary/omission matching and mismatching cases in `tests/program.test.mjs`.
- PP-02A-DRY_IS_KNOWLEDGE_NOT_TEXT: not applicable: the full entry excludes copies encoding one shared rule; these consumers use the same expected-exit declaration contract.
- LLMF-05B-DETERMINISTIC_VALIDATION_AND_NO_GUESSING: applied: `checkBlockingEvidence` deterministically rejects invalid declarations with a task/criterion reason and empty evidence.

## Found work

Sibling search covered `expected_exit` consumers and `checkBlockingEvidence` callers.
Acceptance evidence is already fixed by BF-MVSZAR3IB9RF; REFRESH is tracked by T-MVT0BRXN1J26.
Readiness and lint use the shared predicate; `lint --run-checks` runs lint before `checkStrength` executes
commands. Boundary verification and rebase both call the corrected evidence gate. Brief and view consumers
only render expected exits.

- BF-MVT5SRTPBEB3: REFRESH interruption fixtures wait for child activity before signalling (1 point,
  no dependencies). CI run 40827546520 passed all program tests and all Ubuntu shards; its sole macOS
  failure was the unchanged REFRESH SIGTERM fixture's `child started` assertion. Its isolated rerun passed.
  The fixture waits for a PID written before activity initialization; the separate task captures the
  startup race without expanding this program-evidence fix.

Lesson: none. The violated invariant is captured by the regression tests.
