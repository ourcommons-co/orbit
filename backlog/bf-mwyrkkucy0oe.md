---
id: BF-MWYRKKUCY0OE
title: Keep fixture verdicts independent of launcher colour settings
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With NO_COLOR and FORCE_COLOR set by the launcher, the brainstorm guard fixtures still assert allowed and refused paths correctly, and the crashed-session probe fixture reads its numeric child PID correctly. Machine-checked output is independent of colour settings.
    check:
      command: "env NO_COLOR=1 FORCE_COLOR=1 node --test --test-name-pattern='brainstorm backlog worktree: cut locked|brainstorm edit guard with|brainstorm edit guard: an edit|R1: the probe sweep releases' tests/ops-brainstorm.test.mjs tests/worktree-release.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/ops-brainstorm.test.mjs
    - kind: path
      ref: tests/helpers/hermetic-env.mjs
    - kind: path
      ref: tests/helpers/child-status.mjs
    - kind: path
      ref: tests/worktree-release.test.mjs
  outputs:
    - kind: path
      ref: tests/ops-brainstorm.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/worktree-release.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/ops-brainstorm.test.mjs
      - tests/worktree-release.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22eeb-bc77-7231-bc95-f515da2fe5e4, usage: { input: 56370, cache_read: 370944, output: 1969 }, context_pct: 14.4 }
---

Found while validating NF-MWYB9589QOU9. Three existing brainstorm guard tests spawn Node without an explicit fixture environment (tests/ops-brainstorm.test.mjs around lines 1300, 1376 and 1417). A launcher that supplies both NO_COLOR and FORCE_COLOR makes Node prepend a warning to the child's stderr. The anchored refusal-message assertions then fail even though the guard correctly exits 2.

Root-cause hypothesis: these subprocesses inherit the launcher's colour settings instead of using the repository's hermetic environment helper. The explicit conflicting-colour regression command above failed all three cases on 2026-11-27; the same three passed with NO_COLOR removed. No guard code changed. Confirm by giving those children fixture environments and retaining both the allowed and refused edit assertions.

## Tests that prove it

Run the three existing cases under the explicit conflicting-colour environment before and after the fix. Keep the fixture's temporary HOME and use withoutOrbitEnv or hermeticEnv for child options. Assert the existing prohibited-path exit codes and messages, including symlink escapes, rather than merely suppressing stderr or weakening its match. Search nearby child calls for the same inherited-environment pattern; separate unrelated siblings as found work.

The same run exposed a second colour-sensitive machine reader in tests/worktree-release.test.mjs: crash() prints process.pid as a number, which Node colours when FORCE_COLOR=1. Number(stdout.trim()) then yields NaN although the real hook correctly locked the worktree to the child PID. The probe-sweep regression passed with FORCE_COLOR removed. The shared root-cause hypothesis is launcher colour settings reaching machine-checked child output: warnings break anchored stderr assertions and ANSI escapes break PID parsing. Keep the PID protocol plain text and isolate the guard fixtures without weakening their negative assertions.

## Verification of existing fixes (2026-12-01)

The dispatched parent, 59a0c3756c736b6457b1147ac4c2307bb24caa60, already contains both fixes.
BF-MWRSQZB0K6SP supplied the brainstorm hermetic child environments and named nested conflicting-colour
regression in the initial source-available release (8dc50aa). BF-MWYMIB7AVRUP supplied the PID fix in
172fb1f7295cbc731ec1f41b4b68b61fb6f9448d (PR #58). No fixture or production edit remains necessary.

Prior reproduce-first evidence is recorded in those tasks: BF-MWRSQZB0K6SP's named inherited-colour test
failed on parent 3a2d800 with all three anchored diagnostics preceded by Node's warning, despite exit 2.
BF-MWYMIB7AVRUP's forced-colour probe failed on parent 825393d with an actual numeric lock owner versus
expected orbit:session=S1@NaN. These are the same reported inputs and causes; this closure does not claim
a newly failing test on the already-fixed dispatch parent.

The shared hypothesis is confirmed by those regressions: inherited conflicting settings contaminate guard
stderr, while console.log's numeric styling contaminates the PID protocol. The current guard children use
hermeticEnv(), which drops inherited NO_COLOR, and crash() writes String(process.pid) directly with a
plain-digits assertion. Existing allowed paths, anchored refusal diagnostics, symlink escapes, failed removal,
exact lock identity and saved resume evidence remain asserted.

The exact AC1 command passed on the dispatch parent: five tests passed, zero failed. Launcher-level Node
warnings remain visible, but fixture verdicts are unaffected. AC2 remains locally unset and pending CI;
AGENTS.md delegates the full suite to CI rather than a local npm test run.

## Agent decisions

Agent decision (2026-12-01, yolo): verify the existing fixes and close this duplicate task with evidence only. Why: both reported defects and their named regressions are already fixed on the dispatched parent. Alternatives: change the fixtures again (rejected: no failing behavior remains to justify another change); route the duplicate to the operator (rejected: existing fixes and the passing acceptance command establish the requested outcome without an operator decision).

## Found work

Nearby direct Node children now supply fixture or hermetic environments. The previously identified agent-guard
and metadata siblings were resolved by EN-MWYQJ5VS8AMC (0189f86, PR #59). Remaining implicit shell/Git
availability and setup calls do not machine-parse Node numeric output or guard diagnostics. No new in-scope
sibling defect was found, so no duplicate follow-up task was minted.

Closure is proposed conditional on final-head ci-ok and merge. CI evidence belongs in the pull request body.
