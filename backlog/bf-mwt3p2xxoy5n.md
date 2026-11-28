---
id: BF-MWT3P2XXOY5N
title: Bound the remaining file gate waits (-f and -s) in test shells
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: agent, via: drain, drain: en-mwszhbcbgl0t }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A file gate wait in tests/ops-ui.test.mjs ends when its runner has been killed and its fixture folder is gone, and refuses to go on when it ends that way. The case 'a killed test leaves no waiting file gate behind' in tests/ops-ui.test.mjs starts a child node process that runs one of that file's real gate shells (its text shared, not copied), with a short bound, waits until the shell waits, kills the child with SIGKILL, removes the folder, and polls through tests/helpers/probe.mjs until no process naming that folder remains; it also proves that a missing folder runs no later action and that a gate present at the deadline is taken. Its teardown ends whatever it finds (tests/helpers/owned-processes.mjs). It fails on the code before the fix."
    check:
      command: "grep -q 'a killed test leaves no waiting file gate behind' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "The rule of tests/static-safety.test.mjs that bounds a shell wait for a file covers -f and -s as it covers -e, in both polarities (`while [[ ! -f x ]]`, `while [ -f x ]`, `until [[ -f x ]]`, `while [[ ! -s x ]]`). The case 'a shell wait for a regular or nonempty file in a test is bounded' proves each bare form is a finding, each with a deadline is none, a loop that does not sleep is none, and then that the discovered tests have none. It fails on the code before the fix, which holds such loops in the seven other files this task writes."
    check:
      command: "grep -q 'a shell wait for a regular or nonempty file in a test is bounded' tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/ops-ui.test.mjs }
    - { kind: path, ref: tests/ops-worktrees.test.mjs }
    - { kind: path, ref: tests/static-safety.test.mjs }
    - { kind: path, ref: tests/helpers/probe.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
  outputs:
    - { kind: interface, ref: "the file gate waits of tests/ops-ui.test.mjs: they end at a deadline or when the fixture folder is gone, and the shell does not go on", ac: [AC1] }
    - { kind: interface, ref: "tests/static-safety.test.mjs: a test's shell wait for a regular or nonempty file names a deadline", ac: [AC2] }
  effects:
    writes: ["tests/ops-ui.test.mjs", "tests/static-safety.test.mjs", "tests/installed-copy.test.mjs", "tests/pty-run-teardown.test.mjs", "tests/open-view-teardown.test.mjs", "tests/ops-menu-pty-teardown.test.mjs", "tests/helpers/worktree-refresh-fixture.mjs", "tests/helpers/sibling-producer-fixture.mjs", "tests/helpers/trash-recovery.mjs", "tests/fixtures/review-coverage-extra/test-shell-gates.json", "backlog/bf-mwt3p2xxoy5n.md"]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20aec-1149-7c32-8c16-dbffb8a5a5a6, usage: { input: 116288, cache_read: 10053888, output: 23967 }, context_pct: 28.2 }
---

The sibling search of BF-MWT3DF3DEQ3G (#1481) found sleeping `-f` gate loops in tests/ops-ui.test.mjs that can outlive a
killed runner. Give them deadlines and fixture-folder checks without changing the order of a passing run.

## Where they are

`grep -rnE "(while|until) \[\[? *!? *(-f|-s) " tests` on origin/main 7b38e978 gives, for loops that sleep:

- tests/ops-ui.test.mjs: eight, two of them waiting while a gate exists (`OPS_GH_REFRESH_GATE`, `OPS_GH_REPLY_GATE`). One
  (`OPS_GH_READ_READY`) runs under a 3 s timeout of its own, which still ends with its runner.
- tests/installed-copy.test.mjs, tests/pty-run-teardown.test.mjs, tests/open-view-teardown.test.mjs (`-s`),
  tests/ops-menu-pty-teardown.test.mjs (two), tests/helpers/worktree-refresh-fixture.mjs,
  tests/helpers/sibling-producer-fixture.mjs (three), and tests/helpers/trash-recovery.mjs, whose body decides whether it
  is one.

tests/ops-worktrees.test.mjs has two that stop themselves (`kill -STOP "$$"`) and do not sleep: no finding, and left alone.
Search again before starting: the list must be complete for AC2 to pass.

## Root-cause hypothesis

The runner's timeout disappears with its parent, leaving the sleeping file gate alive, as in BF-MWT3DF3DEQ3G. Confirming
evidence: AC1's case on the parent commit.

## How

Follow templates/kinds/bugfix.md and the form #1481 gave the `-e` waits. Keep each loop's polarity. A wait that ends by its
deadline or a missing folder exits its shell; it never goes on as if the gate had opened. Several of these files are
teardown tests that kill a driver on purpose: keep the moment each one waits for, and its deadline above the case's own.
Read processes through tests/helpers/probe.mjs (rule R5) and end what a case started through
tests/helpers/owned-processes.mjs (rule R3). Run the `-f` and `-s` files one at a time: they are PTY tests.

## Edge cases

- A gate that is a folder's file inside another fixture (`$OPS_GH_*`): check the folder that holds it.
- A `sh` loop has no EPOCHREALTIME: bound it by a count of its sleeps or `date +%s`; the rule must accept the form used.

Agent decision (2026-11-23, yolo): one task for every remaining `-f` and `-s` wait, not tests/ops-ui.test.mjs alone. Why: AC2 asks that the discovered tests hold none, which ops-ui alone cannot meet. Alternatives: limit the rule to ops-ui (rejected: leaves the same leak in six files); a task for each file (rejected: each would leave the rule failing until the last).

## Reproduction and cause

Before changing the gates, `node --test --test-name-pattern='a killed test leaves no waiting file gate behind' tests/ops-ui.test.mjs`
failed with `alive !== dead`: the shared KEY_GATE shell (queued_key) survived SIGKILL of its Node runner and removal
of its fixture. `node --test --test-name-pattern='a shell wait for a regular or nonempty' tests/static-safety.test.mjs`
failed because the bare `while [[ ! -f x ]]` returned no finding. These reproduce the parent behavior.
Hypothesis confirmed: the parent gate at tests/ops-ui.test.mjs:2012 is an unconditional sleeping file wait,
and the parent matcher at tests/static-safety.test.mjs:749 only recognizes -e.
A shell-local deadline plus a check of the gate's containing folder must exit the shell on abandonment; the gate
itself must still win at its deadline. The regression would refute this if the unfixed orphan exited on its own.

## Fix

All discovered sleeping regular/nonempty-file gates now check their containing fixture directory and carry a
shell-local bound. New zsh bounds are 120 seconds; POSIX sh uses a finite count of its existing sleeps. The trash
handoff already has a 15-second exiting guard, so it retains that guard and adds the folder check. Positive gates
also check the folder after the loop, preventing folder removal from masquerading as a release. Passing gate order
and the two non-sleeping STOP loops are unchanged. Coverage routes every changed shell fixture to the static rule.

Agent decision (2026-11-24, yolo): accept exiting deadline guards inside the loop body as well as conditions. Why: this preserves the trash handoff's existing bound and allows POSIX sleep counts without changing gate polarity. Alternatives: require condition-only bounds (rejected: rewrites an already bounded handoff unnecessarily); exempt POSIX or helper fixtures (rejected: leaves the same leak unguarded).

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when test shell gate runners were killed"; "Prefer shell gate deadlines and fixture lifetime checks when test runners can be killed"; "Prefer shared real shell text for killed runner regression tests"; "Prefer exiting on missing fixture folders or expired deadlines when waiting for file gates"
- PH8C8F549C46757FDD377F-S1-DETERMINISTIC_STUB_TEST_BESIDE_RACY: applied: call the shared queued_key shell directly in the killed-runner and refusal cases.
- HFDP-13-KEEP_IT_SIMPLE_BEFORE_PATTERNS: applied: retain inline gate checks and shell builtins rather than introducing another fixture abstraction.
- MSEC-S004-REFACTOR_AND_BUGFIX_WORKFLOW_RULES: applied: reproduce both failures before editing gate behavior, then verify targeted regressions.
- CLAG-03-DEFER_CLEANUP_AVOID_OS_EXIT: applied: regression after-hooks own the runner group and any discovered survivor PIDs.
- none found (testing-and-verification): "Prefer shell gate deadlines and fixture lifetime checks when test runners can be killed"

## Found work

The repeated sibling search found no additional sleeping -f/-s shell gates outside this task's scope.
The two self-stopping ops-worktrees gates remain excluded because they do not sleep.

Lesson: none; the invariant is captured by the regression and static guard.

## Local validation

All 21 files selected by `orbit test affected` passed individually with `node --test`, sequentially, including
308 Ops UI tests (AC1) and 27 static-safety tests (AC2). Both named-case grep checks passed. Backlog lint and
`git diff --check` passed. AC3 remains unset locally; the proposed closure requires final-head ci-ok and merge.
