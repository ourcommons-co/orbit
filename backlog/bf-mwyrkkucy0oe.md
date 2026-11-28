---
id: BF-MWYRKKUCY0OE
title: Keep fixture verdicts independent of launcher colour settings
type: BF
status: TODO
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
---

Found while validating NF-MWYB9589QOU9. Three existing brainstorm guard tests spawn Node without an explicit fixture environment (tests/ops-brainstorm.test.mjs around lines 1300, 1376 and 1417). A launcher that supplies both NO_COLOR and FORCE_COLOR makes Node prepend a warning to the child's stderr. The anchored refusal-message assertions then fail even though the guard correctly exits 2.

Root-cause hypothesis: these subprocesses inherit the launcher's colour settings instead of using the repository's hermetic environment helper. The explicit conflicting-colour regression command above failed all three cases on 2026-11-27; the same three passed with NO_COLOR removed. No guard code changed. Confirm by giving those children fixture environments and retaining both the allowed and refused edit assertions.

## Tests that prove it

Run the three existing cases under the explicit conflicting-colour environment before and after the fix. Keep the fixture's temporary HOME and use withoutOrbitEnv or hermeticEnv for child options. Assert the existing prohibited-path exit codes and messages, including symlink escapes, rather than merely suppressing stderr or weakening its match. Search nearby child calls for the same inherited-environment pattern; separate unrelated siblings as found work.

The same run exposed a second colour-sensitive machine reader in tests/worktree-release.test.mjs: crash() prints process.pid as a number, which Node colours when FORCE_COLOR=1. Number(stdout.trim()) then yields NaN although the real hook correctly locked the worktree to the child PID. The probe-sweep regression passed with FORCE_COLOR removed. The shared root-cause hypothesis is launcher colour settings reaching machine-checked child output: warnings break anchored stderr assertions and ANSI escapes break PID parsing. Keep the PID protocol plain text and isolate the guard fixtures without weakening their negative assertions.
