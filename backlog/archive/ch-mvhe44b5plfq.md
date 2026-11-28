---
id: CH-MVHE44B5PLFQ
title: "Agent brief: draft the handover during the CI wait and close the unit out in one shell once the pull request has merged"
type: CH
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/AGENT.md section 3 says that while the pull request's checks run the agent drafts the successor's handover body (section 5, step 1) and the final-evidence paragraph for the pull request body with the run id and head, result pending; and that once the pull request is MERGED (or green, where the run's `authorisation.merge` leaves it open) it closes the unit out in one shell, in this order: the evidence `gh pr edit <pr> --body-file`, `gh run list` for `ci_attempts`, `orbit chain usage`, `orbit chain run log $RUN unit-end`, then the one judge of what comes next, unchanged (`orbit chain context-pct`, the `context` log line, `orbit chain run boundary $RUN --unit n --pct p`), and on `handover` the drafted body through `orbit chain run handover $RUN <next_unit> --body-file` and `orbit chain run log $RUN handover-ready`, after which the agent ends its session; on `continue` the shell ends there and the agent goes on with unit n+1 from section 2; on `stop` it runs `orbit chain run stop` with the reason (a Codex unit always hands over, and the plan's last unit stops with `plan-complete`, as now). The section says why: each separate command is a model turn, and program 2026-10-20-2 spent 65 to 157 s from `ci-ok` to `unit-end` and 10 to 44 s more to `handover-ready` on them (docs/plans/validation-delivery/next-steps/unit-cycle-2026-10-20-2.md). The queued-handover path (a member run with `queued_files`) and the Codex cap path (section 3, step 6) keep their own order, stated beside it. docs/BATCH.md's rule stands and the brief still says so: CI evidence goes in the pull request body, never in a commit of its own. tests/batch-briefs.test.mjs pins the one-shell close-out and its order (the boundary decision between `unit-end` and the handover included), and every command it already pins (`orbit chain run handover`, `handover-ready`, `unit-end`, `orbit chain usage --session $CHAIN_SESSION_ID`, the `ci_attempts` read) is still there. Review item: the pins prove the brief's wording and order, not a shell's execution; the recipe's execution is reviewed in the pull request, and the stage's next unit, which runs it, is its executable check (a broken close-out leaves no `handover-ready`, which the supervisor recovers once)."
    check:
      command: grep -q 'one shell' chain/briefs/AGENT.md && grep -q 'evidence-only commit' chain/briefs/BACKLOG-UNIT.md && node --test tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-1-turnaround-0-2, unit: 2, model: gpt-6.1-sol, pr: 501, cycle_minutes: 17, ci_attempts: 1, first_pass: true }
---

Minted by RS-MVHCE7UMTBQU as unit 2 of the unit-turnaround program (batches/2026-10-21-1/PROGRAM.md). It takes
the task's candidates 3 (the evidence write between green and `unit-end`) and the agent-side part of 4 (the
handover turns between `unit-end` and `handover-ready`) together, because both are the same thing: model turns
after green that need no new information.

**Why.** In program 2026-10-20-2 the agent, after its poll saw `ci-ok` green and the pull request merged, ran the
final-head `gh pr edit`, a `gh pr view`, a `gh run list`, `orbit chain usage` and `unit-end` as separate turns
(65 to 157 s after `ci-ok`), then wrote the handover body, ran `orbit chain run handover` and logged
`handover-ready` (10 to 44 s more). None of those turns waited on anything but the model: the handover body and
the evidence paragraph can be written while CI runs, and the commands can run in one shell once the merge state is
known. Nothing the boundary verifies changes: `unit-accepted` still reads the merge and the CI verdict from
GitHub, and the evidence still lands in the pull request body.

**What changes.** Only chain/briefs/AGENT.md (section 3, steps 1, 6 and 7, and section 5) and the test that pins
it. The brief gives the one-shell recipe literally, as it gives the other commands: a shell that reads the run id
and head from `gh pr view`, writes the evidence body, reads `ci_attempts` and usage into variables, and logs
`unit-end`, then runs the boundary decision as section 2 step 7 has it and branches on its answer (`handover`,
`continue` or `stop`), logging the handover and `handover-ready` only on `handover`, stopping at the first failure
so a failed `unit-end` never leaves a `handover-ready` behind it. The judge of what comes next is not bypassed:
the shell runs it, and a Claude agent or a last unit gets the same `continue` or `stop` it gets today. The agent still ends its session only after that shell; the supervisor
waits for its exit as before (one agent in flight).

**Reach.** A brief change: each unit agent reads chain/briefs/AGENT.md from the run root's main checkout, which
`orbit chain launch` fast-forwards to the base before every launch (chain/launch-agent.sh, step 1), so the units
launched after this one lands run on the new close-out, within the stage.

## Tests that prove it

- tests/batch-briefs.test.mjs: a case that the agent brief's close-out names the one shell and its order (evidence
  edit before `unit-end`, `unit-end` before the handover, the handover before `handover-ready`), and that the
  drafting-during-CI rule is in section 3; the existing pins on the handover, `unit-end`, usage and `ci_attempts`
  commands pass unchanged.
- AC1's grep pairs the brief's claim with BACKLOG-UNIT.md's standing rule on evidence commits.

Agent decision (2026-10-21, yolo): Keep the literal Bash/jq recipe in the brief and retain drafts in ignored worktree paths until consumed. Why: meets the requested one-shell ordering without changing chain runtime and permits safe cleanup. Alternatives: add a runtime helper (rejected: outside this unit's allowed files); remove the worktree immediately at merge (rejected: deletes the drafted inputs before consumption).
