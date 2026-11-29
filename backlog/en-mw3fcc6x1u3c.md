---
id: EN-MW3FCC6X1U3C
title: Re-point the design-map consultation A/B cohort from the next program to task ids read at headless dispatch
type: EN
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`orbit design-map study assign`, `enrol` and `teardown` accept `--cohort <name>` beside `--program <id>`. A cohort's roster names task ids (`{cohort, units: [{task, kinds, points}], excluded: [{task, reason}]}`), its frozen rows are keyed by task id, and its switch is `<state>/design-map-study/<name>/study.json`. `--program` behaves as before. tests/design-map-study.test.mjs proves assign, enrol, verify and teardown for a cohort, and the refusals (a task both assigned and excluded, a second enrolment, an assignment made for another cohort), in the test 'a task cohort is assigned, enrolled, verified and torn down by task id'."
    check:
      command: "grep -q \"^test('a task cohort is assigned, enrolled, verified and torn down by task id'\" tests/design-map-study.test.mjs && node --test tests/design-map-study.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: behaviour-test
    text: "A headless dispatch of a task in an enrolled cohort gets its frozen arm whichever launcher starts it (Morse, `orbit drain` or `orbit dispatch --headless` by hand): arm B's brief carries the frozen consultation procedure, arm A's carries none, the arm's deny roots are applied to the launch as they are for a program unit, and one `launch` record is appended to the study's records/exposures.jsonl with the task id, arm, pair, attempt, launcher, provider and model. A second launch of the same task keeps its arm and counts the next attempt. A task outside every cohort is dispatched exactly as today, and a malformed switch refuses the launch. tests/dispatch-headless.test.mjs proves it in the tests 'an enrolled task dispatched headless gets its frozen arm, whichever launcher' and 'a task outside the cohort is dispatched as before'."
    check:
      command: "grep -q \"^test('an enrolled task dispatched headless gets its frozen arm, whichever launcher'\" tests/dispatch-headless.test.mjs && grep -q \"^test('a task outside the cohort is dispatched as before'\" tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC4
    covers: docs-updated
    text: "The Cohort and Assignment sections of docs/research/design-map-consultation-ab.md name the cohort as task ids read at headless dispatch, give the registered size as 50 units, and show the `--cohort` commands; docs/DESIGN-MAP.md's study section documents `--cohort`; T-MW0M9CJ9YSMX's title, steps and AC1 name the task cohort in place of a program; changelog.d/en-mw3fcc6x1u3c.md says what the next `orbit update` adds. `RULE` in verdict.mjs is unchanged. Review item: the check pins the flag, the size and the fragment; that the sections and T-MW0M9CJ9YSMX read correctly is reviewed in the pull request."
    check:
      command: "grep -q -- '--cohort' docs/research/design-map-consultation-ab.md && grep -q 'size: 50' docs/research/design-map-consultation-ab.md && grep -q -- '--cohort' docs/DESIGN-MAP.md && grep -q -- '--cohort' backlog/t-mw0m9cj9ysmx.md && test -f changelog.d/en-mw3fcc6x1u3c.md && git diff --quiet origin/main -- docs/research/design-map-consultation-ab/verdict.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/design_map_study.mjs }
    - { kind: path, ref: ops/task_brief.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: chain/run.mjs }
    - { kind: doc, ref: docs/research/design-map-consultation-ab.md }
    - { kind: doc, ref: docs/research/drain-vs-program.md }
  outputs:
    - { kind: interface, ref: "orbit design-map study assign|enrol|teardown --cohort <name>", ac: [AC1] }
    - { kind: path, ref: tests/design-map-study.test.mjs, ac: [AC1] }
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC2] }
    - { kind: path, ref: tests/dispatch-headless.test.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/research/design-map-consultation-ab.md, ac: [AC4] }
  effects:
    writes: [ops/design_map_study.mjs, ops/task_brief.mjs, ops/dispatch_headless.mjs, tests/design-map-study.test.mjs, tests/dispatch-headless.test.mjs, docs/research/design-map-consultation-ab.md, docs/DESIGN-MAP.md, backlog/t-mw0m9cj9ysmx.md, changelog.d/en-mw3fcc6x1u3c.md]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## What is wanted, and why (rewritten 2026-11-27)

The consultation A/B study (docs/research/design-map-consultation-ab.md) has never launched. Its cohort was "the
next program", and programs retired on 2026-11-05. This task first re-pointed it to drains. That no longer fits
either: most unattended work is launched by Morse, which starts each task with `orbit dispatch --headless` and
sets `ORBIT_ADMISSION_BY=morse` (lib/morse/schedule.mjs line 85), never the drain id a drain sets
(`ORBIT_DRAIN_ID`, ops/drain.mjs line 1056). A cohort keyed to a drain would miss every task Morse or the operator
launches.

Operator decision (2026-11-27): The cohort is a list of task ids read at headless dispatch, whichever launcher starts the task (Morse, a drain or the operator). The registered size stays at 50 units. EN-MW3FCC6X1U3C is rewritten that way and becomes a normal agent task; T-MW0M9CJ9YSMX (launching the study) stays the operator's.

So the study follows the task, not the launcher. Done means: an operator can freeze an assignment over a roster
of task ids, enrol it, and from then on every headless dispatch of an enrolled task gets its frozen arm and leaves
an exposure record, with nothing else about dispatch changed.

## Where the code is (checked at eb0f68fe, 2026-11-27)

- ops/design_map_study.mjs keys everything to a program: `assign` and `enrol` take `--program` only (its header,
  lines 6-8); `assignUnits` (255) and `freezeAssignment` (292) build rows from `{plan, unit}`; the switch is
  `<programs>/<id>/study.json` (`enrolmentFile`, 311); `studyUnit` (357) finds a row by program, plan and unit.
- Only program and BATCH launches read the switch: chain/program_brief.mjs (line 27), chain/run.mjs (1150) and
  ops/task_brief.mjs (80-92, "ordinary dispatches are outside the program study").
- A program unit's arm is applied by `launchExposure` (455): the treatment brief (`treatmentBrief`, 227), the arm's
  deny roots (`denyRoots`, 372; `executionArgs`, 431) and the `launch` record in records/exposures.jsonl. The
  dispatch path has no equivalent; AC2 asks for one, reusing those functions.
- No arm has launched, so changing the cohort is not a new study. Do not change `RULE` in verdict.mjs.

## Decisions a worker needs, made here

Agent decision (2026-11-27, yolo): the cohort's switch lives at `<state>/design-map-study/<name>/study.json`, where `<state>` is `$ORBIT_STATE_DIR`, else the main checkout's `.orbit/`. Why: it is where a drain and the dispatch records already keep per-project state, and it is outside the repository. Alternatives: beside the programs folder (rejected: programs are retired); inside the study folder only (rejected: a dispatch must find it from the project, not from a path it does not know).

Agent decision (2026-11-27, yolo): an interactive dispatch of an enrolled task is not managed: it launches as today and appends an `unmanaged` record naming the task. Why: the protocol already keeps a unit whose exposure failed in the cohort, analysed as assigned, and refusing the operator's own dispatch would block ordinary work. Alternatives: refuse the launch (rejected: the operator loses a task to a study); silently ignore it (rejected: the exposure failure would be invisible).

Agent decision (2026-11-27, yolo): routing is not changed and nothing under lib/router/ is written. A routed launch records the harness and model the Router chose in its exposure record. Why: assignment is paired and random, so model choice is not confounded with the arm, and a Router change is a separate, high-consequence piece of work. Alternatives: pin one model for enrolled tasks (rejected: needs a Router change and removes the tasks from normal routing); exclude routed launches (rejected: under automatic routing that is nearly all of them).

The eligible kinds and exclusions in the protocol's Cohort section are unchanged; "program units only" becomes
"headless dispatches only". The roster's size is 50, by the operator's decision above (the protocol's earlier
wording was 60 or the largest even number the roster allows).

## Checks

All three fail today: neither named test exists, and nothing names `--cohort`. AC2 runs
tests/dispatch-headless.test.mjs, which took over 300 s on a loaded machine, hence its 900 s bound. AC4 is a docs
criterion whose substance is a review item. Files this task creates: changelog.d/en-mw3fcc6x1u3c.md. It edits
backlog/t-mw0m9cj9ysmx.md, another task's file, because re-pointing that task's wording is part of this change;
it changes neither its status nor its route.

Shared files with other open tasks, none a prerequisite: ops/dispatch_headless.mjs (BF-MWEN52QGNT8O,
BF-MWUB8O0GFVBJ, T-MW30UA9DTRKH, T-MWY9KF0B9GJ4). Whichever lands later merges `origin/main` first.

## Earlier text, kept for the record

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: this is the drain-cohort follow-up for T-MW0M9CJ9YSMX; retirement removes the next-program cohort, not the study.

T-MW0M9CJ9YSMX's cohort is "the next program", which will not come now that programs retire (docs/research/drain-vs-program.md, Decision). New wording alone does not move it: enrolment is program-scoped, and only the program brief and the chain runner read `<programs>/<id>/study.json`, so a drain's agents would never see it.

Operator decision (2026-11-05): programs retire now, without the matched comparison, waiving the two retirement-bar events that have not happened in a real drain (a member blocked on an out-of-scope dependency, and a fold-in).

No arm has launched, so changing the cohort is not a new study (T-MW0M9CJ9YSMX: "Do not change `RULE` in verdict.mjs or any registered rule after a launch"). A drain at two workers rarely has 50 eligible units; under 50 the run is inconclusive by construction, so settle this before launch. T-MW0M9CJ9YSMX also allowed a cohort in another project's program; that project needs its own `drain.grant`.

Tests that prove it: tests/design-map-study.test.mjs and tests/drain.test.mjs, with dispatch stubbed as the drain tests already do.
