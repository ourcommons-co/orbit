---
id: T-MX8K2EA8V11K
title: Treat archived initiatives as closed in the shared drain judge
status: TODO
owner: agent
stream: implement
kind: bugfix
type: BF
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: An ended drain with pending leftovers and an archived TODO initiative is complete in drainState and HOME, while an unarchived open initiative remains ended; a named regression fails before the fix.
    check:
      command: "grep -q 'archived initiative closes ended drain' tests/drain-view.test.mjs && node --test tests/drain-view.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain_view.mjs }
    - { kind: path, ref: tests/drain-view.test.mjs }
  outputs:
    - { kind: path, ref: ops/drain_view.mjs, ac: [AC1] }
    - { kind: path, ref: tests/drain-view.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/drain_view.mjs, tests/drain-view.test.mjs]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
---

Found during BF-MX8JTZ91MSYS sibling search. ops/drain_view.mjs:233 settles an ended initiative only for DONE/WONTFIX, ignoring archived: true on a TODO row. HOME uses this shared judge, so it can retain a false ended warning for an archived initiative. PM now recognizes archived initiatives locally; align the shared judge and preserve genuinely open incomplete warnings. Keep missing-backlog and failed-read behavior conservative.

Reproduce with a drain meta { initiative: EN-X, ended: x }, a report with one pending missing task, and byId containing { id: EN-X, status: TODO, archived: true }. drainState currently returns ended. Add the named regression `archived initiative closes ended drain` beside the closed-initiative cases, confirm failure before editing runtime code, and cover an unarchived control and unavailable backlog. No prior task found for this archived-initiative case; related BF-MX8JTZ91MSYS concerns PM custom backlog ingestion.
