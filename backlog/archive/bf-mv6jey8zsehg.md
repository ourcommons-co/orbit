---
id: BF-MV6JEY8ZSEHG
title: Stop the backlog map render speed test failing CI on a shared runner
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-2-0-5, unit: 6 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "tests/backlog-map-render.test.mjs's speed test (`rendering a 200-task generated backlog ... takes under 20 ms`) still catches a real slowdown, an order of magnitude or a quadratic blow-up, but no longer fails on runner noise: the bound is relative to a calibration measured in the same process (for example a fixed amount of plain work timed alongside the render), or the absolute bound is widened with its reason in a comment. It does not pass trivially, and a test or comment records the measured margin. A slowed-render fixture (for example 200 extra rows with quadratic edges, or an injected delay) shows the check still fails a real regression."
    check:
      command: "for i in 1 2 3 4 5; do node --test tests/backlog-map-render.test.mjs >/dev/null || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-11-3's boundary after run 2026-10-11-3-socrates-einstein-2-0-5 ended; minted under mint slot 24.

main's push CI on aeedc8b (#261, which changed only a task file and the cursor) failed `test (ubuntu-latest)` (Actions run
38381948028): tests/backlog-map-render.test.mjs:352 reported the best of ten renders at 22.0 ms against its 20 ms budget.
The next unit's green-base gate read that failure and ended the run as `base-red`, spending the lane's one retry. A
wall-clock bound that a shared CI runner can exceed by 10% ends runs for a reason no change caused.

Closed by the coordinating session (2026-10-14): landed in PR #299 (merge 5a434d5), a Codex unit dispatched by the operator with the instruction to leave backlog files untouched; its body reports 1,800 of 1,800 locally and five consecutive runs of the map timing file.
