---
id: T-MWD09CMCKJMD
title: Fix _yolo_badge printing an empty badge on Ubuntu CI while yolo is on
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-12
kind: bugfix
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The cause of the empty badge on Ubuntu is named in the task body with the log or file:line that shows it, and a test reproducing it fails before the fix and passes after."
    check: { command: "node --test tests/autonomy-flags.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 8.345867, session: 39330040-ea19-497d-8b3c-23ba98aea662, usage: { input: 218, cache_creation: 388419, cache_read: 19188814, output: 69994 }, context_pct: 22.7 }
---

`tests/autonomy-flags.test.mjs:178` ("_yolo_badge says 🔥 YOLO and the ceiling only while yolo is on") fails on
Ubuntu CI: after `f.on()` the badge prints `[]`, expected `[ · 🔥 YOLO · additive]`. It fails on main's own push run
43145060214 (2026-11-12) and on PR #1269's shard 2 (run 43146532639), so it predates both; it passes locally on macOS
(three runs). The ops_menu.zsh `_yolo_badge` reading of yolo state likely differs under the CI shard's environment
(HOME, state dir or zsh version); find which before changing it.

Found by T-MW1G3UHXXI25 while reading its PR's CI; that task did not touch zsh or the yolo badge.

## Cause (fixed by #1270)

PR #1267 (31938098) read the config in `lib/yolo.mjs` with `omitUnknown(config, { root: main })`. Passing the root
also checked that every path the config names exists, so a fixture's missing backlog script made `orbit yolo status`
answer "not allowed", and `_yolo_badge` printed nothing. #1270 (8e573b5e, merged as 0df4f482) passes no root, adds a
regression test for a config naming a missing adapter, and maps `lib/yolo.mjs` to `tests/autonomy-flags.test.mjs`.
Main's push run 43157676131 on 0df4f482 is green. Closed by the operator's instruction in PR #1269: no further change here.
