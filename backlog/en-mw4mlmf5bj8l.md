---
id: EN-MW4MLMF5BJ8L
title: "Harness target architecture: build every piece behind shadow, audit or an off switch"
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - T-MW4MLK56TW53
  - T-MW4MLK980RH3
  - T-MW4MLKD45W0J
  - T-MW4MLKGTT0HQ
  - T-MW4MLKKS4DL3
  - T-MW4MLKO745CW
  - T-MW4MLKS2QLZX
  - T-MW4MLKVYVZP7
  - T-MW4MLL07Q5K1
  - T-MW4MLL4CUE1K
  - T-MW4MLL84RR5K
  - T-MW4MLLC07S2F
  - T-MW4MLLFP8W73
  - T-MW4MLLJTIXDQ
  - T-MW4MLLNMF9TJ
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: Every member named in depends_on is DONE, or WONTFIX with its reason in its own file. This initiative holds no work of its own; it closes once its drain's report says complete.
    check:
      command: "for f in t-mw4mlk56tw53 t-mw4mlk980rh3 t-mw4mlkd45w0j t-mw4mlkgtt0hq t-mw4mlkks4dl3 t-mw4mlko745cw t-mw4mlks2qlzx t-mw4mlkvyvzp7 t-mw4mll07q5k1 t-mw4mll4cue1k t-mw4mll84rr5k t-mw4mllc07s2f t-mw4mllfp8w73 t-mw4mlljtixdq t-mw4mllnmf9tj; do grep -rqE '^status: (DONE|WONTFIX)$' backlog --include=$f.md || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

The second initiative for [docs/plans/target-architecture.md](../docs/plans/target-architecture.md). Every member lands its piece in a mode that changes no live decision: the lander
in shadow, gates in audit, the planner and selector in shadow, the router in shadow, typed specs optional. The
switch-ons wait for evidence in EN-3. Drain after EN-1: `orbit drain <this id> --workers 2`.

Members, in the order the plan expects them to land: T-MW4MLK56TW53, T-MW4MLK980RH3, T-MW4MLKD45W0J, T-MW4MLKGTT0HQ, T-MW4MLKKS4DL3, T-MW4MLKO745CW, T-MW4MLKS2QLZX, T-MW4MLKVYVZP7, T-MW4MLL07Q5K1, T-MW4MLL4CUE1K, T-MW4MLL84RR5K, T-MW4MLLC07S2F, T-MW4MLLFP8W73, T-MW4MLLJTIXDQ, T-MW4MLLNMF9TJ.
