---
id: BF-MVR13EOVH409
title: Fail an acceptance check whose node --test file does not exist
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For a closed task whose check is `node --test <existing test file> <missing test file>`, the acceptance-evidence audit (ops/acceptance_evidence.mjs) records the criterion as not passing and names the missing file, instead of the exit 0 Node 26 returns when another operand matches. A named test in tests/acceptance-evidence.test.mjs, 'acceptance evidence: a node --test operand that does not exist fails its check', fails on the parent commit."
    check:
      command: "grep -q 'a node --test operand that does not exist fails its check' tests/acceptance-evidence.test.mjs && node --test tests/acceptance-evidence.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Minting is not broken: backlog lint of a TODO task whose check names a test file the task will create stays clean (the file need not exist before the task is done), and a closed task whose named test files all exist still records its real exit code. This check passes before the change, legitimately: it guards behaviour the fix must keep."
    check:
      command: node --test tests/acceptance-evidence.test.mjs tests/backlog-lint.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a181fb-8efb-7281-a02e-fac41f9c0ad5, usage: { input: 97229, cache_read: 3837824, output: 18728 } }
---

**What is wrong.** A backlog check command can name a test file that does not exist and still pass. With several
operands, `node --test` (Node 26) skips a path that does not exist when another operand matches, and exits 0. So
T-MVKWCNE3KLOQ AC2's `tests/usage-limit.test.mjs` (never in git history) ran nothing, and neither backlog lint nor the
acceptance-evidence audit flagged it.

Found by run 2026-10-27-1-chain-fixes-0-1, unit 2 (T-MVKWCNE3KLOQ). Minted at the chain-fixes stage-end boundary of
program 2026-10-27-1 (mint slot 3).

**Root-cause hypothesis.** The audit (ops/acceptance_evidence.mjs, which already tokenizes check commands with
`tokenize`) trusts the check's exit code alone, and `node --test` reports success for the operands it did find.
Confirm by running AC1's fixture check on the parent commit: exit 0, recorded as passing.

**Fix shape (the implementer confirms).** When a check's command is a `node --test` invocation, the audit resolves
its file operands (not flags or `--test-name-pattern` values) against the checkout and records a missing one as a
failure with its path. Keep backlog lint unchanged for open tasks: a check may name a test file the task creates.
Whether `backlog done` or `lint --run-checks` should apply the same rule is the implementer's call, recorded as a
decision.

## Investigation

- Parent: `ac20397690ce16f6968d321a7bc3351ea1c95de2`, Node v26.3.0. Before changing production code,
  `node --test --test-name-pattern='acceptance evidence:.*node|plain lint accepts a TODO' tests/acceptance-evidence.test.mjs tests/backlog-lint.test.mjs`
  fails the named missing-operand regression: its audit row has `exit: 0, outcome: pass` where `fail` is required.
  The existing-file/exit-code and TODO lint cases pass. The fixture clears inherited `NODE_TEST_CONTEXT` so its
  nested Node test runner actually executes the fixture tests.
- Hypothesis: `auditTask` at `ops/acceptance_evidence.mjs:401-404` treats exit equality as sufficient evidence;
  Node 26 silently omits a missing operand alongside an existing operand. A fixture with one existing file and
  one absent file returning zero and being accepted confirms this; a nonzero Node exit or a rejected row would
  refute it. The observed row confirms it. File-operand validation at this boundary must precede acceptance.

## Resolution and decisions

The audit tokenizes ordinary checks and validates literal file operands of direct `node --test` invocations
against the checkout. After execution, a missing path forces a failed row with a reason and warning, preserving
the real exit code. Quoted paths are resolved as one operand. Known value-taking options consume their values;
unknown standalone flags, expansions, redirects, subshells and directory changes defer to the runner rather than
guessing paths. Comment-like words terminate the literal operand list because quote metadata is unavailable.
The audit's overall process remains non-gating (exit zero when it successfully writes failed evidence).

Agent decision (2026-10-28, yolo): keep operand validation in the closed-task acceptance audit and leave plain lint, lint --run-checks and backlog done unchanged. Why: future-file TODO checks must stay mintable, check-strength warnings are a separate contract, and done records proposed closure without running checks. Alternatives: enforce existence in plain lint (rejected: blocks tasks that create tests); add check execution to done (rejected: changes closure semantics and duplicates CI); change lint --run-checks here (rejected: separately tracked as BF-MVRYKHI8F74V).

Agent decision (2026-10-28, yolo): validate only statically identifiable literal operands and preserve runner results for unsupported shell syntax or unfamiliar option arity. Why: a partial shell parser must not invent missing files from flag values, glob patterns or changed working directories. Alternatives: implement full shell expansion (rejected: beyond this bugfix and duplicates execution); treat every token after --test as a path (rejected: reproduced false failures for patterns, flags and comments).

Sibling search: `checkStrength` in `ops/backlog_cli.mjs` has the same exit-only assumption; found work
BF-MVRYKHI8F74V tracks the open-task warning. `done` does not execute checks. No shared runner changes.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (MCP, project first):
- project: "What broke when acceptance_evidence.mjs relied on check exit codes for node --test acceptance evidence?"
- testing-and-verification: "Prefer checking that named test inputs exist over trusting a successful runner exit when auditing acceptance evidence"
- code-design-and-refactoring: "Prefer validation at the acceptance audit boundary over changing shared execution behavior when fixing missing test operands"
- reliability-and-operations: "Prefer explicit failure with the missing input path over accepting partial execution when a check reports success"
- PHCF86BCBC8DC0C63A66E0-S1-ACCEPTANCE_EVIDENCE_NON_GATING: applied: audit process exit remains zero while the criterion and task record failure.
- none found: no fitting applies_when in the three design-domain results; one project entry read, no rephrased queries.

Lesson: none. The violated invariant is captured by the regression and audit validation.

## Tests that prove it

- The reported input as its own named case in tests/acceptance-evidence.test.mjs: a fixture closed task whose check is
  `node --test tests/a.test.mjs tests/missing.test.mjs` with only tests/a.test.mjs present; the record says not
  passing and names tests/missing.test.mjs (red on the parent commit).
- A failure mode: a quoted path or a glob operand, and a TODO task in tests/backlog-lint.test.mjs naming a not yet
  existing file, are not misread as missing.
