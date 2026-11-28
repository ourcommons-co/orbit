---
id: T-MW1AQK47VS1Z
title: Show why the live agent scan failed instead of asking the operator to try again
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With `backlog_state.mjs associations --fresh` exiting 1 and `backlog-state unavailable: request deadline exceeded` on stderr, BACKLOG's refusal carries that error text rather than only 'the live agent scan is unavailable; try again'; the test 'a failed live scan names its cause in the dispatch refusal' in tests/ops-backlog.test.mjs passes."
    check:
      command: "grep -q 'a failed live scan names its cause in the dispatch refusal' tests/ops-backlog.test.mjs && node --test --test-name-pattern 'a failed live scan names its cause' tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-11-04-1-dispatch-path-0-1, unit: 3, model: "claude-opus-5-5[1m]", harness: claude, reason: "operator: approved candidate A on 2026-11-04; models.prefer is claude; Claude 7d window 27% (resets 2026-11-09T18:00:00Z), Codex 7d window 90% (resets 2026-11-08T01:15:53Z)", cycle_minutes: 30, refusals: 0, intake_rejections: 0 }
---

When the live scan fails, `_backlog_live` deletes `live.json` and `_backlog_guard` runs it with `>/dev/null 2>&1`
(ops/backlog.zsh), so `guard()` (ops/backlog_view.mjs) only sees a null `live` and says "the live agent scan is
unavailable; try again". The operator cannot tell a passing failure from a permanent one, and retrying a permanent
one cannot help.

Evidence (2026-11-04): every `associations --fresh` missed its 5 s deadline, deterministically, so dispatch was
refused on every attempt until the client's quadratic reply scan was fixed in `lib/backlog-state.mjs`. The real error
was on stderr, discarded, and finding it meant running the scan's steps by hand.

Keep the refusal itself: dispatch stays refused while the scan cannot run. Only the reason changes. Stale `live.json`
must still not be judged as current.

Tests: the failing-scan fixture next to the R7/R16 cases in tests/ops-backlog.test.mjs, with a stub backlog-state
that exits 1 and writes a known stderr line, asserting that line reaches the refusal. Also a failure with empty
stderr, which keeps today's wording.

Cause (confirmed by the regression test on the code before the fix, which printed the old wording with the stub's
stderr line lost): `_backlog_live_records` sent `associations`' stderr to /dev/null, and `_backlog_live`'s callers
discard the rest, so nothing about a failed scan outlived it. `_backlog_live` now keeps each scan's stderr in
`<cache>/live.error`, replaced by every scan and removed by a good one, and `guard()` names its last line only when
`live` is null. `live.json` is still removed on failure, so stale facts are not judged as current.
