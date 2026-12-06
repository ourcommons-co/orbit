---
id: CH-MXBUUSRQ8USA
title: Wire BF-MXBURT7H6CX5 first in EN-MXAAXV3HW7EV Tandem Swarms and close EN-MXAAA09SGBTJ and T-MVX1DOVHF083
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-06
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "`backlog/en-mxaaxv3hw7ev.md` lists `BF-MXBURT7H6CX5` in `depends_on` and `## Members`, `backlog/t-mw30ualeb0ft.md`, `backlog/t-mxabf4gbqfu8.md`, and `backlog/t-mxaaxvug21lq.md` each depend on `BF-MXBURT7H6CX5`, `EN-MXAAA09SGBTJ` is `DONE`, `T-MVX1DOVHF083` is `WONTFIX`, and `node ops/backlog_cli.mjs lint` passes."
    check:
      command: "grep -q 'BF-MXBURT7H6CX5' backlog/en-mxaaxv3hw7ev.md && grep -q 'BF-MXBURT7H6CX5' backlog/t-mw30ualeb0ft.md && grep -q 'BF-MXBURT7H6CX5' backlog/t-mxabf4gbqfu8.md && grep -q 'BF-MXBURT7H6CX5' backlog/t-mxaaxvug21lq.md && grep -q '^status: DONE' backlog/en-mxaaa09sgbtj.md && grep -q '^status: WONTFIX' backlog/t-mvx1dovhf083.md && node ops/backlog_cli.mjs lint"
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
kind: docs
actuals: { harness: antigravity, session: a89e9706-e9e4-4811-8314-68d59512c385 }
---

Operator decision (2026-12-06): "Yes please create a task to fix the reliability point you raised from 274 and 287 we should add that to tandem swarms, to be done first in the drain" and "the latter [Entire/forge CI cost] isnt needed anymore because we changed orbit-dev out of private".

## Exact Backlog Updates
1. **`backlog/en-mxaaxv3hw7ev.md` (`EN-MXAAXV3HW7EV` Tandem Swarms):**
   - Add `BF-MXBURT7H6CX5` as the first entry in `depends_on` and as the first bullet under `## Members` (`- [BF-MXBURT7H6CX5](bf-mxburt7h6cx5.md): settle pending_ci and support drain pinned-profile Option 3C retries (run first)`).
2. **Gate `EN-MXAAXV3HW7EV`'s three entry tasks on `BF-MXBURT7H6CX5` so `orbit drain EN-MXAAXV3HW7EV` runs and lands `BF-MXBURT7H6CX5` first:**
   - Add `BF-MXBURT7H6CX5` to `depends_on` in `backlog/t-mw30ualeb0ft.md`, `backlog/t-mxabf4gbqfu8.md`, and `backlog/t-mxaaxvug21lq.md`.
3. **Backlog housekeeping confirmed by operator:**
   - Close `EN-MXAAA09SGBTJ` (`node ops/backlog_cli.mjs done EN-MXAAA09SGBTJ` — all 4/4 members `#285, #286, #289, #291` merged).
   - Mark `T-MVX1DOVHF083` (`Investigate Entire as a forge layer beside GitHub for Orbit's CI cost and delay`) `WONTFIX` (`node ops/backlog_cli.mjs wontfix T-MVX1DOVHF083 --reason "Repository moved out of private; GitHub Actions CI cost layer no longer needed"` or equivalent `backlog_cli.mjs` status update).
4. Run `node ops/backlog_cli.mjs lint` and `BACKLOG_INTEGRITY_TESTS` before opening the backlog-only PR.
