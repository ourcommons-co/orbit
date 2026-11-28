---
id: T-MW3W8O4LV17O
title: Stop Ops DRAIN saying needs you after a drain's blocked tasks have landed
type: BF
kind: bugfix
status: WONTFIX
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "An ended drain whose report.json says complete false, 4 landed and 3 blocked, with all three blocked tasks now DONE in the backlog, is judged complete by drainState: 7/7 landed, and drainRow no longer says needs you or 3 blocked. A test named 'drainState: a blocked task that landed after the report ends needs you' proves it, with task files in a fixture backlog."
    check:
      command: "grep -q 'a blocked task that landed after the report ends needs you' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "The same fixture with one of the three still TODO stays needs you, reading 6/7 landed and 1 blocked. A failed or pending task, or a blocked task whose file is missing or unreadable, also keeps needs you: a task counts as landed only on a DONE status actually read. A test named 'drainState: needs you stays until every unlanded task reads DONE' proves it."
    check:
      command: "grep -q 'needs you stays until every unlanded task reads DONE' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

`drainState` (`ops/drain_view.mjs`) takes its verdict and counts from `report.json`, which the loop writes once as it
ends (`ops/drain.mjs`, `main`). A task the report calls blocked because its pull request is still open needs the
operator to merge it, and merging it does not touch the report. So the Ops row keeps saying `needs you` and the
blocked count forever, for work that has already landed.

Seen on the first real drain, T-MW31AHWT1E2Y. It ended with 4 landed and 3 blocked (`open_pull_request`: #1125, #1128
and #1129). All three merged within four hours, and `orbit drain T-MW31AHWT1E2Y --check` reports all seven landed, yet
Ops still shows `needs you · 3 blocked`, 4/7 landed. Enter on a `needs you` drain only opens the report, so Ops offers
no way to clear it. Rerunning the command does clear it: its first tick finds nothing to launch and rewrites the report
as complete. That also moves the report's `ended` to the rerun's time, so it is a workaround and not the fix.

Root cause hypothesis: the view treats the report, a record of how the loop ended, as the current state of its tasks.
Refuted if a drain whose blocked tasks read DONE on disk still shows `needs you` once the view reads those files.

Suggested shape, for the implementer to confirm: keep `report.json` as written, and have the view reread the status of
the report's blocked tasks from the main checkout's backlog folder and its archive. That is a file read, so the row
makes no `gh` call and adds no process to the menu's budget. The row then follows the checkout, and clears once PULL
brings the merges in. `drainState` is pure over a record today, so `readDrain` is the place for the read.

Out of scope: refreshing the row while Ops stays open (the `DRAIN-TRIAL:` question in docs/DRAIN.md), and closing
T-MW31AHWT1E2Y itself. Update the `needs you` line in `drainState`'s comment, and any doc that repeats it, with the fix.

Closed WONTFIX — superseded by BF-MWLPSYELY0DZ.
