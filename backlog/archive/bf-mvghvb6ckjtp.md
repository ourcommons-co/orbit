---
id: BF-MVGHVB6CKJTP
title: A fired waiter whose wake throws leaves the program with no waiter and no logged reason
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When `program wake <id> --fire <generation>` throws after it has consumed the waiter's registration (any error from `boundaryProgram` that is not a logged workspace refusal, for example 'program worktree is reserved by another launch', a failed `git worktree list`, or a start that throws), the program log records the failure (a `health` or `held` event naming it) and the program either keeps a waiter for a retry or shows the hold in `program status`. A regression makes `boundaryProgram` throw under a fired waiter and proves the event and that the program is not left with `waiter: null` and nothing logged (red before)."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-runtime-fixes-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, pr: 574, cycle_minutes: 25, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while fixing BF-MVGDUK46QF5L (2026-10-20). `wakeProgram` (chain/program-runtime.mjs) clears
`state.waiter` and saves it under the lock before calling `boundaryProgram`, and `spawnWaiter` starts the waiter
with `stdio: 'ignore'`. So any error a fired wake throws is printed to nowhere, and the program is left with no
waiter: it stays `dead` in the watcher until the operator wakes it by hand, with nothing in the log to say why.

BF-MVGDUK46QF5L turned the operator-actionable workspace refusals into a logged program `held` (reason
`workspace`). The rest still throw: the launch-reservation race ('program worktree is reserved by another launch'),
git failures listing worktrees, `heldProcess` spawn failures, and errors from `startRun` on the mechanical path.

## Tests that prove it

- A fired waiter whose `boundaryProgram` throws a non-workspace error: the log records it and the program keeps a
  waiter or a visible hold (red before).
- A transient error does not hold the program for the operator: the next wake retries it.

## Investigation

Root-cause hypothesis: `wakeProgram` saves `waiter: null` before returning the unchecked
`boundaryProgram` promise (`chain/program-runtime.mjs`, fired wake). The detached waiter's ignored
stdio then loses the error. A fired-wake regression injecting a workspace, launch or mechanical-start
failure should show the missing health event; logging and re-arming under the program lock should
preserve retry without an operator hold. An already installed replacement must survive recovery.

Confirmed: the workspace, launch and mechanical-start regressions all failed before the fix at
missing `health` (`0 !== 1`) and pass after it. `wakeProgram` now awaits the boundary, logs a fired
failure under the program lock, retains an installed replacement and otherwise re-arms a retry.
It records a visible program hold if retry spawning also fails. Review regressions additionally
proved failed launcher release can advance the generation without installing a waiter, and that
nullish rejection values must be stringified safely. The watcher now matches health to the ending
identity and source code, so runtime recovery is not displayed as an unrelated lane response.
The sibling scan found no other unchecked caller that consumes a waiter registration.

Agent decision (2026-10-22, yolo): Re-arm a failed fired wake after fifteen seconds when no replacement exists; retain a replacement and use the existing health and route-hold contracts. Why: transient failures need automatic retry, and the runtime already uses a fifteen-second worktree recheck. Alternatives: hold every failure (rejected: transient failures would require operator release); discard the exception and rely on manual wake (rejected: recreates the lost wake and reason).
