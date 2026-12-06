---
id: CH-MX9ZG525UCMZ
title: Verify Wave 9 drain completion and close the Wave 9 umbrella
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on:
  - CH-MX9ZG4WZ95JX
  - T-MX9U7FATXA67
  - T-MX93ZOKNTZKK
  - BF-MX4M8CAQI650
  - BF-MX8ED2ZBSU7R
  - T-MX8KUIOXUM5A
  - EN-MW1E5UMS3FSL
  - T-MW1GMTFSD3XN
  - BF-MW3DJISP8OAW
  - BF-MW3FI0Z4GTSO
  - BF-MW3DJJNCI3M5
  - BF-MW3DJJAYOZQ9
  - BF-MWXCEF9Z925D
  - T-MW3FISJT0JGS
  - T-MW3FIT16GT1W
  - BF-MWUB8O0GFVBJ
  - BF-MWYBSBJVBYLC
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Every Wave 9 prerequisite task in depends_on is DONE on main, the Wave 9 EN- umbrella file naming T-MX9U7FATXA67 has status: DONE, and node ops/backlog_cli.mjs lint passes."
    check:
      command: 'for f in t-mx9u7fatxa67 t-mx93zokntzkk bf-mx4m8caqi650 bf-mx8ed2zbsu7r t-mx8kuioxum5a en-mw1e5ums3fsl t-mw1gmtfsd3xn bf-mw3djisp8oaw bf-mw3fi0z4gtso bf-mw3djjnci3m5 bf-mw3djjayozq9 bf-mwxcef9z925d t-mw3fisjt0jgs t-mw3fit16gt1w bf-mwub8o0gfvbj bf-mwybsbjvbylc; do grep -q "^status: DONE$" backlog/$f.md || exit 1; done && en=$(grep -l "T-MX9U7FATXA67" backlog/en-*.md | head -1) && test -n "$en" && grep -q "^status: DONE$" "$en" && node ops/backlog_cli.mjs lint'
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
      ref: backlog/t-mx9u7fatxa67.md
  outputs:
    - kind: interface
      ref: Wave 9 EN umbrella closure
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
actuals: { harness: antigravity, session: 68e53f86-b9bd-46ff-9274-4b10a2a357bc }
---

Final closure chore for Wave 9: verify that every Wave 9 prerequisite task in depends_on is genuinely DONE on main (never manufacture DONE for deferred or incomplete work; route to the operator if any member is not DONE), then mark the Wave 9 EN- umbrella file (the backlog/en-*.md file naming T-MX9U7FATXA67 in depends_on) and this closure chore DONE via node ops/backlog_cli.mjs done <ID> and verify node ops/backlog_cli.mjs lint passes.
