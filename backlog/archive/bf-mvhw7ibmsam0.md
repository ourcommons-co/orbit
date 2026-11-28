---
id: BF-MVHW7IBMSAM0
title: "The program planning launch reuses a spent program id: workspace() skips only an existing worktree or branch, not a program state dir or a landed program folder"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With no worktree and no branch for 2026-01-02-1 but a program state directory `.orbit/programs/2026-01-02-1/program.json` under the scratch main checkout, `workspace(p, '2026-01-02')` returns `chore/program-2026-01-02-2`; the same with only a landed `batches/2026-01-02-1/PROGRAM.md` in the plans directory and no state dir. Both cases are named tests in tests/program-brief.test.mjs beside the collision-free workspace test; they fail on the code before the fix (it returns `-1`)."
    check:
      command: node --test tests/program-brief.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-runtime-fixes-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, pr: 571, cycle_minutes: 12, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by program 2026-10-21-2's planning session on 2026-10-21. Ops → PROGRAMS → New program calls
`program_brief.mjs --workspace <main>` (ops/agents.zsh `_wt_program_plan`), and `workspace()` in
chain/program_brief.mjs picks the first `<date>-<n>` whose worktree `<worktrees>/program-<id>` does not exist and
whose branch `chore/program-<id>` is not in the main checkout. Program 2026-10-21-1 had been planned, run to
`program-complete` and landed (batches/2026-10-21-1/, `.orbit/programs/2026-10-21-1/`), and its planning branch
and worktree were gone, so the launch at 19:55 local on 2026-10-21 created `program-2026-10-21-1` again and the
brief told the session to "reserve program id 2026-10-21-1". The id was spent: `program init` would have refused
the state dir, and `batches/2026-10-21-1/PROGRAM.md` already held another program. The planning session planned
2026-10-21-2 from that worktree instead (recorded in batches/2026-10-21-2/PROGRAM.md).

**Cost while open.** Each time a day's earlier program has landed and its branch is deleted, the next New program
tab starts under a spent id, and the planner must rename the program by hand; the planning worktree's name then
differs from the id, so `settlingPlanner` (chain/program-runtime.mjs) cannot attest the planner's settlement.

**Root-cause hypothesis.** `workspace()` consults only the two artefacts the launch itself creates. A program id
is also spent once `.orbit/programs/<id>` exists under the main checkout (`programsDir`, chain/program-paths.mjs,
already imported by chain/program_brief.mjs) or `<plans>/<id>/PROGRAM.md` is landed. Confirm by reproducing the
2026-10-21 case under a scratch HOME: a state dir and no branch or worktree.

**Fix shape (the implementer chooses).** Skip an id whose state dir or landed program folder exists, in the same
loop, reading the plans directory from the project config (`chain.plans`). Keep the existing collision test green.

## Tests that prove it

- The two cases in AC1, red before the fix.
- The existing 'program brief CLI supplies a collision-free workspace' test keeps passing, and the `--workspace`
  CLI still prints branch and worktree on two lines.

## Implementation evidence

Confirmed the root-cause hypothesis at `chain/program_brief.mjs:17`: the original loop considered only the
planning worktree and branch. Before the fix, `node --test --test-name-pattern='program (brief CLI supplies|planning workspace skips)' tests/program-brief.test.mjs`
passed the existing collision/CLI case and failed both new named regressions, each returning
`chore/program-2026-01-02-1` instead of `chore/program-2026-01-02-2`. The landed-folder case commits its
fixture under configured `batches`, rather than the fixture's default `plans`; the state case also checks an
unfinished state directory after removing `program.json`.

Agent decision (2026-10-22, yolo): skip existing state and configured plan directories in the current allocation loop. Why: either directory spends the id, including unfinished state, and the existing path helpers preserve state-root resolution. Alternatives: inspect only `program.json` and `PROGRAM.md` (rejected: incomplete directories still reserve the id); check only runtime state (rejected: a landed program can exist before initialisation).

Sibling search: the Ops caller uses this allocator directly; program initialisation already refuses an existing
state directory. The deprecated batch planner allocates a different namespace without a persistent program id.
No additional defect found.
