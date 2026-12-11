---
id: EN-MXIY5Y9WRBCO
title: "Record Orbit's installed version on every launch row"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A launch row written by lib/router/launch-log.mjs carries `orbit: { version, sha }` for the Orbit checkout that wrote it (null fields when unknown), so a change in Orbit can be attributed against outcomes."
    check:
      command: "node --test tests/launch-log-orbit-version.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's launch-record section names the `orbit` field."
    check:
      command: "grep -q 'orbit: { version, sha }' docs/ROUTER.md"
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
    - { kind: path, ref: lib/router/launch-log.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/lib/orbit-build.mjs, ac: [AC1] }
    - { kind: path, ref: tests/launch-log-orbit-version.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/ROUTER.md, ac: [AC1] }
  effects:
    writes: [lib/router/launch-log.mjs, plugin/lib/orbit-build.mjs, tests/launch-log-orbit-version.test.mjs, docs/ROUTER.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Row 01-n11 (harness configuration on outcome rows).

**Verified 2026-12-11.** Launch rows already record harness, model, effort, policy version, class, profile, tier and cache
tokens. Orbit's own installed version is not recorded, so a regression introduced by an `orbit update` cannot be told
from one introduced by a model change.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
