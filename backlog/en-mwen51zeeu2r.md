---
id: EN-MWEN51ZEEU2R
title: "Keep a drain's report current as attempts settle, and route once-failed and interrupted tasks"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit drain` rewrites report.json and REPORT.md atomically each time an attempt settles, marked `complete: false, live: true` while the loop runs, so a loop killed with SIGKILL leaves a report that names every attempt settled before the kill; the final write clears `live`. tests/drain.test.mjs kills a fixture loop after one attempt settles and reads the report in the test 'a killed drain leaves a current report'."
    check:
      command: "grep -q \"^test('a killed drain leaves a current report'\" tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "With `--land-routes`, the routes pull request also carries a task that ended once without landing and was never continued (state retry: not launched, stopped, capped or interrupted), with a detail saying it failed once and was not continued; and a drain that starts and finds an earlier report of the same initiative with routes that were never published (no routes_pr and no routes_pr_error, or `live: true`) publishes them before its first launch. Before cutting the routes worktree the loop checks the project's backlog CLI accepts `route`; when it does not, the report says `routes_pr_error: the backlog CLI has no route verb` and no worktree is cut. tests/drain-routes.test.mjs covers the three in tests named 'a once-failed task is routed', 'an interrupted drain\\u2019s routes are published by the next start' and 'a backlog CLI without route is reported, not thrown'."
    check:
      command: "grep -q 'a once-failed task is routed' tests/drain-routes.test.mjs && grep -q 'routes are published by the next start' tests/drain-routes.test.mjs && grep -q 'a backlog CLI without route is reported, not thrown' tests/drain-routes.test.mjs && node --test tests/drain-routes.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md's report and retry sections say the report is written as attempts settle and what `live` means, which tasks `--land-routes` now routes, that a later start publishes an interrupted loop's routes, and what happens when the backlog CLI has no `route`; batches/DRAIN-GRANT.md still describes what the routes pull request may do; a changelog fragment names the change. Review item: the check pins three phrases and the fragment; that each section says what the criterion lists is reviewed in the pull request."
    check:
      command: "grep -q 'as each attempt settles' docs/DRAIN.md && grep -q 'failed once and was not continued' docs/DRAIN.md && grep -q 'has no route verb' docs/DRAIN.md && test -f changelog.d/en-mwen51zeeu2r.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/drain_routes.mjs }
    - { kind: doc, ref: batches/DRAIN-GRANT.md }
    - { kind: doc, ref: docs/DRAIN.md }
  outputs:
    - { kind: path, ref: ops/drain.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/drain.test.mjs, ac: [AC1] }
    - { kind: path, ref: ops/drain_routes.mjs, ac: [AC2] }
    - { kind: path, ref: tests/drain-routes.test.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC3] }
  effects:
    writes: [ops/drain.mjs, ops/drain_routes.mjs, tests/drain.test.mjs, tests/drain-routes.test.mjs, docs/DRAIN.md, changelog.d/en-mwen51zeeu2r.md]
    changes: [run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22c87-bb75-7e43-8840-5d440fcb1d9b, usage: { input: 129043, cache_read: 4248576, output: 23633 }, context_pct: 33.1 }
---

A drain writes `report.json` and `REPORT.md` once, as its loop ends (ops/drain.mjs `main`), and with
`--land-routes` publishes routes then (`publishRoutes`, ops/drain_routes.mjs) for tasks that failed twice. So:

- a loop killed outright, or a machine that restarts, leaves no report and no routes until the same command is
  rerun (docs/DRAIN.md);
- a task that failed once and was never continued (the loop stopped, hit a cap, or was interrupted) is reported as
  blocked `not_launched` and gets no route;
- a project whose backlog CLI has no `route` verb makes `publishRoutes` throw after it has cut a worktree, which it
  then removes and reports as `routes_pr_error`.

In an adopting project two lanes failed in a drain and "nothing wrote the failure to the task".

EN-MWEN51OK3GDY and EN-MWEN51TV9MXR make a failure visible at once from local records. This task keeps the drain's own
durable record honest: the report, and the one pull request that writes routes into task files.

## Where the code is (checked at 43cd7f01, 2026-11-27)

The report is written once, near the end of `main` in ops/drain.mjs. A task that ended once and was never continued
is reported `not_launched` at line 850. `publishRoutes` (ops/drain_routes.mjs line 17) returns at once unless
`report.failed` has entries, and cuts its worktree before it runs the CLI's `route`. The test harness can already
kill a drain outright (tests/drain.test.mjs). None of the three test names, and none of the three docs phrases AC3
pins, exists today, so every check fails. Files this task creates: changelog.d/en-mwen51zeeu2r.md.

**Telling whether the backlog CLI accepts `route`.** There is no clean signal today: Orbit's built-in CLI answers a
bare `route` with exit 1 and "class must be one of product, ops, irreversible", and answers an unknown verb with
exit 1 and its usage line. The task chooses the probe and documents it in docs/DRAIN.md. It must write nothing (no
task is routed to find out), hold for Orbit's built-in CLI, and be what the test 'a backlog CLI without route is
reported, not thrown' drives with a fixture CLI that answers `route` as an unknown verb.

**Points.** Three behaviours (a live report, wider routing with catch-up, the probe) with a test each: 5, not 3.

EN-MWEN512Z6MB7 hooks the drain's end, in the same block of `main`, and waits on this task so the two do not
rewrite it at once.

## Rules

- Write the report before the attempt's row moves on, atomically, as the phase stash already does (the pattern at
  ops/drain.mjs's `ctx.phase` and the plan write before `settle`): a loop killed between the two reads the same
  facts again and writes the same report.
- Publishing an earlier loop's routes is idempotent: a task already carrying the same route, or already DONE, is
  skipped.
- Still one pull request per drain, opened and never merged by the loop (batches/DRAIN-GRANT.md).
- The loop's exit code never depends on routes.

## Edge cases

- Two drains of the same initiative overlap: only the one holding the drain's lease publishes.
- The earlier report is unreadable: say so in the new report; publish nothing from it.
- A once-failed task that has since landed by hand: not routed (its status reads DONE).
- T-MW3W8O4LV17O (open) makes the DRAIN row re-read task statuses after the report: complementary; do not fold it
  in.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Agent decision (2026-11-13, yolo): a lane's failure is derived from the run records that already exist and shown on its task at once; the task file still changes only through the drain's batched routes pull request. Why: a derived verdict cannot be lost in a crash, costs no pull request or CI run per failure, and works in an adopting project whose own backlog CLI has no `route` verb (docs/CONFIG.md, the required contract). Alternatives: write a failure field into the task file per failure (rejected: a pull request and a CI run for each failure, and it needs a verb the adopter contract does not require); a new outcome log written at failure time (rejected: one more write that a crash can lose, when the run records already hold the facts).

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

Agent decision (2026-12-01, yolo): probe bare route without a task or class, and reuse the drain’s open routes PR for catch-up and later failures. Why: the built-in CLI validates class before any write, and one branch preserves the one-PR boundary. Alternatives: route a fixture task in the adopter backlog (rejected: the probe would mutate project data); publish a new PR for each resume (rejected: it breaks the one-PR rule).
