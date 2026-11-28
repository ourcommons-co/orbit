---
id: EN-MW2XCCKPU29S
title: Land a drain's routes for twice-failed tasks as one backlog-only pull request when the loop ends
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW1M7LR0RHTS
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When a drain ends with failed tasks and the operator passed `--land-routes`, `orbit drain` cuts one branch from `origin/<base>` in a worktree of its own, runs the backlog CLI's `route <id> ops --detail \"<the report's route detail>\"` there for each failed task, commits with explicit paths, pushes and opens one pull request whose body lists the tasks and their run folders; `report.json` gains `routes_pr` with its number and URL. Without the flag nothing is committed and the report keeps the `route.command` it prints today. A task already routed on the base is left out, and a drain with no failed task opens nothing. tests/drain-routes.test.mjs runs the command as a child process over the drain fixture (tests/helpers/drain-fixture.mjs) with its stub gh extended to record `pr create`, and asserts the branch's diff (only the failed tasks' files, each with `route: { class: ops, ... }`, owner the operator and stream needs_operator), the pull request the stub received and `routes_pr`."
    check:
      command: "node --test tests/drain-routes.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A failure on the way (the push refused, gh failing, a task file whose front matter the route command cannot edit) leaves the report as it is today, adds `routes_pr_error` with the reason, removes the worktree it cut when it holds no commit, and never fails the loop's own exit code. tests/drain-routes.test.mjs covers a failing gh and an uneditable task file."
    check:
      command: "node --test tests/drain-routes.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md's sections on retry and the report describe `--land-routes`, say that the loop still merges nothing (the pull request is the operator's to merge, or a later grant's), and batches/DRAIN-GRANT.md says whether opening that pull request is inside the grant; `orbit help drain` and the changelog fragment name the flag (AGENTS.md requires fragments; compilation into CHANGELOG.md follows later)."
    check:
      command: "grep -q 'land-routes' docs/DRAIN.md && grep -q 'land-routes' lib/operator-help.mjs && grep -q 'land-routes' changelog.d/en-mw2xcckpu29s.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1b8b1-fd09-7f43-950e-3238771e0610, usage: { input: 90636, cache_read: 2245632, output: 16938 }, context_pct: 44.4 }
---

The drain loop (ops/drain.mjs, docs/DRAIN.md) fails a task after two runs that ended without landing, and says so
in its report: the task is listed under Failed with both run folders and the command that would record the route,
`orbit backlog route <id> ops --detail "..."`. It does not run that command. The loop holds no worktree and commits
nothing, and a route is an edit to a task file, which reaches the base only through a pull request. So after a
drain the backlog itself does not show that a task needs the operator: the row is still an agent's TODO, with a
worktree holding commits, until someone reads REPORT.md and routes it by hand. BACKLOG's For me lens and
`orbit backlog blockers` miss it meanwhile.

Wanted: an opt-in step at the end of the loop that lands those routes as one backlog-only pull request, so the
failed tasks show up where the operator already looks. It is opt-in because it is the first thing the loop itself
would commit and publish; batches/DRAIN-GRANT.md today says the loop commits nothing, opens no pull request and
merges nothing, so the grant's wording has to say whether this is inside it (an operator decision to record in that
file, not to assume).

Found while building T-MW1M7LR0RHTS.

Agent decision (2026-11-05, yolo): leave the route out of T-MW1M7LR0RHTS and mint this task. Why: a loop that makes no model call has nobody to watch a pull request's checks, and the grant recorded on 2026-11-04 gives the loop no commit or pull request of its own. Alternatives: edit the task file in the failed task's worktree (rejected: an uncommitted edit in an agent's worktree lands nowhere and dirties the worktree the operator will resume); commit the route on the base from the main checkout (rejected: the pre-commit guard refuses a commit on main, and a guard's refusal means stop).

Tests that prove it: tests/drain-routes.test.mjs, built on tests/helpers/drain-fixture.mjs (a scratch repository
with an origin, a temporary HOME, no inherited ORBIT_* variable, stubs on PATH for `orbit dispatch` and `gh`).
Drive a task whose two runs end without landing, then assert the files on the pushed branch, the pull request the
stub gh received and the report, never a stub's call count alone. Failure modes: gh failing, a task file the route
command refuses to edit, a drain with no failed task.

## Agent decisions

Agent decision (2026-11-08, yolo): keep route publication outside the standing grant and require explicit `--land-routes` approval per invocation. Why: this preserves the existing grant's scope and makes publication opt-in. Alternatives: widen the standing grant automatically (rejected: it would imply approval for unattended publication); omit route publication entirely (rejected: it would leave twice-failed tasks absent from the operator's backlog views).

Agent decision (2026-11-08, yolo): update AC3 to check the changelog fragment required by AGENTS.md. Why: the repository forbids direct Unreleased edits and compiles fragments after they land. Alternatives: edit CHANGELOG.md directly (rejected: violates repository policy); compile the new fragment in this PR (rejected: the checker requires compiled fragments to exist on the base).
