---
id: CH-MX4LOH7OPZGS
title: Close completed Waves 1-2 drain umbrellas after EN-MWEN53FDRT8P lands
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on:
  - EN-MWEN53FDRT8P
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "EN-MX32L31EQGL5 and EN-MX3WQCEDLU5Q are marked DONE (`status: DONE`) under `backlog/` or `backlog/archive/`, with every member in their `depends_on` list DONE or WONTFIX."
    check:
      command: "for id in en-mx32l31eqgl5 en-mx3wqcedlu5q; do grep -rq '^status: DONE$' backlog --include=$id.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, `tests/scan.test.mjs` included; final-head `ci-ok` is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: docs
spec:
  inputs:
    - kind: path
      ref: backlog/en-mwen53fdrt8p.md
    - kind: path
      ref: backlog/en-mx32l31eqgl5.md
    - kind: path
      ref: backlog/en-mx3wqcedlu5q.md
  outputs:
    - kind: path
      ref: backlog/en-mx32l31eqgl5.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mx3wqcedlu5q.md
      ac:
        - AC1
  effects:
    writes:
      - backlog/en-mx32l31eqgl5.md
      - backlog/en-mx3wqcedlu5q.md
    changes: []
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231a3-d2ac-7911-ba63-c8b5a06c596e, usage: { input: 58616, cache_read: 136704, output: 1026 }, context_pct: 10 }
---

Close the two completed drain umbrellas EN-MX32L31EQGL5 (Wave 1, all 26 members DONE/WONTFIX) and EN-MX3WQCEDLU5Q (Wave 2, all 14 real tasks DONE + EN-MWEN53FDRT8P DONE once its prerequisite lands) via `ops/backlog_cli.mjs done`. Leave BF-MX35OZ2AC5XX (`owner: operator`) and Wave 3 (`EN-MX43XDHBXGOB`) untouched for operator reconciliation.
