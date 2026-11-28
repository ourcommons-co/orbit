---
id: BF-MVNNIB5CODSV
title: BACKLOG and dispatch hold every task planned in an unfinished stage of a non-terminal program
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Over a fixture program state dir (CHAIN_PROGRAMS_DIR) holding a non-terminal program whose snapshot has a started stage with no live member run and an unstarted stage whose lane plan names TODO task T-PLANNED, BACKLOG's live scan records a program hold for T-PLANNED (a reader beside ops/batch_claims.mjs's batch claims, not folded into batchClaims), the In flight lens tags the row `planned in program <id>, stage <stage>` instead of listing it in Ready to dispatch, and `backlog_view.mjs guard T-PLANNED` returns `refuse` with a why naming `planned in program <id>, stage <stage>` and the override. A task of the started stage that no live run claims is held the same way. The named test 'program claims: a task planned in an unstarted stage of a non-terminal program is held in BACKLOG and refused at dispatch' fails on the code before the fix (the task shows free and the guard says dispatch)."
    check:
      command: "grep -q 'program claims: a task planned in an unstarted stage of a non-terminal program is held in BACKLOG and refused at dispatch' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Failure modes, in the named test 'program claims: a terminal program and an ended stage hold nothing, and an unreadable program state is reported, never read as no holds': a program whose program.json carries `terminal` holds none of its tasks; a stage with a `stage-end` entry in the program log holds none of its tasks; a task the program logged `unit-skipped`, `unit-superseded` or `task-transferred` away from a stage, or one that is DONE, is not held for that stage; and a program dir whose program.json or program log cannot be parsed is named in the live scan's errors, shown in BACKLOG's header, and makes the guard refuse a dispatch with that reason (not dispatch it as free)."
    check:
      command: "grep -q 'program claims: a terminal program and an ended stage hold nothing, and an unreadable program state is reported, never read as no holds' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "An explicit operator override dispatches a held task: `orbit dispatch <id> --headless --outside-program` and the BACKLOG dispatch key's typed confirmation in `_task_pick` (ops/agents.zsh). Without the override both refuse it. The overridden dispatch appends a record the program reads (a validated program event such as `task-dispatched-outside`, with task, stage, time and worktree), and when that stage starts, chain/program-start.mjs's pre-flight drops the task with reason code `dispatched_outside_program`, naming when and where it was dispatched, so the run's drop paragraph and `program status --json` show it and the planned unit is not silently emptied. The program's own start of the stage is not refused by its own hold (chain/program-claims.mjs still reads only live batch claims and pending members). Named test in tests/program-boundary.test.mjs: 'a task dispatched outside its program by override is dropped at start as dispatched_outside_program'."
    check:
      command: "grep -q 'a task dispatched outside its program by override is dropped at start as dispatched_outside_program' tests/program-boundary.test.mjs && grep -q -- '--outside-program' ops/agents.zsh && zsh -n ops/agents.zsh && node --test tests/program-boundary.test.mjs tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "docs/OPS-MENU.md's BACKLOG section describes the program hold next to the batch claims (`planned in program <id>, stage <stage>`, when it ends, the override) and its 'Behaviour the tests pin' list names AC1's and AC2's tests."
    check:
      command: "grep -q 'planned in program' docs/OPS-MENU.md && grep -q -- '--outside-program' docs/OPS-MENU.md && grep -q 'program claims: a terminal program and an ended stage hold nothing' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes, with zsh -n on ops/agents.zsh and ops/backlog.zsh.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17b7a-f5fe-7fe2-ad7a-b96e05c8ccb7, usage: { input: 138692, cache_read: 4389120, output: 26893 } }
---

A task planned in a stage of a running program looks free in BACKLOG and to the dispatch guard until that stage's
member run is live. Anyone can then dispatch or close it outside the program, and the planned unit is emptied with
nothing to warn about it. While a program is not terminal, every task in a stage plan it has not finished should
show as held, labelled `planned in program <id>, stage <stage>`, and dispatching one should need an explicit
override that the program then sees.

## Evidence (program 2026-10-23-1)

- Two planned units were skipped because their tasks were closed outside the program after planning.
  NF-MV3IAFK5FX90 was closed in a separate worktree (ac8abca, 2026-10-23) before `init`:
  batches/2026-10-23-1/report-ops-features.md, unit 2, "skipped: task DONE before init, dropped at start".
  NF-MV8S9J43MM98 was closed outside the program (55d2134): batches/2026-10-23-1/report-project-map.md, unit 1,
  "skipped: task closed outside the program, dropped at start (lease 25)".
- `program ready` warned about the two dirty worktrees, but nothing stopped the dispatch that made them.

## Cause to confirm

Reproduced before changing production code (2026-10-27):
`node --test --test-name-pattern='program claims: a task planned' tests/ops-backlog.test.mjs`
exited 1: expected `refuse`, actual `dispatch`; the fixture's In flight output was empty.
The hypothesis below is confirmed by this fixture and the scan's sole use of `scanBatchClaims`:
`ops/batch_claims.mjs:26` skips non-live runs and `readBatchRuns` can only see existing runs.
A separate reader of unfinished program stage snapshots will cover both gaps without changing a program's own
batch-claim checks. The hypothesis would have been refuted by a refusal or program tag before the fix.

Hypothesis: ops/batch_claims.mjs only reports tasks of live runs. `batchClaims` skips any run for which `runIsLive`
(chain/run.mjs) is false, and `readBatchRuns` reads only member runs that already exist under the runs dir. A
program's unstarted stage has no run yet, and a started stage between runs has none live. So its tasks are absent
from `live.batch`, which is the only program-related fact these readers get:

- BACKLOG's In flight lens: `inFlightTag` in ops/backlog_view.mjs, fed by the `live` command, which ops/backlog.zsh's
  `_backlog_live` runs;
- the dispatch guard: `guard` in ops/backlog_view.mjs, called through `_backlog_guard` (ops/backlog.zsh) by
  `_task_pick` and `_task_headless` in ops/agents.zsh. ops/agent_holds.mjs reports only agents holding worktrees.

To confirm: run AC1's fixture on the parent commit. The guard returns `dispatch` and the row has no tag. If the
guard already refuses, the hypothesis is wrong; investigate again before fixing.

## Where program state lives (the reader to build on)

- `.orbit/programs/<id>/` under the main checkout (`programsDir` in chain/program-paths.mjs, overridden by
  CHAIN_PROGRAMS_DIR): `program.json` (`state.snapshot.stages[].lanes[].plan_snapshot.units[].scope.tasks`,
  `state.terminal`) and the program log (`readLog(dir)`: `stage-end`, `unit-skipped`, `unit-superseded`,
  `task-transferred`).
- `loadProgram(id, { dir, readOnly: true })` in chain/program.mjs reads both, plus member runs. `tasksLeft` in
  chain/program-model.mjs already computes a stage's remaining tasks: plan tasks minus disposed ones, DONE ones and
  routed ones. `program status --json` exposes the same through `stages` and `lanes[].plan_snapshot`.
- The override's record has to reach the start pre-flight: `startMemberRun` in chain/program-start.mjs, the
  `verdict.drop` from chain/ready.mjs, and `dropParagraph` in chain/start.mjs.

Keep the program hold out of `batchClaims`: chain/program-claims.mjs calls it for a program's own start, and folding
the hold into it would make a program refuse its own tasks.

Agent decision (2026-10-25, yolo): keep the program hold as a reader separate from `batchClaims`, with the override named `--outside-program`. Why: chain/program-claims.mjs calls `batchClaims` for a program's own start, so folding the hold into it would make a program refuse its own tasks. Alternatives: extend `batchClaims` to cover programs (rejected: it would break a program's own start); hold only unstarted stages (rejected: a started stage between runs has the same gap).

## Related

- T-MVMHTTQI4RG8 (a unit whose every task drops ends with no PR): handles the unit after a drop. This task stops the
  drop being caused by an unseen outside dispatch.
- T-MVMA2B445FR0 (`backlog ready` reports a DONE task ready): how closed tasks reach plans.
- BF-MV8PX8D3PZ8W (REFRESH closes a task a live run holds) and BF-MUZ3K8GI8I0Z (dead supervisors released): earlier
  fixes to the same claims. ops/backlog_refresh.mjs reads `live.batch` too. Check it as a sibling, and list it as
  found work if it should honour program holds; it is not in this task's scope.

## Tests that prove it

- AC1 and AC2 in tests/ops-backlog.test.mjs, next to 'batch claims: a live run's units not yet ended claim their
  scope.tasks; ...'. Use a fixture program dir written by the test (program.json with a two-stage snapshot, a
  program log) and the `guard` and `live` commands over a fixture backlog. Strip ANSI before matching. Run AC1 on the
  parent commit first and record the failure.
- AC3 in tests/program-boundary.test.mjs, next to the BF-MV3SC904FAPG case ('a task that landed before the start is
  finished, not claimed'), with `startMemberRun`'s injected check, and a source pin on the zsh override in
  tests/ops-backlog.test.mjs.
- The view writes nothing: the existing tree digest around the `live` and `guard` commands still holds.

## Confirmed cause and fix

Parent: `6f2c8ed69fac2614c9846070a908f895753acf71`. The required AC1 test failed before any
production changes: guard `dispatch`, empty In flight rows. The regression now passes using a separate
`ops/program_claims.mjs` snapshot/log reader and the existing `tasksLeft` disposal semantics. Program
read errors remain visible and refuse dispatch. The view still changes only its external cache.

Dispatch checks the reservation again under the launch lock, records a validated outside handoff under the
program lock, and the member pre-flight carries it into `verdict.drop` with time/worktree evidence. Ordinary
claim refusals remain; only task IDs derived from the program's outside-dispatch events are exempted.

CI run 40449075700 caught two integration issues: WORKTREES also consumes `live` without a cached backlog
ledger, and the dispatch reservation source pin assumed launch immediately followed reservation. The live
reader now keeps program holds conservatively without a ledger and still publishes worktree facts; the pin
checks reservation, durable handoff and launch in order, including refusal cleanup. Both tests are included
in the affected-test map, alongside a regression with an unavailable backlog CLI and no cached ledger.

Agent decision (2026-10-27, yolo): serialize outside handoffs with member launches and keep the handoff if provider launch fails. Why: a program must not reclaim a task after the operator handed its worktree out, and the durable record makes a retry explainable. Alternatives: write only after launch (rejected: a program could start between the outside launch and the record); erase the event on failure (rejected: provider failure may occur after work began and an erase would lose the audit).

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries, in order (session bb5aac90-fe44-4c6e-b69f-6342b82fb29e):
- Project: "why were program task claims kept separate from live batch claims in backlog dispatch"
- testing-and-verification: "Prefer a failing fixture regression and fail-closed malformed-state cases when adding program dispatch holds"
- code-design-and-refactoring: "Prefer a separate program hold reader reusing remaining-task semantics over broadening live batch claims"
- reliability-and-operations: "Prefer durable validated override events under the program lock when releasing planned task holds"
- POSD-19-WRITE_FAILING_TEST_BEFORE_BUGFIX: applied: AC1 failed on parent before the fix; retained beside the batch claim tests.
- TF-14-WRITE_TO_SPECIFIC_READER: applied: reader and handoff comments explain why program reservations differ from live claims and why publication precedes launch.
- PH79EE51042E750F548375-S1-CLAIM_REFUSALS_STAY_STRICT: applied: ordinary pre-flight drops keep the DONE-only exemption; the task's explicitly required operator override uses a separate event-derived task set.
- none found (reliability-and-operations domain query): no returned applies_when matched this local log transaction; the fitting project claim rule above supplied the relevant constraint.

## Found work

T-MVQ5MDSUCZAU — REFRESH must honour tasks reserved by unfinished program stages (3 points,
depends on this task). `ops/backlog_refresh.mjs` still gathers only batch claims and lacks a program holder
reason; captured separately without expanding this fix.

T-MVQ6BKJCKOCW — PTY cleanup should ignore unrelated process churn when no owned session survives
(2 points, no dependency). Broader local runs failed teardown with an empty owned-process set; captured
separately from this task's passing acceptance regressions.

Lesson: none. The violated reservation invariant is now covered by regression tests and the guard.
