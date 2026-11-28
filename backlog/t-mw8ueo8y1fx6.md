---
id: T-MW8UEO8Y1FX6
title: Stop the PULL busy-lock test sleeping through the launch lock's two-minute wait
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-09
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`PULL reports launch.lock after its bounded wait and never steals it` in tests/ops-pull-launch-lock.test.mjs runs in seconds, not minutes. Its fixture's skipWaits returns each launch-lock wait after the first at once, so all 4,800 real attempts still happen and fail, without the sleeps between them. The test keeps its assertions: exit 1, the busy-lock message, the checkout unchanged and the other launcher's lock untouched. Its timeout drops from 240 s to 60 s."
    check: { command: "grep -q 'skipWaits: true' tests/ops-pull-launch-lock.test.mjs && node --test tests/ops-pull-launch-lock.test.mjs", expected_exit: 0, timeout_s: 120 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; the final head's ci-ok run, named in the pull request body, is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 36.699918, session: d55ae3f3-5c2a-40fa-8a84-eacb283fad40, usage: { input: 625, cache_creation: 2151243, cache_read: 79272568, output: 181648 }, context_pct: 45.8 }
---

The full macOS run on main at d224ae85 (run 42566639936, requested 2026-11-09 to cut a version) failed one test.
`PULL reports launch.lock after its bounded wait and never steals it` (tests/ops-pull-launch-lock.test.mjs:109)
timed out after 240000 ms. The test came from T-MW1RBLR9J0B1, and that was the first full macOS run to include it.

Cause: acquireLaunchLock (plugin/lib/launch-lock.mjs:12) waits up to 4,800 tries, 25 ms apart. The test holds the
lock throughout, so it sat through the whole wait: 2 min 37 s locally on an idle Mac, which ran past 240 s on a loaded
CI runner. The other tests in the file release the lock while PULL waits, so they never hit this.

Fix, test-only: the fixture's preload already hooks Atomics.wait to see PULL reach the lock. With `skipWaits`, used
only by this test, every launch-lock wait after the first returns at once. The production wait is unchanged. The file
now runs in 4 s (5 of 5 pass), and the affected tests pass.

Agent decision (2026-11-09, yolo): skip the sleeps in the test instead of making the wait configurable in plugin/lib/launch-lock.mjs. Why: it changes no production code and keeps the real attempt count. Alternatives: an environment knob for the retry count (rejected: adds a production surface for a test); raise the timeout (rejected: the test would still cost minutes and can still miss on a slower runner).
