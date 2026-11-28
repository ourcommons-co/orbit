---
id: T-MWBJ86O7B52P
title: Drain the batch under test on orbit land stop, and make the spending pause say what it read and what it holds
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [T-MWBJ865HC7E2]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit land stop` with a batch under test lets that batch finish: the lander starts no new batch and no direct landing, keeps ticking the one under test until it lands, is evicted from, is held or is rebuilt, then ends; the command's message names the batch and its run. `orbit land stop --now` ends after the current tick as today and says which batch it abandons. `orbit land start` finding a `testing` record from a stopped lander judges its run if the tip can still land and otherwise marks it `rebuild` and deletes its `land/` branch, so no record stays `testing` with nobody ticking it. The test 'stop lets the batch under test finish, and --now abandons it by name' in tests/land-shadow.test.mjs runs the command loop over a fake remote for the drain, for `--now` and for the restart."
    check:
      command: "grep -q 'stop lets the batch under test finish, and --now abandons it by name' tests/land-shadow.test.mjs && node --test tests/land-shadow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A spending pause is legible and visible. Each tick's log entry carries the governor's `net`, `budget` and `pct`, so a later reader can tell a budget change from a fall in spend. While paused the lander still reads the queue: it logs how many pull requests are ready and comments once on each that the pause is holding, with the percentage and what ends the pause, and `orbit land status` prints the same. The rule that raises the batch size to 4 above 80% of the budget is removed, with the size left as configured. The test 'a spending pause logs what it read and tells the pull requests it holds' in tests/land-path.test.mjs covers the log fields, the comments over three ticks, and the size at 85%."
    check:
      command: "grep -q 'a spending pause logs what it read and tells the pull requests it holds' tests/land-path.test.mjs && node --test tests/land-path.test.mjs tests/land-shadow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/LAND.md, 'Actions spending governor', says what the pause stops (new batch runs and direct landings) and what it does not (the pull requests' own checks, which went on spending through the pause of 2026-11-10), what the log records and what a held pull request is told; its account of stopping describes the drain and `--now`. changelog.d/t-mwbj86o7b52p.md says that `orbit land stop` now waits for the batch under test and how to get the old behaviour."
    check:
      command: "grep -q -e '--now' docs/LAND.md && test -f changelog.d/t-mwbj86o7b52p.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/land.mjs, from: T-MWBJ865HC7E2 }
    - { kind: path, ref: ops/land_path.mjs, from: T-MWBJ865HC7E2 }
    - { kind: path, ref: docs/LAND.md }
  outputs:
    - { kind: interface, ref: "orbit land stop", ac: [AC1] }
    - { kind: interface, ref: "ops/land.mjs spendingGovernor", ac: [AC2] }
    - { kind: doc, ref: docs/LAND.md, ac: [AC3] }
  effects:
    writes: [ops/land.mjs, ops/land_path.mjs, tests/land-path.test.mjs, tests/land-shadow.test.mjs, docs/LAND.md, changelog.d/t-mwbj86o7b52p.md]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 9.415139, session: 6ca53174-d166-40c4-b1c2-7dff1297186d, usage: { input: 49, cache_creation: 169144, cache_read: 4028169, output: 40072 }, context_pct: 19.9 }
---

Two ways the lander went quiet on 2026-11-10 without saying what it was doing: a stop that abandoned a batch a few
minutes from its verdict, and a spending pause of nearly ten hours whose log cannot say why it began or ended.

## What happened

- **The stop.** `orbit land stop` writes a STOP file and the loop ends after the current tick (ops/land.mjs:315-319,
  :375, :422). Batch b-635d0c8d5e64 was under test. Its run finished green after the lander had gone; by then two
  of its members had been merged by hand, so it could not land. Its record is still `testing` and its branch
  `land/b-635d0c8d5e64` is still on origin as of 2026-11-11.
- **The pause.** The governor held landing from 12:10:27 to 22:05:49 UTC, 9 hours 55 minutes. It ended when the
  budget rose from $200 to $250, which the log shows only as a drop in `pct`: `spendingGovernor`
  (ops/land.mjs:113-121) returns the percentage and not the two numbers behind it. Spend rose during the pause,
  because pull requests' own checks kept running. The pause returns before the queue is read
  (ops/land_path.mjs:394, then :397), so the lander did not know that pull requests were waiting and told none of
  them. The pull requests it held were then merged by hand, and each code merge ran the full suite on
  `main`: the pause put their runs off and removed none. The eight merged by hand that day took 459 minutes from
  their pin at the median.
- **The size rule.** Above 80% of the budget the governor raises the batch size to 4 (:119). With pull requests
  arriving at 0.8 an hour, no batch reached four all day; every batch but the last waited the full 20 minutes.

## What to build

- **Stop.** STOP means no new work. With a `testing` record the loop continues with a tick that only advances it.
  `--now` writes a second marker the loop reads as today's STOP. T-MWBJ84XK43LQ already cancels a batch whose
  member or base moves, so a drained batch that becomes unlandable ends early by that rule.
- **Restart.** `orbit land start` already removes STOP (ops/land.mjs:336). A `testing` record it finds goes through
  `advance` as usual; the case to cover is a tip that can no longer fast-forward and a run that is long complete.
- **Governor.** Add `net` and `budget` to what `spendingGovernor` returns and to the tick's log entry. Move the
  queue read ahead of the pause check, or read it inside the pause branch, so the paused tick can count and tell.
  Delete the size rule.

Whether the pause should exist at all in its present form (it stops the cheapest spender, a shared run, while each
pull request's own check goes on) is a question for T-MW3D1IG4VN7T, not this task: this one makes the pause say what
it is doing.

## Tests that prove it

- tests/land-shadow.test.mjs runs the command's loop with `ORBIT_LAND_TICK_SECONDS` short and a fake remote, as it
  does for `start` and `status`: STOP during a pending run (the loop goes on, starts nothing new, ends after the
  verdict), `--now` (ends at once and prints the batch), and a restart over an old `testing` record whose base moved.
- tests/land-path.test.mjs: `spendingGovernor` for a known reading, an unknown one and 85% (size unchanged); the tick
  under a pause with three ready pull requests, asserting one comment each across three ticks and the logged fields.
- The failure modes: a STOP written while the lander is idle ends it at once; a comment that fails to post does not
  fail the tick; an unknown reading still neither pauses nor records zero.

## Agent decisions

Agent decision (2026-11-11, yolo): drain on stop by default, with `--now` for the old behaviour. Why: an abandoned batch costs its whole run and leaves a record and a branch behind, and the drain is bounded by one run. Alternatives: keep stopping at once and clean up on the next start (rejected: the run is still wasted and the pull requests wait for a restart); cancel the run on stop (rejected: it throws away a verdict that is minutes off).

Agent decision (2026-11-11, yolo): remove the size-4 rule and keep the pause. Why: the rule made every batch wait the maximum on the one day it applied, and whether to pause at all is a spending decision that belongs with the operator's CI research. Alternatives: remove the pause here (rejected: it is the operator's budget guard, T-MW3D1IG4VN7T decides it); keep the size rule and shorten the wait (rejected: T-MWBJ85R4J7EA removes the wait when idle, which leaves the rule with nothing to do but delay).

Agent decision (2026-11-12, yolo): the restart's rebuild-without-judging applies only on a lander's first tick (`orbit land start`, or a loop's first tick), to a completed run whose base or member has moved and whose tip is not on the base. Why: that is the record "from a stopped lander"; a running lander meets a completed run within one tick, and its red verdict still names a culprit worth evicting. Alternatives: rebuild every completed run whose base moved (rejected: it drops the eviction a live lander can still make, and changes 'a completed run is judged as today'); leave it to the fast-forward path (rejected: a red run is then judged by the oracle on a tip that cannot land, and a green one waits behind a red base with nobody able to land it).

Agent decision (2026-11-12, yolo): a plain `orbit land` that finds STOP with a batch under test advances that batch and starts nothing; after `stop --now` it does nothing, as before. Why: STOP has one meaning for every lander, no new work, and the only way to meet STOP with a batch under test and no STOP_NOW is a lander that died mid-drain. Alternatives: keep a plain `orbit land` inert under any STOP (rejected: two meanings for one file, and the batch stays `testing` with nobody ticking it); let `stop` remove a batch's record itself (rejected: the stop command takes no lease, so it must not write to origin).

Agent decision (2026-11-12, yolo): the spending pause keeps whom it has told in `<state>/land/pause.json`, one comment per pull request per pause, removed by the first tick that is not paused; `orbit land status` reads the same file. Why: a pause has no batch record to carry `told`, and status takes no lease and makes no billing call. Alternatives: find earlier comments by reading each pull request (rejected: one more GitHub read per pull request per tick, from the pool every session shares); tell once per pull request for ever (rejected: a second pause weeks later would hold it in silence).
