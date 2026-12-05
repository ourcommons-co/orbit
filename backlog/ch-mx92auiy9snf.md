---
id: CH-MX92AUIY9SNF
title: Verify Wave 8 overnight drain completion and close the Wave 8 umbrella
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on:
  - BF-MX92AU0LNC8I
  - CH-MX92AU61XXOI
  - T-MX8FD4XGYYB6
  - T-MX8FHNVODRN8
  - T-MX8DNU86CVZR
  - T-MX86M83MBNRA
  - T-MX8K2EA8V11K
  - T-MX8K1KTF4JZD
  - BF-MWYVSJLQ6701
  - T-MW1RBNUL8OPV
blocked_reason: null
created: 2026-12-04
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every Wave 8 member task in depends_on is DONE on main, the Wave 8 EN- umbrella file naming T-MX8FHNVODRN8 is marked status: DONE, and node ops/backlog_cli.mjs lint passes."
    check:
      command: 'agy_id=$(grep -l "requalify agy 1\.5\.24" backlog/bf-*.md | head -1 | xargs awk "/^id:/{print \$2; exit}" | tr "A-Z" "a-z") && test -n "$agy_id" && for f in $agy_id t-mx8fd4xgyyb6 t-mx8fhnvodrn8 t-mx8dnu86cvzr t-mx86m83mbnra t-mx8k2ea8v11k t-mx8k1ktf4jzd bf-mwyvsjlq6701 t-mw1rbnul8opv; do grep -q "^status: DONE$" backlog/$f.md || exit 1; done && en=$(grep -l "T-MX8FHNVODRN8" backlog/en-*.md | head -1) && test -n "$en" && grep -q "^status: DONE$" "$en" && node ops/backlog_cli.mjs lint'
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
kind: docs
spec:
  inputs:
    - kind: path
      ref: ops/backlog_cli.mjs
    - kind: path
      ref: backlog/t-mx8fhnvodrn8.md
  outputs:
    - kind: interface
      ref: Wave 8 EN umbrella closure
      ac:
        - AC1
  effects:
    writes:
      - backlog/en-*.md
  capabilities:
    required: []
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2443f-0100-7803-8df9-04d5c68a9e26, usage: { input: 21332, cache_read: 87168, output: 582 }, context_pct: 6.8 }
---

Final closure chore for Wave 8: verify via node ops/backlog_cli.mjs delivery-map <EN-ID> that every Wave 8 member task in depends_on is genuinely DONE on main (never manufacture DONE for deferred or unfinished work; route to the operator if any member is not DONE), then mark the Wave 8 EN- umbrella file (the backlog/en-*.md file naming T-MX8FHNVODRN8 in depends_on) as DONE via node ops/backlog_cli.mjs done <EN-ID> and verify node ops/backlog_cli.mjs lint passes.

## Verification

Verified all ten prerequisite tasks are DONE on origin/main at 1f33e70116c675e7c42b67df893260b4b498a7ee using the delivery map and git show of each member file. The umbrella also includes this closure chore, which closes in the same pull request conditional on CI.

Agent decision (2026-12-05, yolo): Close the umbrella and this closure chore together after verifying all ten prerequisites on main. Why: the umbrella includes its own final closure chore and both closures belong in one pull request. Alternatives: require this chore to be DONE on main first (rejected: creates a circular closure requirement); remove this chore from the umbrella (rejected: changes membership unnecessarily).
