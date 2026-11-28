---
id: EN-MW4MLMBRI25Z
title: "Stop the Actions blowout: land the CI-reduction levers with the release gate on the update path"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - T-MW4MLJD5LE74
  - T-MW4MLJH39HEM
  - T-MW4MLJLORRO9
  - T-MW4MLJPKIKXI
  - T-MW4MLJTS6TRQ
  - BF-MW4MLJXNXMGW
  - T-MW4MLK1JAY23
  - T-MW1HX4QKAQR4
  - T-MW3D1HUOOO2T
  - T-MW1RBMCMXLC3
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own; it closes once its drain's report says complete.
    check:
      command: "for f in t-mw4mljd5le74 t-mw4mljh39hem t-mw4mljlorro9 t-mw4mljpkikxi t-mw4mljts6trq bf-mw4mljxnxmgw t-mw4mlk1jay23 t-mw1hx4qkaqr4 t-mw3d1huooo2t t-mw1rbmcmxlc3; do grep -rqE '^status: (DONE|WONTFIX)$' backlog --include=$f.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The first of the three initiatives that move Orbit to [docs/plans/target-architecture.md](../docs/plans/target-architecture.md). It lands the options report's items 1–5 for T-MW3D1IG4VN7T
(catch-up rule, pull-request pre-screen, macOS placement, exact-SHA reuse with the control jobs folded, the Actions
meter) and the release gate, which the report makes the safety condition for any macOS reduction. Measured baseline
1–6 November: about $51 a day against a share of $5.60; the report puts these items at ~$1,530 → ~$400 a month.
The repository-scoped stop budget is the operator's (no task here).

Drain it first: `orbit drain <this id> --workers 2`. Nothing outside its members is launched. Then drain EN-2.

Members, in the order the plan expects them to land: T-MW4MLJD5LE74, T-MW4MLJH39HEM, T-MW4MLJLORRO9, T-MW4MLJPKIKXI, T-MW4MLJTS6TRQ, BF-MW4MLJXNXMGW, T-MW4MLK1JAY23, T-MW1HX4QKAQR4, T-MW3D1HUOOO2T, T-MW1RBMCMXLC3.
