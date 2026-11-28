---
id: BF-MUYWRCBO3U2R
title: Let program boundaries run while the interactive planning session is still open
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Reproduce the reported case as a named test in tests/program.test.mjs: a program whose planning session has run `program settle` (exit 0) but is still alive and still holds the program worktree's `orbit:session=<id>@<pid>` lock, and a member run that logs `boundary-pending` for a unit with found work. `program boundary` launches a boundary session (logs `boundary-launched`) within one waiter cycle instead of returning `program-worktree-held` and re-arming a 15-second waiter indefinitely. The test fails on the code before the fix and passes after it."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "A worktree holder that has NOT settled its tenure (a planning session before its settle exits 0, or a live boundary lease with no `boundary-ended`) is still never taken over: `program boundary` keeps waiting for it, as today. A foreign or unidentifiable holder is still refused. Named tests in tests/program.test.mjs cover both cases."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "While a boundary is deferred because the program worktree is held, the deferral is visible and bounded: `orbit chain program status <id> --json` reports the holder (session id, pid) and how long it has held it, and the waiter does not re-arm without limit (it backs off or stops after a bounded number of re-entries and leaves an untimed wait the operator's `program wake` clears). Tested in tests/program.test.mjs."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "docs/PROGRAM.md ('Runtime available in this change', Boundaries, and section 8.1) and chain/briefs/PROGRAM.md describe the new rule for a settled-but-open planning session, so the operator no longer has to close the planning tab for boundaries to run. tests/program-spec.test.mjs and tests/program-brief.test.mjs pass."
    check:
      command: "node --test tests/program-spec.test.mjs tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

A program's boundary sessions run in the program worktree (`<worktrees>/program-<id>`, branch
`chore/program-<id>`), the same one the interactive planning session was launched in. `programWorkspace` in
chain/program-runtime.mjs returns `busy` while that worktree's lock names a live session, and
`boundaryProgram` then installs a waiter 15 seconds out and returns `program-worktree-held`. The planning
session ends its tenure with `program settle` (exit 0), but the operator's Claude tab stays open, so the session
keeps the lock and every boundary defers until the operator closes the tab.

Observed on program 2026-10-08-1 (2026-10-08): unit 1 ended with found work at 01:41Z and logged
`boundary-pending`; no `boundary-launched` followed. The waiter re-armed every 15 seconds (generation 264 by
02:15Z), the successor's start gate waited its full fifteen minutes, and unit 2 started without a ruling on the
found work. Nothing told the operator why.

Done means a planning session that has settled no longer blocks boundaries, while a session that has not
settled is still never taken over. The design is the implementer's: for example, `settle` recording the
settling session so `programWorkspace` treats that holder as released (and the planning session, if it keeps
talking, may no longer write to the program worktree), or boundaries running in a worktree of their own.
Keep the one-writer rule on the lease (docs/PROGRAM.md section 2, Lease) and the rule that a live, unsettled
worktree is never taken over.

Starting points: chain/program-runtime.mjs (`programWorkspace`, `boundaryProgram`, `settleProgram`,
`installWaiter`), plugin/lib/worktree-owner.mjs (`owner`, `reserve`), chain/program_brief.mjs (how Ops
launches the planning session and reserves the worktree), plugin/hooks/worktree-claim.mjs,
tests/program.test.mjs. Related: NF-MUW7E2Q7RX8Y (archived) added the boundary lifecycle and the
`program-worktree-held` deferral.

Agent decision (2026-10-08, yolo): minted at the operator's request as a bugfix, 3 points, no dependencies.
Why: boundaries are a shipped contract that silently stalls in the normal planning flow. Alternatives: a docs
change telling the operator to close the planning tab (leaves the stall and its silent waiter loop in place).

Agent decision (2026-10-08, yolo): give boundaries a separate `program-<id>-boundary` worktree and branch,
and record successful planning settlement against the session id, pid and exact git lock. Why: the open
planning tab keeps its own files and lock, and neither an unsettled planner nor a new holder inherits a release.
The existing boundary lease remains exclusive. Alternatives: reclaim the original worktree after settlement,
which would also require revoking the open tab's write access in the plugin hooks.

Agent decision (2026-10-08, yolo): stop the 15-second worktree waiter after eight automatic rechecks and
report the holder, lock age and retry state through `status --json`. Why: this bounds the silent loop while
allowing a short exit window; operator `program wake` retries without overriding ownership. The matching
planner's successful settlement also clears its wait. Alternatives: exponential backoff would leave an
unbounded background retry loop.

Regression evidence: the named `BF-MUYWRCBO3U2R: settled planning tab still alive and locked does not stall
found-work boundary` test failed before the fix (`wait` instead of `boundary-launched`) and passes afterward.
