---
id: BF-MWLPSYELY0DZ
title: Stop Ops DRAIN saying needs you after an ended drain's leftover tasks land outside it
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: ops/drain_view.mjs }
    - { kind: path, ref: "<state>/drain/<id>/report.json (written once by ops/drain.mjs as the loop ends)" }
    - { kind: interface, ref: "ledger(backlogOf(main)) in ops/backlog_cli.mjs: every task row with status and archived, read from files" }
    - { kind: fixture, ref: tests/helpers/drain-fixture.mjs }
  outputs:
    - { kind: interface, ref: "drainState, drainRow and reportDetail in ops/drain_view.mjs, given the backlog's current task rows", ac: [AC1, AC2, AC3, AC4] }
    - { kind: interface, ref: "judgeAll in ops/drain_view.mjs: a backlog read only for an ended drain whose report is not complete", ac: [AC5] }
    - { kind: interface, ref: "drain_view.mjs CLI: pane | rows | detail | state", ac: [AC6] }
    - { kind: doc, ref: "docs/DRAIN.md (In Ops) and docs/OPS-MENU.md (DRAIN: an initiative, unattended)", ac: [AC7] }
    - { kind: path, ref: backlog/t-mw3w8o4lv17o.md, ac: [AC8] }
  effects:
    writes: ["ops/drain_view.mjs", "tests/drain-view.test.mjs", "docs/DRAIN.md", "docs/OPS-MENU.md", "changelog.d/bf-mwlpsyely0dz.md", "backlog/t-mw3w8o4lv17o.md", "backlog/bf-mwlpsyely0dz.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: an ended drain (drain.json has ended, ended_by drained) whose report.json says complete false with counts landed 4, failed 2 and blocked 2 (each failed entry carrying route.command, each blocked entry an open_pull_request reason), over backlog rows where all four of those tasks now read DONE, is judged complete by drainState with 8/8 landed and a why saying its leftovers landed after the drain ended. drainRow gives `idle\\tDRAIN: an initiative, unattended · last <id> complete`. reportDetail shows `Routed to you · 0`, prints no `orbit backlog route` line, and lists all eight under Tasks closed, the four late ones marked `landed since the drain ended`. The test 'drain view: leftovers that all landed since the drain ended read complete' in tests/drain-view.test.mjs proves it, and fails on the code before the fix."
    check:
      command: "grep -q 'leftovers that all landed since the drain ended read complete' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The same fixture with one failed and one blocked task DONE stays needs you, reading 6/8 landed with the why `1 failed, 1 blocked`. Routed to you lists only those two, and Tasks closed gains the two late ones. With none DONE, the state, counts, why and task lists match today's. A leftover whose row is missing, or reads anything but DONE or WONTFIX, still counts as not landed: only a status actually read can clear it. A WONTFIX leftover stops counting toward needs you but does not count as landed, the same closed rule ops/drain.mjs uses for complete. If the backlog read throws, the view shows the report as written, still needs you, plus one line naming the read error. The test 'drain view: needs you lists only the leftovers that have not landed' proves the partial, none, missing, WONTFIX and read-error cases."
    check:
      command: "grep -q 'needs you lists only the leftovers that have not landed' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "reportDetail prints no `r` route-command line for a failed or blocked task whose row now reads DONE or WONTFIX or is archived, and still prints it for one that has not landed. The test 'drain view: no route command for a task that is DONE, WONTFIX or archived' proves all four cases."
    check:
      command: "grep -q 'no route command for a task that is DONE, WONTFIX or archived' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: "For every ended drain, complete or not, reportDetail's State line says `report as of <report.ended> · <age> ago`, with the age measured from an injected now, so a report that is days old does not read as live. The test 'drain view: an ended drain says how old its report is' proves it with a now three days after ended."
    check:
      command: "grep -q 'an ended drain says how old its report is' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: regression-test
    text: "The backlog is read only for an ended drain whose report is not complete. judgeAll (or whatever replaces it) takes a lazy backlog loader. Given only complete and live drains it never calls the loader, and given two ended incomplete drains it calls it once. A live drain's state and liveDetail are unchanged when backlog rows are supplied. Opening Ops with only complete drains therefore starts no process beyond today's (the backlog read is in-process, as the view's `initiatives` command already does it). The test 'drain view: the backlog is read only for an ended drain that is not complete' proves it with a counting loader."
    check:
      command: "grep -q 'the backlog is read only for an ended drain that is not complete' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: regression-test
    text: "End to end through the CLI, with no rerun: a drainProject fixture drain ends not complete (the shape of the existing STOP test, where task c never starts), and `state` prints `needs you`. The test then closes c DONE in the fixture backlog. After that, `state` prints `complete`, `pane --row-file` writes the `· last <id> complete` row, `detail` prints no `orbit backlog route` line, and report.json is byte-identical to before: the view overlays the fresh judgement and writes no drain record. The test 'the CLI: an ended drain whose leftover landed later reads complete without a rerun' proves it."
    check:
      command: "grep -q 'an ended drain whose leftover landed later reads complete without a rerun' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC7
    done: true
    text: "Four places describe the new rule. docs/DRAIN.md's In Ops section says that, for an ended drain whose report is not complete, the view also reads the backlog's task statuses and shows leftovers that are now DONE as landed since the drain ended, without rewriting report.json. The complete and needs you rows of docs/OPS-MENU.md's DRAIN table say the same. drainState's state comment in ops/drain_view.mjs says it too. A changelog fragment changelog.d/bf-mwlpsyely0dz.md has one bullet saying what the next `orbit update` changes for a project with an ended drain."
    check:
      command: "grep -q 'landed since the drain ended' docs/DRAIN.md && grep -q 'landed since the drain ended' docs/OPS-MENU.md && grep -q 'landed since the drain ended' ops/drain_view.mjs && test -f changelog.d/bf-mwlpsyely0dz.md"
      expected_exit: 0
  - id: AC8
    done: true
    text: "T-MW3W8O4LV17O, the earlier task for the blocked-only half of this bug, is closed WONTFIX in the same pull request with the reason `superseded by BF-MWLPSYELY0DZ` (orbit backlog status T-MW3W8O4LV17O WONTFIX --reason ...)."
    check:
      command: "grep -qs '^status: WONTFIX' backlog/t-mw3w8o4lv17o.md backlog/archive/t-mw3w8o4lv17o.md"
      expected_exit: 0
  - id: AC9
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a20b52-c62a-7203-9ef6-8e47c30c3876, usage: { input: 82843, cache_read: 1796992, output: 10486 }, context_pct: 36.3 }
---

## The bug

An ended drain keeps saying **needs you** in Ops after its leftover tasks have landed some other way. Its detail pane
also keeps offering route commands for work that is already DONE.

A drain writes `REPORT.md` and `report.json` once, when its loop ends (ops/drain.mjs `main`, around line 1119). The
Ops DRAIN view (`ops/drain_view.mjs`) judges an ended drain from that report alone. In `drainState` (state comment
lines 104 to 114, rule lines 121 to 126), a report with `complete: true` reads complete and any other reads needs you,
with the report's own failed, blocked and pending counts as the reason. `progress` (lines 91 to 102) takes landed and
total from `report.counts`. `reportDetail` (lines 269 to 301) lists the report's failed and blocked entries under
"Routed to you" and prints each one's `route.command`. Nothing rewrites the report after the loop ends. So when the
operator or later sessions land those tasks outside the drain, the view goes on presenting a snapshot as current
state. That snapshot carries an attention flag (needs you, which also feeds FOR YOU through `<cache>/drain.row`),
ready-to-paste commands, and no sign of its age. The only clear today is rerunning `orbit drain <id>`, which launches
nothing but rewrites the report and moves its `ended`: correct, but nobody would guess it, and "run the drain again"
is an alarming thing to do just to refresh a screen.

## What happened (operator's evidence, 2026-11-18)

In an adopting project, drain T-Q070HBGXTDKF ended at 2026-11-12T07:07:34Z, by drained, with 29 of 36 landed, 4
blocked and 3 failed.

- Two of the blocked tasks were only waiting on open pull requests, which merged about two hours later.
- The other five landed over the next three days, one through a backlog close-out.
- By 15 Nov all 36 were DONE on the base branch. On 18 Nov Ops still showed `State: needs you`, 29/36, and the seven
  tasks as failed or blocked.
- The detail pane also still printed three `orbit backlog route <id> ops --detail "... 2 runs ended without landing ..."`
  commands for DONE tasks. Running them would have routed finished work to the operator.
- `orbit drain <id> --check` at the same moment read the backlog fresh and reported all 36 landed.

T-MW3W8O4LV17O saw the same thing on the first real drain (T-MW31AHWT1E2Y): 4 landed, 3 blocked on open pull
requests that merged within four hours. That task covered blocked tasks only. This one supersedes it (AC8).

## Root cause hypothesis

The view treats the report, a record of how the loop ended, as the current state of its tasks. To refute it: a drain
whose leftover tasks read DONE in the backlog's files still shows needs you once the view reads those files.

On parent `939e7a858bd4`, `node --test --test-name-pattern='leftovers that all landed since the drain ended read complete' tests/drain-view.test.mjs` failed with actual `needs you`, expected `complete`, for four DONE leftovers.
At that revision, `ops/drain_view.mjs:121` branches on the saved complete flag, and lines 123–126, 277 and 282
use the original counts, task lists and route commands. The hypothesis predicts that changing only a leftover's
backlog status will change every view of that task while the original report stays byte-identical.

The CLI regression confirms the cause. After STOP left task c open, closing only c in the fixture backlog moved
the view from `needs you` to `complete` with 3/3 landed. The CLI returned the original report bytes after rendering.
The row, list and detail now share one judgement from those statuses for each incomplete report.

## The fix (decided shape)

- **Overlay at read time; do not rewrite the report.** For an ended drain whose report is not complete, read the
  backlog's task rows with `ledger(backlogOf(main)).all`, from `ops/backlog_cli.mjs`. That is an in-process file read
  of the backlog and its archive, which the view's `initiatives` command already imports lazily. Then re-judge each
  task the report did not land (its failed, blocked and pending entries):
  - **DONE**: landed since the drain ended. It counts as landed and leaves Routed to you.
  - **WONTFIX**: closed. It stops counting toward needs you but is not landed, the same closed rule ops/drain.mjs's
    report uses for `complete`.
  - **Anything else, or no row**: unchanged.

  With nothing left, the drain reads complete, with a why saying its leftovers landed after it ended. Keep
  `drainState` pure: pass it the rows, or a judgement derived from them, rather than letting it read files.
- **Backlog status, not GitHub.** Make no `gh` call from the menu. A merged pull request reaches the view when its
  task's DONE reaches the main checkout's backlog, through PULL.
- **No stale route commands.** Never print a route command for a task that reads DONE or WONTFIX or is archived.
- **Show the age.** For every ended drain, the detail's State line says `report as of <ended> · <age> ago`.
- **Process budget.** The backlog read happens only when some ended drain is not complete, once per view invocation
  however many such drains there are. Complete and live drains cost nothing new; the budget note under DRAIN-TRIAL in
  docs/DRAIN.md is unchanged.

Out of scope: a refresh key that rewrites the report, refreshing the row while Ops stays open (the DRAIN-TRIAL
question in docs/DRAIN.md), and Einstein's read of report.json (ops/einstein_brief.mjs), which wants the loop's own
record. `orbit status` and PROGRAMS do not read drain reports; only drain_view.mjs, drain.mjs, einstein_brief.mjs and
design_map_shorten.mjs mention report.json.

Operator decision (2026-11-18): supersede T-MW3W8O4LV17O; this task is the whole fix (blocked and failed tasks, the row, the state word, the detail pane, route commands and the report's age), and its pull request closes T-MW3W8O4LV17O WONTFIX as superseded.

Operator decision (2026-11-18): overlay only; the view re-reads task statuses and never rewrites report.json, so no refresh key is added and the view stays read-only.

Agent decision (2026-11-18): a failed task that now reads DONE counts as landed since, like a blocked one. Why: the operator's evidence had three failed tasks land after the drain and still offer route commands. T-MW3W8O4LV17O's AC2, which kept failed tasks at needs you, is replaced by this task's AC2. Alternatives: keep failed tasks at needs you as T-MW3W8O4LV17O had it (rejected: a DONE task would still be routed to the operator); count only tasks whose pull request merged (rejected: needs a gh call from the menu, and misses a close-out with no pull request).

## Tests that prove it

All in tests/drain-view.test.mjs, beside the existing `drainState` and CLI tests. Strip ANSI (`NO_COLOR=1`, or the
file's `plain` helper) before matching.

- **Pure fixture (AC1 to AC4).** One `record(...)` drain whose report.json has 4 landed, 2 failed (with
  `route.command`) and 2 blocked (with `open_pull_request` reasons), and a backlog-row array in three versions:
  (a) all four leftovers DONE, (b) one failed and one blocked DONE, (c) none DONE. For each, assert the state word,
  landed/total, `why`, `drainRow`'s text, the Routed to you and Tasks closed lists, and whether `orbit backlog route`
  appears. Add the failure modes: a missing row, a WONTFIX row, an archived row, and a loader that throws. Run
  case (a) against the parent commit first and record the failure.
- **Laziness (AC5).** Call `judgeAll` over complete, live and two incomplete-ended drains with a loader that counts
  its calls.
- **CLI (AC6).** Reuse the STOP test's `drainProject` shape. Once the loop ends needs you, close c DONE in the
  fixture backlog (the backlog CLI's `done`, as the fixture's land helper uses it). Then assert `state`, the
  `pane --row-file` row and `detail`, and compare report.json's bytes before and after.

Agent decision (2026-11-24, yolo): count a pending mint in the displayed total when the main backlog confirms DONE or WONTFIX. Why: the original fraction excludes branch-only mints, and a confirmed closure belongs in scope. Alternatives: include every pending mint immediately (rejected: opening the view would change the fraction without new evidence); keep the original denominator after a pending mint lands (rejected: landed could exceed total).
