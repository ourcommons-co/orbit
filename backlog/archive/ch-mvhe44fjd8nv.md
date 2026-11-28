---
id: CH-MVHE44FJD8NV
title: "Agent brief: start a unit in one shell after the ack, from the gate through the worktree, npm ci and the backlog refresh to unit-start"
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
    text: "chain/briefs/AGENT.md section 2 gives the start of a unit as one shell after the ack, in this order, stopping at the first failure: the gate (`orbit chain run boundary $RUN --unit n`, then `orbit chain base-verdict --base <base>`), the open pull request check, the worktree (`git fetch`, `git worktree add`, `npm ci` where the project has a package-lock.json), the backlog refresh (`list --json`, and `show --json` and `ready` for each scope task), then `backlog-refreshed` and `unit-start`; the shell reads each gate answer before it goes on, since `orbit chain run boundary` and `base-verdict` print `stop`, `wait`, `pending` and `red` as successful JSON, not as failures: it creates no worktree and logs no `unit-start` unless the gate printed `go` and the base `green`, and prints the gate's answer and directives for the agent to act on as the steps say (a `wait` with `pending_boundary` goes to `boundary --wait 15`; a `pending` base verdict is re-run once a minute in the foreground, as before). The section says why: each separate command is a model turn, and program 2026-10-20-2 spent 45 to 79 s from `agent-start` to `unit-start` on them (docs/plans/validation-delivery/next-steps/unit-cycle-2026-10-20-2.md). Every rule of steps 1 to 3 still holds as written: the gate's directives are read before the unit starts, a dropped task is named in the cursor, the readiness command applies to the built-in backlog, and a recovery or resumed successor reuses its worktree. tests/batch-briefs.test.mjs pins the one-shell start, its order and the gate branch (no worktree and no `unit-start` on a non-`go` gate), and every command it already pins is still there. Review item: those pins prove the brief's wording and order, not a shell's execution; the recipe's execution is reviewed in the pull request, and the stage's next unit, which runs it, is its executable check (a broken recipe stops that unit at its gate, which the supervisor recovers once)."
    check:
      command: grep -q 'one shell' chain/briefs/AGENT.md && grep -q 'backlog-refreshed' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-1-turnaround-0-2, unit: 3, model: gpt-6.1-sol, pr: 502, cycle_minutes: 16, ci_attempts: 1, first_pass: true }
---

Minted by RS-MVHCE7UMTBQU as unit 3 of the unit-turnaround program (batches/2026-10-21-1/PROGRAM.md). It is the
task's candidate 5 (the backlog refresh) re-read against the logs: the 45 to 79 s from `agent-start` to
`unit-start` is not the readiness commands, which run in a second, but the model turns between the gate, the
worktree, `npm ci`, the refresh and the two log lines, with `npm ci` the one fixed cost among them.

**Why the supervisor does not compute the refresh.** The supervisor never does unit work and has no channel into
the successor's prompt but the handover the predecessor writes; and the readiness of a scope task must be read
after the predecessor's pull request has merged, by the agent that will do the unit, or a stale answer would guess
past a dependency. So the refresh stays the agent's, and the saving is turns, not commands.

**What changes.** Only chain/briefs/AGENT.md section 2 (steps 1 to 3) and the test that pins it. The brief gives
the one-shell recipe literally and keeps every rule of the steps; the agent still reads the gate's directives and
the readiness answers before it starts the unit, from the shell's output. Where a step needs a decision (a
`wait` with `pending_boundary`, a `pending` base, a task to drop), the agent takes it after the shell, as now.

**Reach.** A brief change: each unit agent reads chain/briefs/AGENT.md from the run root's main checkout, which
`orbit chain launch` fast-forwards to the base before every launch (chain/launch-agent.sh, step 1), so the units
launched after this one lands start on the new sequence, within the stage.

## Tests that prove it

- tests/batch-briefs.test.mjs: a case that section 2 names the one shell and its order (gate before worktree,
  worktree before refresh, refresh before `backlog-refreshed` and `unit-start`), and that the pins on
  `orbit chain run boundary`, the `backlog-refreshed` JSON and the dropped-dependency rule pass unchanged.
