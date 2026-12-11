---
id: RS-MXIY5ZEG4S56
title: "Build a still-load-bearing register of pinned rules, hooks, guards and readiness predicates, reviewed on each model change"
type: RS
status: TODO
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/load-bearing-register.md lists every pinned pack rule, hook, guard rule and readiness predicate with the assumption it encodes, its fire count source and the date last reviewed, and says that `orbit router check-upgrades` reporting a new model or build triggers a review."
    check:
      command: "test -f docs/research/load-bearing-register.md && grep -q 'check-upgrades' docs/research/load-bearing-register.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: docs/research/load-bearing-register.md, ac: [AC1] }
  effects:
    writes: [docs/research/load-bearing-register.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Row 01-n16 ("still load-bearing?" register), and 02-n22's "packs and gates as removal candidates".

**Verified 2026-12-11.** No register exists. The router re-qualifies on a harness build change, but rules, hooks, guards and
predicates are reviewed only by one-off audits (28 Nov removed Jev, Morse, the Memory Inbox and design-map). Fire counts for
guard rules come from the guard-refusal log task.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
