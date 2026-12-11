---
id: EN-MXIY5YEFPUF5
title: "Show the prompt-cache hit rate in the drain report and the health scorecard"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "cacheHitRate() computes cache reads over all input tokens from attempt usage; the drain report's tokens line and the health scorecard carry the rate per harness, and the scorecard warns when Claude's rate is below 90%."
    check:
      command: "node --test tests/cache-rate.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's health scorecard section names the cache hit rate and its 90% warning."
    check:
      command: "grep -q 'cache hit rate' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/cache-rate.mjs, ac: [AC1] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC1] }
    - { kind: path, ref: ops/health_scorecard.mjs, ac: [AC1] }
    - { kind: path, ref: tests/cache-rate.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
    - { kind: path, ref: docs/OPS-MENU.md, ac: [AC1] }
  effects:
    writes: [lib/cache-rate.mjs, ops/drain.mjs, ops/health_scorecard.mjs, tests/cache-rate.test.mjs, docs/DRAIN.md, docs/OPS-MENU.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n7 (prompt-cache hit rate).

**Verified 2026-12-11.** Cache tokens are recorded per launch and per task, but no report shows the rate. The triage's
figures from 758 committed task actuals: Claude Opus 5.5 median 98.0%, Codex 94.5% to 95.7% (Codex lower-confidence: close-time
snapshots truncate its tokens). A cached read costs a twentieth of an uncached one, so a fall in the rate is a cost
regression nobody would see today.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
