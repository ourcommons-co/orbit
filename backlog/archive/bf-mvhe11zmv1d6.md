---
id: BF-MVHE11ZMV1D6
title: The CI evidence collector calls a backlog-content failure fixed by a backlog edit a flaky red by republication
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Against the collector as #523 (BF-MVHEM41UU9V4) left it, where the pull request body's `## CI attempts` cause is the rule and a republication whose body names no cause is `republication (unverified)`: with a recorded fixture holding #494's runs 39520316521 (head 692e7b5, failed on the test \"Orbit's own config adopts its built-in backlog, and Orbit's backlog is well formed\") and 39521036010 (head cecd6c0, passed after editing backlog/archive/bf-mvgl13kiylqa.md) with no stated cause, `node tests/helpers/ci-evidence.mjs` reports 39520316521 as a plain failure (`flaky_red: false`), not `republication (unverified)`, because the next head modified an existing backlog file; #490's 39514873109 (the next head only added backlog/bf-mvhbiaxjul0x.md) with no stated cause stays `republication (unverified)`, and a stated `flaky republication` cause still counts as `republication` whatever the diff. The sharper heuristic (adds-only) narrows the unverified class; it never upgrades an unverified row to a counted flaky red. A test in tests/ci-evidence.test.mjs covers the three cases, red before the fix."
    check:
      command: node --test tests/ci-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-1-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 620, cycle_minutes: 16, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while fixing BF-MVHCTCNLBYCZ (2026-10-21). That task taught the collector to call a red run a flaky red by
republication when its pull request's next ordinary run passed on a head that changes only `backlog/**` or nothing.
The live collector (`node tests/helpers/ci-evidence.mjs --last 10`, 2026-10-21) then reported two flaky reds in the ten
most recent ordinary runs. One is real: #490's 39514873109 failed test-macos on the ops-ui teardown race
BF-MVHBIAXJUL0X, and the next head only added that task's file. The other is not a flake: #494's 39520316521 failed
the backlog lint test on both test-macos and Ubuntu shard 1, because BF-MVGL13KIYLQA's archived file held agent
decisions over several lines; commit cecd6c0 ("one line per agent decision ... as the backlog lint reads them") fixed it
by editing that file. Tests read `backlog/`, so a backlog-only diff can fix a deterministic failure.

So the restated gate's criterion (b), at most one flaky red in ten ordinary runs, now over-counts: it read two on
2026-10-21 where one was a flake. Over-counting keeps the gate strict, so it is safe, but the boundary has to check each
`republication` row by hand until this lands.

**Possible fix shapes** (pick one with evidence): count a republication only when the next head *adds* backlog files
and modifies none (#490 added; #494 modified), with closure marks to the task's own file allowed only if no failing
test reads backlog; or read the failed test names from the run (annotations or the failed log) and refuse
`republication` when a failed test is one that reads `backlog/` (tests/backlog-lint and the Orbit-backlog test in
tests/ops-backlog.test.mjs). The first is cheaper and needs no extra API call; the second is closer to the cause.

## Tests that prove it

- The #494 pair as its own named `R1: ...` case beside the BF-MVHCTCNLBYCZ cases, recorded with its compare response
  as tests/fixtures/ci-evidence/flaky-by-republication.json records #490's.
- A failure mode: a malformed or failed compare (or log) call still stops the collector without partial evidence.

## Note (2026-10-21, program 2026-10-21-2's planning session)

Read before dispatch. BF-MVHEM41UU9V4 (#523) landed after this task was minted and changed the collector under it:
the pull request body's `## CI attempts` section is now the rule (the briefs require it), the collector takes the
stated cause over the backlog-only heuristic, and a republication whose body names no cause is counted apart as
`republication (unverified)` (`flaky_reds_unverified`), never as a flaky red. So the window no longer over-counts
#494 as a flake; it reads it as unverified. AC1 as written asks the heuristic itself to call #494 a plain failure
and #490 `republication` from the diff, which #523 decided the heuristic should not do on its own. Whether a sharper
heuristic (adds-only, or the failed test names) should upgrade an unverified republication, and in which
direction, is the premise to settle first: either narrow this task to that question with a criterion stated
against #523's collector, or close it as superseded. Left out of program 2026-10-21-2 for this reason
(batches/2026-10-21-2/PROGRAM.md, Out of scope).

Agent decision (2026-10-23, yolo, program 2026-10-23-1's planning session): the premise is settled by narrowing, not closing: AC1 is restated against #523's collector, and the sharper heuristic is the adds-only rule, which only narrows the unverified class (a modified backlog file is a plain failure) and never upgrades an unverified republication to a counted flake. Why: the operator put every BF item in the program ("If BF is excluded, find out why. We will remove / unblock exclusion cause", 2026-10-23); #523's stated-cause rule stays the authority, and an adds-only check needs no API call and answers the one case (#494) where the window mislabelled a deterministic failure. Alternatives: close as superseded by #523 (rejected: unverified rows still need the boundary's hand check when a body names no cause, the cost this task was minted for); read the failed test names from the run log (rejected: an extra API call per run for a heuristic the stated cause already outranks).

## Unit 4 investigation (2026-10-23)

Root-cause hypothesis before the fix: `backlogOnly` in tests/helpers/ci-evidence.mjs validates changed paths but ignores each file's `status`, so #494's recorded modification passes the unstated-cause fallback. A regression using runs 39520316521/39521036010 and their compare response will confirm this if it reports `republication (unverified)` instead of `false` before the fix; #490's added-file pair must remain unverified and uncounted.

The recorded #494 CLI regression failed before the fix with actual `republication (unverified)` versus expected `false`, confirming the hypothesis. The adds-only fallback now requires every file to have `status: added` under `backlog/`, with no previous filename. Existing edits, deletions, renames and mixed diffs stay plain failures when unstated; explicit causes remain authoritative. #523 already stopped counting unstated republications as flakes; this is the classification refinement.

Agent decision (2026-10-23, yolo): apply the stated cause before the diff heuristic for every next-successful ordinary publication, while still requiring a valid compare for different heads. Why: AC1 says a stated flaky republication counts whatever the diff; only the unstated fallback is narrowed. Alternatives: apply adds-only before reading the body (rejected: it would suppress an explicitly stated flake on a modified task); keep a backlog-path guard before reading the body (rejected: it would still contradict AC1 for a stated flake with a code diff).
