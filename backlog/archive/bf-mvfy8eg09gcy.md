---
id: BF-MVFY8EG09GCY
title: The hold scan counts a read-only git -C (status, log, show, diff) as working in that worktree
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
    text: "A named regression feeds claudeTouches (ops/agent_holds.mjs) a working session whose transcript ran only read-only git against another worktree (git -C <path> status, log, show, diff, rev-parse, branch --list) and that worktree holds nothing from it; before the fix each is a cd touch. A git -C that writes (commit, add, switch, checkout, reset, stash, merge, rebase, push, worktree remove), or a cd that runs any command there, still holds. The classification is an allow-list of read-only subcommands, so an unknown subcommand still holds (fail closed). The dispatch guard and wt clean see the same holds."
    check:
      command: node --test tests/ops-tooling-agent-holds.test.mjs tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 8, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 608, cycle_minutes: 25, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while codifying DO-MVFY8EB7VJZI (2026-10-20). `commandPaths` (ops/agent_holds.mjs) returns every `cd`,
`pushd` and `git -C` target in a Bash command, and `claudeTouches` records each as a `cd` hold, whatever the command
does. So a working session that only reads another task's worktree with `git -C <path> status` holds it, and
BACKLOG refuses that task's dispatch (the EN-MVEUZHA0NGL4 incident; BF-MVEX7TIP7717 fixed the refused and the idle
cases, not this one). Codex rollouts go through `codexTouches` with the same `commandPaths`.

Root-cause hypothesis to confirm first: the touch is recorded from the path alone, with no look at the git
subcommand. Refuted if a read-only `git -C` is already excluded somewhere and the hold came from another touch.

Constraints: fail closed. Only an explicit allow-list of read-only git subcommands, with no write flags (for
example `branch` with no name, `stash list` but not `stash`), stops counting. A `cd <path> && <anything>` still holds,
since the command runs there. Keep DO-MVFY8EB7VJZI's warning in the briefs: it also covers edits and cd.

## Tests that prove it

- Read-only `git -C` forms hold nothing (red before); write forms and `cd` still hold; an unknown subcommand holds.
- The same for a Codex rollout's command.
- The existing agent_holds and guard cases stay green.

## Unit 8 investigation (2026-10-23)

Confirmed the recorded hypothesis on base `2c7dd996`: `commandPaths` returns every `-C` match without looking
at its subcommand (ops/agent_holds.mjs), and both transcript readers turn it into a `cd` touch. The new
Claude and Codex read-only regressions fail with an extra `/w/target` touch; the dispatch regression returns
`goto` instead of `dispatch`. The pre-fix check ran 75 tests: 70 passed and five failed on this behavior.
Write/unknown-command controls passed. The cleanup consumer uses the same formatted HOLD records.

Agent decision (2026-10-23, yolo): exempt only simple git invocations with allow-listed read-only operations and options; keep complex shell forms and unknown options held. Why: absence of a hold must be proved conservatively. Alternatives: deny-list write flags (rejected: new or abbreviated flags can escape it); treat every git inspection as work (rejected: preserves the reported dispatch bug).

The cleanup regression also failed on the base: `wt clean -n` kept the landed worktree after only
`git -C TARGET status --short`; after the fix it would remove that worktree, while `add` and `cd` keep it.
The operation/option allow-list lives in the shared scanner. Codex direct exec arguments are decoded before
classification; unfamiliar call wrappers retain the old conservative scan. Process cwd, edits, workdir and
refused-call handling remain authoritative. The sibling search found both providers already share this function;
consumer policy in BACKLOG and `wt clean` needs no separate exception. Isolation warnings in the briefs stay.

Review caught a compound-shell hazard: a function could redefine `git` before a later `git status`.
Regressions for both providers failed on that input, then passed after limiting exemptions to lists made
entirely of proven read-only git calls. Mixed writes, environment/config setup and unknown shell segments
retain every target. Existing relative/dynamic path extraction limits and ambient executable/config state
are unchanged; expanding either would be separate scope. No minor findings remain.
