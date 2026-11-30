---
id: BF-MWEN52QGNT8O
title: "Let a sandboxed lane write its state record from inside its worktree"
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A headless run whose agent writes `.orbit/final-<run id>.json` inside its worktree, and nothing in the run folder, ends with that file moved into the run folder as final.json before exit.json is written: the launch log's confidence and the drain's report_back read `valid`. A file named for another run, one older than the run's start, a symlink, and an invalid record are each left out and reported as `missing` or `invalid` with the reason; when the run folder already holds a final.json it wins. tests/dispatch-headless.test.mjs and tests/drain-report-back.test.mjs prove it in tests named 'a state record written in the worktree is read' and 'an earlier run\\u2019s state record in a reused worktree is not this run\\u2019s'."
    check:
      command: "grep -q 'a state record written in the worktree is read' tests/dispatch-headless.test.mjs tests/drain-report-back.test.mjs && grep -q 'state record in a reused worktree is not this run' tests/dispatch-headless.test.mjs tests/drain-report-back.test.mjs && node --test tests/dispatch-headless.test.mjs tests/drain-report-back.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: regression-test
    text: "The brief's state-record wording (STATE_RECORD_BRIEF in lib/state-record.mjs) names the in-worktree path as the place to write when the run folder is not writable; and the path is added to the worktree's git exclude so it is never committed (as lib/pack-delivery.mjs does for its files). tests/state-record.test.mjs, which this task creates, pins both in the test 'the state-record brief names the in-worktree path and git ignores it'."
    check:
      command: "grep -q \"^test('the state-record brief names the in-worktree path and git ignores it'\" tests/state-record.test.mjs && node --test tests/state-record.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/state-record.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: lib/pack-delivery.mjs }
  outputs:
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1] }
    - { kind: path, ref: tests/dispatch-headless.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/drain-report-back.test.mjs, ac: [AC1] }
    - { kind: path, ref: lib/state-record.mjs, ac: [AC2] }
    - { kind: path, ref: tests/state-record.test.mjs, ac: [AC2] }
  effects:
    writes: [ops/dispatch_headless.mjs, lib/state-record.mjs, tests/dispatch-headless.test.mjs, tests/drain-report-back.test.mjs, tests/state-record.test.mjs, docs/DRAIN.md, changelog.d/bf-mwen52qgnt8o.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

A headless lane reports back through `final.json` (facts, results, a 0 to 100 confidence): the brief tells the
agent to write it to `$ORBIT_STATE_DIR/dispatch/$ORBIT_DISPATCH_RUN/final.json`, in the main checkout's state
folder. It is read once, when the run ends: by `endLaunch` for the launch log's confidence
(ops/dispatch_headless.mjs) and by the drain's `settle` through `readReportBack` (ops/drain.mjs). A Codex or
Mirror lane under a sandbox that keeps it inside its worktree cannot write there: nothing adds the run folder to
the sandbox's writable roots (the Codex argv in ops/dispatch_headless.mjs, `codexLaunch` in lib/router/launch.mjs,
Mirror's `launchPlan` in lib/mirror-adapter.mjs). docs/DRAIN.md admits this ("the file is reported missing"). So
such a lane has no confidence, no criterion results and no next action recorded, and its plan's status block keeps
an earlier run's record.

Reading again on a later pass would not help: the write never happens.

## Which lanes this is (checked at 43cd7f01, 2026-11-27)

Narrower than "any Codex or Mirror lane". A Codex lane is confined only when its route's sandbox is
`workspace-write`: ops/dispatch_headless.mjs then passes `--sandbox workspace-write` with
`sandbox_workspace_write.writable_roots: []` (lines 126 and 144-146), which the Router gives a small offline task.
An unrouted or full-access Codex lane writes the run folder as before. Mirror is confined only in its isolated
executor (lib/mirror-adapter.mjs). The argv is built in ops/dispatch_headless.mjs, not in lib/router/launch.mjs as
the paragraph above says. `readStateRecord(runDir)` reads only the run folder (lib/state-record.mjs line 54) and
the brief's wording is `STATE_RECORD_BRIEF` (line 32). Drain EN-MWSZHBCBGL0T's record says the missing record was
not seen across its 13 Codex workers, which fits: none of them was a confined lane. The fault is real for every
confined lane and grows as the Router sends more small tasks that way.

Files this task creates: tests/state-record.test.mjs and changelog.d/bf-mwen52qgnt8o.md.

Agent decision (2026-11-27, yolo): `orbit dispatch status` showing each exited run's record as valid, missing or invalid is taken out of AC2. Why: EN-MWEN51TV9MXR already carries that column as its own criterion, and two tasks proving one behaviour would collide on the same code. Alternatives: keep it here and take it out of EN-MWEN51TV9MXR (rejected: that task is ready and may launch at any time, so its file is not edited); keep it in both (rejected: the second to land would find its test already written).

The checks: AC1 greps for both named tests before running the two files, and takes up to 600 s, because
tests/dispatch-headless.test.mjs alone ran past 300 s on a loaded machine. AC2 fails today because
tests/state-record.test.mjs does not exist.

## Fix

Let the lane write inside its worktree, at a path named for the run, and have the monitor move it into the run
folder before `endLaunch` and `exit.json`. The run id in the name and an mtime no older than the run's start stop
a reused worktree's old file being read as this run's (dispatch continues a task's existing worktree).

## Edge cases

- Both files exist: the run folder's wins.
- The worktree is removed before the monitor finishes: reported missing.
- `pack-delivery`'s `latestRecord` reads the run-folder record mid-run: unchanged; it sees the file after the move.
- Adding the run folder to Codex's writable roots is a possible second fix; it does nothing for Mirror, so it is
  not this task.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.


## Outcome (2026-11-30)

WONTFIX by operator decision of 2026-11-30: no occurrence across 13 Codex drain runs. Reopen if a confined Codex lane again ends without a valid final record; do not infer a current defect from the historical single observation.
