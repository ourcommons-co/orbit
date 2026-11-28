---
id: T-MVWYZZWNE2GZ
title: Annotate the outline preflight regex for the static shell scanner
type: BF
kind: bugfix
status: DEFERRED
owner: operator
stream: needs_operator
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator }
acceptance_criteria:
  - id: AC-REGEX
    covers: regression-test
    text: "The static shell scanner accepts the outline preflight regular-expression match while continuing to reject unannotated shell execution."
    check: { command: "node --test tests/static-safety.test.mjs", expected_exit: 0 }
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes ci-ok with its run ID, SHA and result recorded in the PR body."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/outline-preflight.mjs }
    - { kind: path, ref: tests/static-safety.test.mjs }
  outputs:
    - { kind: path, ref: tests/static-safety.test.mjs, ac: [AC-REGEX] }
  effects:
    writes: [tests/static-safety.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: product, detail: "premise: done by another route: #1010 and #1013 taught the static scanner that a literal regex initialiser needs no exemption (tests/static-safety.test.mjs); its check passes today; close as done" }
---

## Review note (2026-11-27): close candidate, done by another route

Routed to the operator by the backlog review (DO-MWXCHUS4B5SB). Its status is unchanged, and the deferral passage
below is word for word.

What this task asked for has landed, by a scanner repair and not by an annotation. #1010 taught the static shell
scanner that a literal regular-expression initialiser needs no shell exemption (tests/static-safety.test.mjs, the
test 'literal regex initializers do not require a shell exemption', which contains the outline preflight's exact
line), and #1013 extended the same rule to the second line. #1010's own text says the operator authorised that
repair. The check passes today (exit 0).

Nothing is left for a worker. It can be closed as done by #1010 and #1013. The title describes the fix that was
not chosen.

## What and why

The affected local run for S2 I1 passes 504 of 505 tests. The remaining failure is
`tests/static-safety.test.mjs` reporting `outline-preflight.mjs:53` as unannotated
shell execution. That runtime line is unchanged from the resume base. It calls
RegExp.exec on a Markdown fence prefix; it does not execute a shell command.

Deferred under the 2026-10-30 test-reliability cutoff. CI is unavailable, so this
is not a CI-red finding. No scanner exemption or product fix is made by S2.

## Root-cause hypothesis

The intentionally lexical scanner recognizes `.exec(` regardless of receiver.
The regex call lacks the same-line `safety-allow` reason used for this case elsewhere.
Confirm by running the named static test before the change, then adding only an
accurate regular-expression exemption at that line. Refute if any shell call is
actually reachable there; do not weaken the scanner globally.

## Scope and validation

Read `repairProjection` in `docs/research/design-map-depth/outline-preflight.mjs`
and `unsafeShellLine` in `tests/static-safety.test.mjs`. Follow the bugfix template's
design-map consultation with generic implementation context only. Preserve the
existing assertions rejecting exec, execSync and shell:true without exemptions.
Run the regression before and after, `orbit test affected`, and its listed tests.
Search adjacent regex uses for the same missing annotation; mint separate scope
if needed. Keep suite-green pending until final-head CI exists.

## Hand-off

Reproducible pre-existing local failure, the two named runtime/test functions and
the smallest proposed annotation. No private study data is needed.
