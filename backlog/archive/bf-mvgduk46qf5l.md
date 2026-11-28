---
id: BF-MVGDUK46QF5L
title: A boundary that lands a hold on its own branch leaves the program worktree off its recorded branch, and every later launch fails silently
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
    text: "A program boundary session that lands its records on a branch other than its worktree's recorded `chore/program-<id>-boundary` cannot leave a later launch refused: either the session's brief and tooling keep the recorded branch (the hold's records land from it), or the dispatcher restores the recorded branch on a clean, unheld worktree before `inspectWorkspace` judges it. A regression starts from a boundary worktree on another branch with a dead holder and a clean tree, and the next `program boundary --program <id>` launches a session (red before: 'program worktree is not on its recorded branch'). A dirty tree or a live holder is still refused."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "When a boundary launch is refused after `run-ended` (or by the waiter), the program log records it (a `health` or `held` event naming the refusal) and `program status` shows it, instead of reporting a plain next action with a waiter. A regression proves the event and the status line for the off-branch case."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while managing program 2026-10-20-1 (2026-10-20). After the stage's last run ended `plan-complete` at
07:19:19 UTC, no boundary session launched, though the program's next decision was `stage-end` and nothing held.
`program status` showed the decision and a waiter due at 07:42:21, so the program looked as if it were waiting.
`orbit chain program wake 2026-10-20-1` then failed with `program worktree is not on its recorded branch`
(chain/program-runtime.mjs, `inspectWorkspace`).

Cause, confirmed by inspection: the boundary session that held the lane at 06:07 landed its route records from a
new branch, `chore/program-2026-10-20-1-boundary-hold` (PR #463), in the program's boundary worktree
`<worktrees>/program-2026-10-20-1-boundary`, and never switched back to `chore/program-2026-10-20-1-boundary`.
Its holder (pid 88668) had exited; the tree was clean. Every later launch, the post-`run-ended` one and the waiter's,
threw in `inspectWorkspace` without logging anything. The operator switched the worktree back by hand, and the next
`wake` launched the stage-end boundary at once.

Two defects: the boundary can leave its own worktree off the recorded branch, and a refused launch is silent, so
the program shows a next action and a waiter that cannot succeed.

## Tests that prove it

- Off-branch boundary worktree, clean, dead holder: the next boundary launches (red before).
- Dirty tree or live holder: still refused, and the refusal is logged and shown in status.

## Root cause and fix (2026-10-20)

Reproduced first: the four `BF-MVGDUK46QF5L R1–R3` cases in tests/program.test.mjs, run against the parent
commit (`node --test --test-name-pattern=MVGDUK46QF5L tests/program.test.mjs`), all failed with
`Error: program worktree is not on its recorded branch`.

Hypothesis: `programWorkspace` hands the boundary worktree straight to `inspectWorkspace`
(chain/program-runtime.mjs), whose branch check throws for any tree off `chore/program-<id>-boundary`. The throw
escapes `boundaryProgram` with no event and no new waiter. The supervisor's `program boundary <run>` and the
waiter (`spawnWaiter`, `stdio: 'ignore'`) both discard its message. A fired waiter has also cleared its own
registration first. Confirmed by the red tests: the same throw, from the same line, for a clean tree whose holder
had ended.

Fix:
- `restoreBranch` runs before `inspectWorkspace` for the boundary worktree. When the tree is on another named
  branch, is clean (`git status --porcelain` empty) and is unlocked or held by an ended session, it switches back
  to the recorded branch, or recreates it from `origin/<base>` if it is gone. The branch it left keeps its
  commits. A detached HEAD, uncommitted changes or a live holder still refuse, and the refusal now says why.
- Operator-actionable workspace refusals are marked. `boundaryProgram` logs them once as a program `held` with
  the new reason `workspace` and the refusal as its detail. It recomputes the decision (now `wait` on that hold,
  so no waiter is armed) and returns `reason: 'workspace-refused'`. `program status` shows the hold with its
  `wake --release` command. The launch-reservation race still throws, because it is transient.

Agent decision (2026-10-20, yolo): restore the recorded branch in the dispatcher, not only in the brief. Why: the brief already says "Keep worktree/branch" and a session still left it, so only the dispatcher can guarantee the next launch. Alternatives: change only the program brief (rejected: a brief is advice, and this incident broke it); remove the branch check from `inspectWorkspace` (rejected: a boundary would then run on whatever branch a session left, including one with unlanded work).
Agent decision (2026-10-20, yolo): log a refusal as a program `held` with a new reason `workspace`. Why: a hold is what status, the watcher and `wake --release` already understand, and the refusal needs the operator. Alternatives: a `health` event (rejected: its schema is lane-scoped, with stage, lane and response, and a boundary refusal belongs to no lane); keep throwing and only print the error (rejected: the waiter's output goes nowhere, so it would stay silent).

Sibling found: the other errors a fired waiter's wake can throw are still lost, and the program is left with no
waiter (BF-MVGHVB6CKJTP).
