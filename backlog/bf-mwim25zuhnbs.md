---
id: BF-MWIM25ZUHNBS
title: Find what in tests/run-update-freeze.test.mjs hangs the full macOS run
type: BF
kind: bugfix
status: TODO
owner: operator
stream: needs_operator
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The test in tests/run-update-freeze.test.mjs that hung the full macOS run is found, reproduced (with the timing or load that made it hang), and fixed so that it either passes or fails by name within its own bound, killing every process group it started: it can no longer keep the file running until the 30-minute test-macos-full timeout. The reproduction fails on the code before the fix."
    check:
      command: "node --test tests/run-update-freeze.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, and the next full macOS run finishes inside its 30 minutes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/run-update-freeze.test.mjs }
    - { kind: fixture, ref: tests/helpers/run-update-freeze-fixture.mjs }
  outputs:
    - { kind: path, ref: tests/run-update-freeze.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/run-update-freeze.test.mjs, tests/helpers/run-update-freeze-fixture.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: product, detail: "premise: the hang was found and fixed by T-MWN0DTZNNNI8 (#1503); full macOS runs finish since; close as superseded, or keep the unbounded-wait residual (1 point, overlaps BF-MWX9MNRAR3RJ)" }
---

## Review note (2026-11-27): close candidate, superseded by T-MWN0DTZNNNI8

Routed to the operator by the backlog review (DO-MWXCHUS4B5SB). Its status is unchanged.

The hang this task set out to find was found and fixed by T-MWN0DTZNNNI8 (#1503, merged 2026-11-23). At the commit
that hung, the test 'a worker outliving its group leader' read the freeze records once, before they existed; it
now waits through `groupRecord` (tests/run-update-freeze.test.mjs, about line 80), and the fixture's teardown ends
every child it started. The hung job's clean-up found exactly one orphaned node process, which fits. Every
scheduled full macOS run since #1503 has finished, and this file passes in about 16 s there. The check passes
today (exit 0).

One thing nothing covers, if the operator wants this kept: the file still waits for some children's exit with no
bound of its own, and no test sets a per-test timeout, so a child that never exits would again hang silently until
the job's 30-minute cap. That residual is test-only, about 1 point, and overlaps BF-MWX9MNRAR3RJ's write set (the
same file), so it would fit there. Otherwise this task can be closed as superseded.

Full macOS run 43784361416 (workflow_dispatch on main at 69c1d944, 2026-11-16, job 133028625147) printed its last test
result at 01:24:37, ok 6513, the end of tests/rule-guard.test.mjs, then nothing until test-macos-full's 30-minute
timeout cancelled it at 01:37:50. In the last green full run (43729471315) the next results are this file's ("... update
blocks without freezing pull", "unreadable group probe retains the update freeze"); none of this file's tests reported
in the cancelled run, so the file started and never finished. All of the newer Morse tests had finished before it.

69c1d944 already holds BF-MWHWB8UY03O6's fix (the reused-group test waits for its record's holder and kills its group in
t.after), so this is another wait in the file: every test there starts detached process groups (`f.start`), and any
that is left alive keeps the file from exiting. The file passed 15 of 15 on a loaded macOS laptop; reproduce it under
the runner's conditions (or by delaying lib/run-update-freeze.mjs and chain/run.mjs steps) before changing it.

## How

Find which test waits: run the file with `--test-reporter=spec` and a per-test `timeout`, under delays injected at each
record and release point. Fix the order the test relies on, and give every test that starts a group a `t.after` that
kills it, so a failure names itself instead of hanging.
