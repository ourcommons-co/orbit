---
id: T-MW22UHHKUJFM
title: Stop plans asking a worktree-isolated unit for a by-hand run under a temporary HOME
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-dispatch-path-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/BATCH.md's plan-writing guidance (section 3.2, Units) tells a planner that a unit in a worktree-isolated session cannot set HOME on a command, so a criterion needing an observer or other tool under a temporary HOME is written as a test that passes its own environment to a child process, or is left to the operator from the start. tests/helpers/ops-fixture.mjs, the example of the first, exists."
    check:
      command: "grep -q 'temporary HOME' docs/BATCH.md && test -f tests/helpers/ops-fixture.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Re-point AC1 and its grep from the retired program Planning stages brief to the plan-writing guidance in docs/BATCH.md: require temporary-HOME observations to use a fixture child process or be assigned to the operator up front; keep tests/helpers/ops-fixture.mjs as the example.

Plan batches/p15-dispatch-path/PLAN.md asked unit 2 for a repeated-request measurement against an observer started from
the unit's code, which needs a temporary HOME so it leaves the machine's observer alone. The unit could not run it, and
T-MW1AQK9G3J2E ended routed to the operator with its code landed and that criterion open. The plan could have said so
when it was written, and saved the unit's attempts and a routed end.

The refusal, from the unit's transcript (session 3660b94d-5b10-40ae-bbd0-04f9e57e166d), on
`HOME=/tmp/... node .orbit/scratch/measure.mjs ...`:

> This session is isolated in the worktree ..., but this command sets HOME, injecting git configuration whose effect on
> where git writes can't be verified. Refusing to run it

This text is in none of Orbit's hooks or code (`grep -rI 'injecting git configuration' plugin ops chain lib bin tests`
finds nothing) and `plugin/hooks/worktree-isolation-guard.sh` is a SessionStart notice that never blocks, so the check
appears to come from the Claude Code harness, for a session launched with worktree isolation. Orbit cannot widen it, and
a guard's refusal means stop, so the fix is in how plans are written, not a change to a guard. Moving the assignment
into a throwaway script only hides the same action from the check; a test in the suite that hands a child process its
own environment is the existing pattern (tests/helpers/ops-fixture.mjs).

This changes one brief section, Planning stages, as AGENTS.md asks, and keeps within the brief's size tests. Whether the
same sentence belongs in docs/PROGRAM.md's section on planning is the implementer's call; the brief is what a planner
reads.
