---
id: BF-MWRSQZB0K6SP
title: Isolate brainstorm guard test children from inherited color settings
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-22
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: tests/ops-brainstorm.test.mjs }
    - { kind: path, ref: tests/helpers/hermetic-env.mjs }
  outputs:
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/ops-brainstorm.test.mjs]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Brainstorm guard test children use hermeticEnv so inherited NO_COLOR plus FORCE_COLOR cannot prefix their stderr with Node warnings; allowed Markdown writes, forbidden paths, malformed input and a missing guard module keep their existing exit-status and diagnostic assertions. A named regression reproduces the inherited conflict before the fix."
    check:
      command: "env NO_COLOR=1 FORCE_COLOR=1 node --test --test-name-pattern='brainstorm backlog worktree: cut locked|brainstorm edit guard' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21c2b-4065-76d0-a4a7-e5de06beb163, usage: { input: 65220, cache_read: 791808, output: 3141 }, context_pct: 16.2 }
---

Brainstorm edit-guard test children inherit NO_COLOR and FORCE_COLOR together, so Node warning text precedes the expected sandbox diagnostic and makes three otherwise correct refusal tests fail.


Found during BF-MWLPZ9H1HE7F's affected run on 2026-11-22. The three failures are
`brainstorm backlog worktree: cut locked ...`, `brainstorm edit guard with the ideas folder alone ...`,
and `brainstorm edit guard: an edit is allowed only ...` (tests/ops-brainstorm.test.mjs:1221, 1311, 1353).
Their child calls omit env, so stderr starts with Node's NO_COLOR/FORCE_COLOR warning before the correct
Brainstorm sandbox diagnostic. No brainstorm runtime code changed in that task.

Reproduced all three with:
`env NO_COLOR=1 FORCE_COLOR=1 node --test --test-name-pattern='brainstorm backlog worktree: cut locked|brainstorm edit guard with the ideas folder alone|brainstorm edit guard: an edit is allowed only' tests/ops-brainstorm.test.mjs`.
With only NO_COLOR removed (`env -u NO_COLOR`), all three pass. The hypothesis is inherited launcher state,
not a changed sandbox refusal. Keep the anchored diagnostics; construct child environments with the existing
helper instead of suppressing warnings or weakening assertions.

## Tests that prove it

Write the smallest named inherited-color regression first and confirm it fails on the parent. Keep the real
edit-guard happy path and refusal cases, including malformed input and the guard-module-not-found case;
the tool must still be refused on those failures. Follow templates/kinds/bugfix.md's reproduce, localise,
hypothesis, design-map consultation, minimal fix, regression, sibling search and cause-recording procedure.

## Investigation

Parent: 3a2d800ad6cbebfa893cf4f3a98f8f5d971c9ba1. Before changing child calls,
`node --test --test-name-pattern='brainstorm edit guard: inherited NO_COLOR' tests/ops-brainstorm.test.mjs`
failed (exit 1): the named regression's nested run failed all three anchored sandbox diagnostics.
The captured stderr begins with `Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.`,
followed by the expected refusal; the children still exit 2.

Hypothesis: guard children without an explicit environment inherit both color variables, so Node writes its
warning before the guard diagnostic. Building each guard child's environment with hermeticEnv should remove
inherited NO_COLOR and preserve FORCE_COLOR, with no runtime or assertion changes. Confirmation is the same
regression passing after that change; a continued warning or changed refusal status would refute it.


## Cause and fix

The four edit-guard test launchers omitted env. Node consequently inherited NO_COLOR and FORCE_COLOR,
writing a startup warning before otherwise correct sandbox refusals. Passing hermeticEnv() at these child
boundaries removes inherited NO_COLOR through the existing helper while preserving supported color settings.
The new named regression explicitly gives a nested run both variables and reuses the three real refusal tests;
it excludes itself from the nested selection. No runtime code or existing assertion changed.

The AC1 command now passes all five selected tests, including malformed input, allowed Markdown,
forbidden paths and the installed hook's missing-module refusal. The regression failed on the parent
with only the regression added, then passed after the four env additions.

Agent decision (2026-11-27, yolo): use hermeticEnv at all four edit-guard child boundaries and retain the original anchored diagnostics. Why: the existing helper removes inherited launcher state and covers the adjacent shell-hook failure path. Alternatives: suppress Node warnings (rejected: hides unrelated diagnostic failures); relax diagnostic anchors (rejected: would mask the reported environment leak).

## Found work

EN-MWYQJ5VS8AMC: Isolate remaining brainstorm test subprocess environments. The sibling search found
agent-guard and seedling metadata Node children without explicit env; they are outside the edit-guard scope.

Lesson: none. The violated environment invariant is captured by the regression and existing helper documentation.

Closure is proposed conditional on the final head's required ci-ok check. AC2 remains locally unset; npm test
is not run locally under the unit rules, and CI provides the suite evidence.
