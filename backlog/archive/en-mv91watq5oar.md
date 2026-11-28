---
id: EN-MV91WATQ5OAR
title: "PROGRAMS pane and program status show a program's logged holds: reason, scope, stage, task and the wake --release command"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: agent, program: 2026-10-15-1, run: 2026-10-15-1-survive-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "`statusDetail` (ops/program_watch.mjs) lists every active program `held` event the status query returns in `holds` (chain/program.mjs, the `held` events without a `released` naming them) on the `Waiting on:` line: for each, its reason, scope, stage (and lane and task when present), its age, and the command that releases it, `orbit chain program wake <program> --release <held id>`; a hold with `effective: after-stage` says it takes effect after that stage, and `Next:` carries `(held: <reason>)` when such a hold is why the decision is `wait`. Admission (headroom) holds keep their current lines. Named tests in tests/ops-program-watch.test.mjs over the program fixture: 'program detail explains a program hold with its reason, task and release command' (a `held` with scope program, reason route, effective after-stage and a task, logged on the fixture program: the line names the reason, the stage, the task and the release command with the hold id) and 'program detail drops a released hold' (the same hold followed by a `released` naming it: no such line); each fails on the parent commit."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Program status paragraph (PROGRAMS: plan and track work) says the `Waiting on:` line also shows the program's logged holds with their reason, scope, stage, task and release command, and its 'Behaviour the tests pin' list names the two new tests."
    check:
      command: grep -q -- '--release' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, zsh -n on any changed zsh file included.
    check:
      command: npm test
      expected_exit: 0
---

Found by program 2026-10-15-1's planning session on 2026-10-15, under program mint slot 1. The operator asked for a
hardwired break after stage `survive` (an `orbit update` point), so the session logged a `held` event (id
c5cde4d3-370a-4194-85ea-74d5af2e95d4, scope `program`, reason `route`, effective after stage `survive`, task
T-MV910BJ6GA3F). `orbit chain program status 2026-10-15-1 --json` lists it under `holds`, but the operator's
screenshot of Ops → PROGRAMS → Program status at 04:38Z showed `Next: wait` and no `Waiting on:` line: the hold is
invisible in the view the operator watches, and when the stage ends the pane will say `Next: wait` with no reason
and no hint that an update and a `wake --release` are what it waits for.

The code as it is. `statusDetail` (ops/program_watch.mjs:51-69) builds the `Next:` and `Waiting on:` lines from
`status.admission_holds` only (:53): the headroom holds with `codes`, `readings` and `recheck`, plus a held program
worktree (:58-61). The status query (chain/program.mjs, `programStatus`) already returns `holds`, the active `held`
events (chain/program-model.mjs `activeHolds`, :32: a `held` with no later `released` naming its id), with `id`,
`scope`, `reason`, `effective`, `stage`, optional `lane`, `task` and `detail`; `evaluateProgram` applies them (:374
a program hold effective now, :380 one effective after an earlier stage, :143 lane holds). Nothing in the pane
reads `status.holds`. docs/OPS-MENU.md:533-548 describes `Waiting on:` as the admission holds and the worktree
hold only. tests/ops-program-watch.test.mjs:250-291 pin the memory hold, the worktree hold and the no-hold case;
none covers a logged `held`.

Expected: the pane shows what the program is waiting on whatever kind of hold it is, with the one command that
clears it, so the operator never needs the JSON to learn why a program sits at `wait` with no wake time
(docs/PROGRAM.md section 8.2: a held program is re-entered with `wake --release <held id>`).

## Tests that prove it

- The lines as a pure function: `statusDetail` over `programFixture` (tests/helpers/program-fixture.mjs) with a
  `held` appended to the program log, ANSI stripped with the file's `plain` before matching, as 'program detail
  explains a memory hold even after an unrelated event' (tests/ops-program-watch.test.mjs:250) does; a second case
  with the matching `released`.
- `renderProgramStatus` over the same fixture carries the line into the dashboard, as :404 checks both renderers.
- The view writes nothing: the existing digest-before-and-after pattern of the ops view tests.

## Decisions

Agent decision (2026-10-15, yolo): render the logged holds in the existing `Waiting on:` line beside the admission holds, reading `status.holds` the query already returns, rather than a new pane section or a status-query change. Why: the line is where the operator already looks for why `Next:` has not run, the data is already in the status JSON, and the docs describe that line as the explanation of waiting. Alternatives: a `Holds:` section of its own (rejected: two places to explain one wait); fold logged holds into `admission_holds` in chain/program.mjs (rejected: they have no codes, readings or rechecks, and the recheck counter semantics would not apply).

Agent decision (2026-10-15, yolo): `statusDetail` takes an optional `{ at }` clock (default now) for the logged holds' age, which `renderProgramStatus` passes from its own `at`, and each logged hold's entry also carries its `detail` after the reason. Why: the status object has no observation time of its own (the worktree hold's age is precomputed in the query), and the detail is the planner's own words for why it held. Alternatives: precompute `held_ms` per hold in chain/program.mjs `programStatus` (rejected: changes the status JSON for a display need); omit the detail (rejected: the reason alone, such as `route`, does not say what the operator is to do before releasing).
