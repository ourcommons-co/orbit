---
id: BF-MVGL13KIYLQA
title: program check --local and supervise --dry-run read backlog records from origin/main, so a draft that mints a member fails with missing ledger record
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a fixture repository whose working tree (committed on the branch, not on origin/main) adds a backlog task and a program draft whose lane plan names it, `orbit chain program check <program> --local` reports the program valid and `orbit chain program supervise <program> --dry-run` ends `program-complete`; both reported `<id>: missing ledger record` before the fix. Without `--local`, `program check`, `ready` and `init` still read the records from the landed base, so a task that has not landed still fails there. A test in tests/program-check.test.mjs covers the check and one in tests/program-dry-launch.test.mjs (or the dry-run's existing test file) covers the dry run, each red before the fix."
    check:
      command: node --test tests/program-check.test.mjs tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found planning RS-MVGJYZIKS0QZ (program 2026-10-20-2, 2026-10-20). The planning unit minted its sixth member,
CH-MVGKI0G4ST0U, in its own branch, as the task asked. `orbit chain program check batches/2026-10-20-2/PROGRAM.md
--local` then failed with `CH-MVGKI0G4ST0U: missing ledger record`, and so did `orbit chain program supervise
... --dry-run`.

**Cause.** `--local` reads the lane plans from the working tree, but `checkProgramFile` (chain/program-check.mjs)
always takes its records from `programRecords(root)`, whose default base is `origin/<base>`, and
`superviseProgramDryRun` (chain/program.mjs) does the same. So the local forms check a local plan against the landed
backlog. A draft that mints a member in the same pull request, the way a planning unit is told to land found work,
can never pass the local check before it lands, which is the check the planning brief asks for.

**Workaround used.** A scratch clone whose `refs/remotes/origin/main` points at the branch head; both commands then
passed (valid, inside the grant; `program-complete`, six units accepted). It changes no shared ref, but it is a
manual step every such planner would repeat.

**Fix shape.** Make the local forms read the records from the working tree (or the branch head) when `--local` is
given, as they already do for plans; leave `program check` without `--local`, `ready` and `init` on the landed base,
so a program still never launches against a task that has not landed.

## Tests that prove it

- A fixture with a minted member only on the branch: the local check and the dry run pass after the fix and failed
  before it.
- The landed forms still refuse the same draft with `missing ledger record`.

## Cause (confirmed 2026-10-21)

Reproduced with two tests red before the fix: `BF-MVGL13KIYLQA: check --local reads task records from the working
tree...` (tests/program-check.test.mjs) and `BF-MVGL13KIYLQA: a dry run reads task records from the working tree...`
(tests/program.test.mjs). Both failed with `<id>: missing ledger record` for every task committed on the branch only.
`checkProgramFile` (chain/program-check.mjs) called `programRecords(root)` with no option, so `landedBacklogDir`
copied `origin/<base>:<backlog dir>` whatever `local` said; `superviseProgramDryRun` (chain/program.mjs) did the
same before its `initProgram`. The fix adds a `local` option to `programRecords` that skips the landed copy and
reads the working tree, passed by `checkProgramFile` when `local` is set and by the dry run always. `check`
without `--local`, `ready` and `init` keep the landed base: the same test asserts all three still report
`missing ledger record` for the unlanded tasks.

## Agent decisions

Agent decision (2026-10-21, yolo): the dry-run regression test lives in tests/program.test.mjs, where the dry-run fixture (`dryFixture`) already is, and AC1's check command names that file instead of tests/program-dry-launch.test.mjs. Why: the AC allows the dry run's existing test file, and the fixture already mints tasks and commits them. Alternatives: a new fixture in tests/program-dry-launch.test.mjs (rejected: duplicates `dryFixture`); a shared helper module (rejected: a larger change than the fix).
Agent decision (2026-10-21, yolo): the dry run always reads records from the working tree. Why: it already reads every plan from the working tree, and `init` and `ready` run their landed check first, so no program launches against an unlanded task. Alternatives: a `--local` flag on `supervise --dry-run` (rejected: the command has no landed mode to contrast with); reading the branch head rather than the working tree (rejected: plans are read from the working tree, and mixing sources would confuse a dirty draft).
