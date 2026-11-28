---
id: T-MWD9GKITRZ32
title: Read a merged unit's ci from each workflow's newest run, not every run on the head
status: TODO
owner: operator
stream: needs_operator
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-12
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The merged-unit GitHub reading in chain/program-runtime.mjs, given a merged pull request whose `statusCheckRollup` holds a `ci-ok` CheckRun with conclusion FAILURE from an older workflow run and one with conclusion SUCCESS from a newer run on the same head (run ids in `detailsUrl`, later `startedAt`), reads `ci: 'success'`. An older success and a newer failure read `ci: 'unknown'`, as does a failed entry no run can place. Before the fix the first reads `unknown`."
    check: { command: "node --test tests/program-runtime.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: chain/program-runtime.mjs }
    - { kind: path, ref: lib/status.mjs }
  outputs:
    - { kind: path, ref: chain/program-runtime.mjs, ac: [AC1] }
    - { kind: path, ref: tests/program-runtime.test.mjs, ac: [AC1] }
  effects:
    writes: [chain/program-runtime.mjs, tests/program-runtime.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: product, detail: "premise: it fixes a reading only programs use; programs retired 2026-11-05 and CH-MW3VR7PCL575 removes their write verbs; close, or keep for adopters still running programs" }
---

## Review note (2026-11-27): close candidate, superseded by the programs' retirement

Routed to the operator by the backlog review (DO-MWXCHUS4B5SB). Its status is unchanged.

The defect is still in the code: chain/program-runtime.mjs (about lines 200-201) judges every check in the rollup,
not each workflow's newest run. But that reading is reached only from a program's write verbs and its boundary and
settle steps. A standalone BATCH unit reads its CI in the agent brief instead. Programs retired on 2026-11-05, the
newest program record is 2026-11-04-1, and CH-MW3VR7PCL575 removes the write verbs and the modules nothing imports.
A unit's acceptance is recorded once, so past figures would not change either.

The check passes today (it runs the whole existing file, which names no such case). If the operator wants the fix
kept, for example for an adopting project still running programs, the spec block above describes it: three named
cases beside the existing merged-unit test, for a passing re-run, a newer failing run and a failed check no run
can place. Otherwise it can be closed. T-MW2BQAE134OL is a close candidate on the same ground.

Found work from T-MWCY7Q9PU719 (a sibling of its bug, in the other direction). The merged-unit reading in
chain/program-runtime.mjs:200 calls a unit's `ci` `success` only when every entry of the pull request's
`statusCheckRollup` succeeded (or was neutral or skipped). GitHub keeps the check runs of every workflow run on a head,
so a pull request whose first run failed and whose re-run on the same head passed reads `ci: 'unknown'` on its
`unit-accepted` event for good, although the lander, `orbit status`, the CLEAN UP view and the Einstein scan all read
that head green. `firstPass` in chain/program-model.mjs:328 counts only `ci === 'success'`.

Fix direction: judge the rollup over `newestRuns` from lib/status.mjs (each workflow's newest run; entries with neither
run id nor start always count), rather than copying the grouping. This reading takes every check, not only `ci-ok`, and
accepts NEUTRAL and SKIPPED, so `ciState` alone does not replace it. `completeCheck` on line 187 validates the shape of
every entry and stays over the whole rollup.

## Tests that prove it

- The reported input as its own named case next to the merged-unit reading's assertions in
  tests/program-runtime.test.mjs: an older failed `ci-ok` and a newer passing one on the same head read `success`; an
  older passing one and a newer failing one read `unknown`.
- A failure mode: a failed entry with a malformed `detailsUrl` and no `startedAt` still reads `unknown`, so a failure
  never disappears because its run could not be placed.
