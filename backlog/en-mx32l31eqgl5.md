---
id: EN-MX32L31EQGL5
title: "Wave 1 compounding drain: worktrees, CI flake killers, Router/provider fixes and backlog stability"
type: EN
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - EN-MWEN50VCZALS
  - EN-MWEN51901J5P
  - EN-MWEN51E12LR1
  - EN-MWEN51J3RT79
  - EN-MWEN51ZEEU2R
  - T-MWEN53A00OFP
  - T-MWBBK6AX3F91
  - BF-MVUSUKMEAZY0
  - BF-MVT5KLOACDTI
  - BF-MWYMIB7AVRUP
  - T-MW3GIKFB57IW
  - BF-MWXLJTB63BL1
  - EN-MWYQJ5VS8AMC
  - T-MWZ0GD8QMW4F
  - BF-MWYRXBX9E8K6
  - BF-MWITONUOGFG9
  - T-MWY27TYFKW29
  - BF-MVUYYW0JIX5K
  - T-MW1RBM0N7OXX
  - BF-MWYVSJEY95ZA
  - BF-MWG7D4XQ1M07
  - BF-MW2VZTLJ070M
  - T-MVZRQ5EPDPF5
  - T-MVULFARGQSIW
  - T-MWX8IWO8PD3F
  - RS-MW1GTSV1HZL1
blocked_reason: null
created: 2026-11-30
origin: { by: operator }
acceptance_criteria: []
---

First wave of a multi-wave 6-worker compounding backlog drain. Targets force-multipliers that make every subsequent wave faster and cleaner: unattended worktree cleanup and live drain reporting (EN-MWEN53FDRT8P core chain), CI and test flake killers on disjoint test files, Router and provider correctness bugs, backlog/observer/refresh fixes, two high-leverage unblocker fixes, and one zero-contention policy research task. Verified pairwise disjoint across all code and test write sets (26 tasks, 81 points, 0 missing spec inputs).

## Members

- [EN-MWEN50VCZALS](en-mwen50vczals.md)
- [EN-MWEN51901J5P](en-mwen51901j5p.md)
- [EN-MWEN51E12LR1](en-mwen51e12lr1.md)
- [EN-MWEN51J3RT79](en-mwen51j3rt79.md)
- [EN-MWEN51ZEEU2R](en-mwen51zeeu2r.md)
- [T-MWEN53A00OFP](t-mwen53a00ofp.md)
- [T-MWBBK6AX3F91](t-mwbbk6ax3f91.md)
- [BF-MVUSUKMEAZY0](bf-mvusukmeazy0.md)
- [BF-MVT5KLOACDTI](bf-mvt5kloacdti.md)
- [BF-MWYMIB7AVRUP](bf-mwymib7avrup.md)
- [T-MW3GIKFB57IW](t-mw3gikfb57iw.md)
- [BF-MWXLJTB63BL1](bf-mwxljtb63bl1.md)
- [EN-MWYQJ5VS8AMC](en-mwyqj5vs8amc.md)
- [T-MWZ0GD8QMW4F](t-mwz0gd8qmw4f.md)
- [BF-MWYRXBX9E8K6](bf-mwyrxbx9e8k6.md)
- [BF-MWITONUOGFG9](bf-mwitonuogfg9.md)
- [T-MWY27TYFKW29](t-mwy27tyfkw29.md)
- [BF-MVUYYW0JIX5K](bf-mvuyyw0jix5k.md)
- [T-MW1RBM0N7OXX](t-mw1rbm0n7oxx.md)
- [BF-MWYVSJEY95ZA](bf-mwyvsjey95za.md)
- [BF-MWG7D4XQ1M07](bf-mwg7d4xq1m07.md)
- [BF-MW2VZTLJ070M](bf-mw2vztlj070m.md)
- [T-MVZRQ5EPDPF5](t-mvzrq5epdpf5.md)
- [T-MVULFARGQSIW](t-mvulfargqsiw.md)
- [T-MWX8IWO8PD3F](t-mwx8iwo8pd3f.md)
- [RS-MW1GTSV1HZL1](rs-mw1gtsv1hzl1.md)
