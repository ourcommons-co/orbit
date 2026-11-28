---
id: T-MWAJ5WWUXXIW
title: Versions still get tagged when GitHub delays or drops the scheduled full run
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
type: BF
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When main has untagged merges and no full macOS run (schedule or workflow_dispatch) has started within a bounded window past its cron slot, something Orbit already runs (the lander's tick, or a workflow of its own) starts one with workflow_dispatch, at most once per slot, and records why. A run already in progress or green on the tip is never duplicated."
    check:
      command: "node --test tests/orbit-versions.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A full run that fails only on a test the same run's retry or a prior green run shows as flaky is reported as such in the lander or HOME status (which test, which run), so a single flake is visible as the reason no version was tagged instead of silence."
    check:
      command: "node --test tests/orbit-versions.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.807152, session: a273dd7d-4e10-4dad-997a-f28e1cf60e83, usage: { input: 87, cache_creation: 126901, cache_read: 5381482, output: 35765 }, context_pct: 15.7 }
---

On 2026-11-10 nothing merged after 02:32 UTC reached a version tag for 7+ hours. The `test` workflow's 03:17 UTC cron
slot never produced a scheduled run (GitHub delays and drops schedules under load; the previous one started at 23:47
for a 15:17 slot). A workflow_dispatch full run at 05:12 then failed on one teardown flake
(`tests/drain.test.mjs` "every end but a signal starts it", ENOTEMPTY removing a fixture's `.git/objects`, fixed
alongside this mint), and `version.yml` only tags after a green `schedule` or `workflow_dispatch` run, so no version
was cut and `orbit update` had nothing new. Nothing told the operator why.

The tagging rule itself (a full green macOS run on the tip) stays. What is missing is a fallback when the schedule
does not fire, and a visible reason when the one run there was failed.

Tests that prove it: `tests/orbit-versions.test.mjs` (or the nearest existing test of `.github/workflows/version.yml`
and the lander's tick: overdue slot starts one dispatch, in-progress or green tip starts none, a failed run's failing
test is surfaced).

## Audit evidence (2026-11-11)

From the runs of the test workflow, 2026-11-06 12:21 UTC to 2026-11-11 00:42 UTC (dollars estimated from job minutes
at $0.062, not billing figures):

- GitHub started 7 of 9 scheduled full runs, 4 to 8.5 hours after their slot, with gaps of 9 to 16 hours between
  full runs. The slot on 2026-11-10 was one of several.
- Requested full runs already cost more than the schedule: 11 runs and 216 macOS minutes (about $89 a month at that
  pace) against 7 runs and 125 minutes (about $52). 3 of the 11 were red. So AC1's fallback needs its "at most once
  per slot" to hold, and the cause of the late starts is worth more than a second requester: an owned runner
  (CH-MWBIV9V2KUIT, CH-MWBIVADHBFA5) does not change when GitHub fires a schedule, but a dispatch on it costs nothing.
- For AC2: one red full run in the window failed at tests/plan-select.test.mjs:329 and passed on the next run. No
  task covers that flake.
- After CH-MWBIV9JIE0RZ the full run is the only macOS evidence a commit gets, so a dropped slot is then the whole
  delay between a Darwin defect landing and anyone seeing it.
- AC1 allows the lander's tick or a workflow of its own. Five tasks are rewriting ops/land.mjs and ops/land_path.mjs
  in series (T-MWBJ84XK43LQ to T-MWBJ86O7B52P, EN-MWBIJKL3KCMK), and the lander does not always run. A workflow of
  its own avoids both.

## Agent decisions

Agent decision (2026-11-10, yolo): fix the drain teardown flake and mint the schedule fallback, rather than only re-running CI by hand. Why: a manual run was already in progress, and the flake and missing fallback would block the next tag the same way. Alternatives: start another manual full run now (rejected: one was already in progress at 10:04 UTC and concurrency would queue it behind that one); move tagging to every main push's full Ubuntu run (rejected: drops the macOS full-suite guarantee the version rule exists for).

Agent decision (2026-11-12, yolo): a workflow of its own (`.github/workflows/full-run-watch.yml`, hourly and after each finished main push run) requests the full run, and `orbit status` in an Orbit checkout plus the tick's `no version` warning carry AC2's report. Why: the lander does not always run and five tasks are rewriting ops/land.mjs, and HOME starts no reader of its own (docs/OPS-MENU.md). Alternatives: the lander's tick (rejected: not always running, and in flux under five serial tasks); a HOME/SYSTEMS row (rejected: HOME reads only files the menu already keeps, so it would need a new collector reading GitHub).

## Cause

Reproduce: `node --test tests/orbit-versions.test.mjs` with the new tests on the parent commit (59dea765) fails with
`ERR_MODULE_NOT_FOUND ... ops/full_run_watch.mjs`: nothing in Orbit watches the schedule at all.

Hypothesis: `.github/workflows/test.yml:10-12` is the only producer of `schedule` runs and `version.yml`'s `if` (lines
18-22) tags only after one (or a hand-made `workflow_dispatch`), so a slot GitHub drops leaves main untagged until the
next slot fires or an operator dispatches by hand; and a red run's reason lives only in its job log. Confirmed by the
2026-11-10 evidence above: no run for the 03:17 slot, one hand dispatch at 05:12, red on one drain teardown flake,
and no other reader of that log. Refuted would be any workflow or tick in the repository issuing `gh workflow run
test.yml`: `grep -rn "workflow run" .github ops lib` found none.

Fix: `fullRunNeed` (lib/versions.mjs) requests one run when the slot is past its two-hour grace and main's head is
untagged, with none queued, going, green on the head or started since the slot; the watch waits until GitHub lists
the requested run, and the workflow's concurrency queues ticks, so the next tick sees the slot served.
`readHold`/`holdReport` read the failed `test-macos-full` job's TAP log and name each failing test by file and line,
flaky when another full run passed on the same commit or an earlier green one passed it with the file unchanged.
Regression tests: the `R:` cases and the watch-tick cases in tests/orbit-versions.test.mjs.
