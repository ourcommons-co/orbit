---
id: EN-MXIY5Z0ISHNI
title: "Treat a red scheduled lane as a red base: a project base-health command that holds drain launches and landing"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "With `drain.baseHealth.command` configured, a non-zero exit holds new drain launches with reason `base_red` and the command's last line, and the drain report names it; with no key configured nothing changes."
    check:
      command: "node --test tests/base-health.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/CONFIG.md documents `drain.baseHealth`."
    check:
      command: "grep -q 'baseHealth' docs/CONFIG.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/base-health.mjs, ac: [AC1] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC1] }
    - { kind: path, ref: docs/CONFIG.md, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
    - { kind: path, ref: tests/base-health.test.mjs, ac: [AC1] }
  effects:
    writes: [lib/base-health.mjs, ops/drain.mjs, docs/CONFIG.md, docs/DRAIN.md, tests/base-health.test.mjs]
  capabilities:
    required: []
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Rows 01-n14b (audit the 'flawless' OurCommons drains) and 01-n14a (anomalous drains into regression cases).

**Verified 2026-12-11, with a correction.** OurCommons' scheduled lanes (Mon/Wed/Fri `workflow_dispatch` of CI) failed on
every run on staging since 16 Nov, 25 reports on issue #2153, the last on 9 Dec, and neither `integration` nor
`database-types-staging-drift` is a required check. The drift lane has been red since 2 Dec ("Staging schema differs from
committed local-replay database types"). The integration picture is milder than "84 failed": the 9 Dec run had one
failing assertion (`sm-building-communications` "GET returns empty notices list for a fresh building") and then hit its
42-minute timeout, so it never finished. Drained PRs did pass every gate they were given; what is missing is a way for a
project to say "the base is red, hold".

OurCommons would configure a command that reads the open scheduled-lane issue or the last scheduled run. Minting a task per
newly failing integration file, and recording anomalous runs as fault-suite fixtures, are follow-ons once the hold exists.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
