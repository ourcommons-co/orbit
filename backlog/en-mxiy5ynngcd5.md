---
id: EN-MXIY5YNNGCD5
title: "Let a run's state record name a failure attribution: context, procedure, interface or none"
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
    text: "lib/state-record.mjs accepts an optional `failure_attribution` of `context`, `procedure`, `interface` or `none` with an optional `cause` of at most 300 characters, refuses any other value, and drain's report-back keeps it."
    check:
      command: "node --test tests/state-record-attribution.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md's state-record section defines the three classes and when a worker sets them."
    check:
      command: "grep -q 'failure_attribution' docs/DRAIN.md"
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
    - { kind: path, ref: lib/state-record.mjs, ac: [AC1] }
    - { kind: path, ref: ops/drain.mjs, ac: [AC1] }
    - { kind: path, ref: tests/state-record-attribution.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
  effects:
    writes: [lib/state-record.mjs, ops/drain.mjs, tests/state-record-attribution.test.mjs, docs/DRAIN.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Rows 02-n17 (failure attribution for Einstein) and 01-n10b (root-cause fixes, not symptom patches).

**Verified 2026-12-11.** `failure_class` (a CI-outcome class) is in 0 of 764 committed task files, and nothing records
whether a failed run had the wrong context (memory, pack or rules loaded), followed a flawed procedure, or broke an
interface with a tool or system. Without that, Einstein cannot route a fix to the right artifact. This adds the field
at the point where every harness already writes a typed, validated record; feeding it to Einstein's lenses and
checking it against a reviewed sample is follow-on work once rows exist.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
