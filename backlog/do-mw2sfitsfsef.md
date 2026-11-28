---
id: DO-MW2SFITSFSEF
title: "Router delivery plan: point the S1-S9 task links at backlog/archive"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Every backlog link in docs/plans/model-routing.md resolves to a file that exists."
    check: { command: "for l in $(grep -o '[.][.]/[.][.]/backlog/[a-z0-9/-]*[.]md' docs/plans/model-routing.md | sort -u); do test -f docs/plans/$l || exit 1; done", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
---

Eleven links in docs/plans/model-routing.md point at `../../backlog/<id>.md` for tasks that now live in
`backlog/archive/`: the S1, S2, S3, S4, S5, S6, S7, S8 and S9 slice tasks, BF-MVZTJ9DSYON3 and BF-MVZTXGHN877Y. A
reader following a slice to its task gets a missing file. Found on 2026-11-05 while adding slices S10–S17 to the plan.

Point each at `../../backlog/archive/<id>.md`, as the S3b link already is. Check docs/ROUTER.md and the Router design
baseline for the same stale paths and fix any found.

Tests that prove it: the check above walks every backlog link in the plan. No test file is needed for a one-off path
fix; add one only if a docs link test already covers docs/plans/.
