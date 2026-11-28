---
id: BF-MWEN526G3FJC
title: "Stop orbit update warning about runs their program already recorded as ended"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A chain run that has a program, whose own log ends with supervisor-start and handover-ready and no stop, and whose program log holds `run-ended` for that run id, is not listed by `updateLiveRuns`; the same run with a program log that is missing or unreadable, or that holds `run-ended` only for another run id, is still listed, and so is a live successor run of that program; a standalone run keeps today's rule. Rows in the fixture table of tests/update-safety.test.mjs prove each: the first is named 'a run its program ended is not live work' and fails on the code before the fix, and the rows that must stay listed pass before it and after it. The table's existing rows pass unchanged. changelog.d/bf-mwen526g3fjc.md has one bullet saying what the next `orbit update` changes."
    check:
      command: "grep -q 'a run its program ended is not live work' tests/update-safety.test.mjs && test -f changelog.d/bf-mwen526g3fjc.md && node --test tests/update-safety.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/update-transaction.mjs }
    - { kind: path, ref: chain/run-state.mjs }
    - { kind: path, ref: chain/program-paths.mjs }
    - { kind: path, ref: tests/update-safety.test.mjs }
  outputs:
    - { kind: interface, ref: "updateLiveRuns: a member run whose program's log holds run-ended for its run id is not live work; every other run is judged as today", ac: [AC1] }
  effects:
    writes: ["lib/update-transaction.mjs", "tests/update-safety.test.mjs", "changelog.d/bf-mwen526g3fjc.md", "backlog/bf-mwen526g3fjc.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20a21-c061-7563-8176-2232c5730b19, usage: { input: 61041, cache_read: 1269888, output: 5919 }, context_pct: 15.6 }
---

`orbit update` prints `warn live-work updating under run <id> (...; live or not yet confirmed ended)` for runs
that ended a month ago. Seen 2026-11-13: seven runs of a program dated 2026-10-08.

Cause, read in the code: `updateLiveRuns` (lib/update-transaction.mjs) skips a run only when
its record says ended, an exit.json exists, or its last supervisor event is a stop and `runIsLive` is false. The
seven runs logged `supervisor-start` and then `handover-ready`, never a stop, so the function never asks
`runIsLive` (chain/run-state.mjs), which already returns false when the program's log holds `run-ended` for the
run. That program's log has `run-ended` for each of the seven (`launch-failed: supervisor gone`) and a
`program-stop`. The two sibling runs that did log a stop are not warned about.

The warning is noise, not a block: every other reader calls `runIsLive` directly, and the update freeze is by
holder pid. But a warning that is always there hides a real one.

## Fix

In the run branch, when the record names a program, read that program's log once (`readRunProgramLog` in
chain/run-state.mjs, with the run's `main` as its root). If it holds `run-ended` for this run id, skip the run, as
`runIsLive` does. Otherwise apply today's rule to it unchanged, and keep today's rule for a standalone run. Keep the rule
that an uncertain record is included: `readRunProgramLog` throws on a missing or corrupt program log, and the existing
catch then lists the run as state unreadable, which satisfies 'still listed'.

Do not skip on `runIsLive` alone for a program run: it answers false when the supervisor's pid is unknown or dead, so a
run whose program log has `run-ended` only for another run id would drop off the list, which the criterion forbids. Keep
lib/update-transaction.mjs's imports to builtins and modules that import only builtins (the emergency rollback loads it
without node_modules). Fixture rows get a program id in run.json and a program log under `.orbit/programs/<id>/`, with no
program.json marker there, so the program itself is not listed beside the run.

The changelog fragment says the next `orbit update` no longer warns about a run whose program recorded that it ended;
there is nothing to opt out of.

Agent decision (2026-11-23, yolo): skip on the program's `run-ended`, not on `runIsLive` being false. Why: the criterion keeps a run listed when the program log names only another run, and `runIsLive` is also false for an unknown pid. Alternatives: ask runIsLive whenever the run has a program, as first written (rejected: contradicts the criterion); skip when the program itself has stopped (rejected: wider than the criterion).

## Edge cases

- A supervisor restarted after `run-ended`: the program decides; follow `runIsLive`.
- A live successor run of the same program must still warn.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Root-cause hypothesis and reproduction

Hypothesis: `lib/update-transaction.mjs:103` consults shared liveness only after a
supervisor stop, so a handed-over member run never consults its program's terminal
record. A matching program `run-ended` must suppress the warning even without a
supervisor stop; another run's terminal record must not suppress it.

Confirmed against unchanged parent runtime `05ad29511ee77871f8101144a5b77b6e51927caa`:
`node --test --test-name-pattern='update live work' tests/update-safety.test.mjs`
failed only `a run its program ended is not live work` (actual advisory, expected
empty list), with 18 other rows passing. If that case had passed, or the other-run
case had disappeared, this hypothesis would have been refuted.

## Resolution

`updateLiveRuns` now reads the named program's log once using the existing
builtin-only reader and the run's main checkout. Only `run-ended` for this run id
suppresses the advisory. The stop-event rule receives those same entries, so it
cannot reread the program log. Missing/corrupt logs remain state-unreadable
advisories; standalone runs retain the existing stop-event rule.

Sibling search: inspected shared liveness callers in `chain/run.mjs`,
`chain/program-model.mjs`, and reconciliation in `chain/program-runtime.mjs`.
No additional defect found: shared liveness already checks the member's terminal
record, and reconciliation already appends missing supervisor-stop records.
The project-map warning about display-only fixes does not require expanding this
read-only advisory into reconciliation; the latter is already implemented.

Design consultation: project-map incident query plus the three routed domain
queries completed successfully. Applied incident-to-regression guidance in the
fixture table and authoritative-reader guidance in the shared program-log read.
No fitting reliability-domain search result. Full record is in the PR body.

Lesson: none; the violated invariant is covered by the regression table.
