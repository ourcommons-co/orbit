---
id: EN-MX5EM9PGIUC7
title: "Wave 5 compounding drain: backlog observer/index perf & hygiene, cached-dispatch flake, and Seedling/architecture specs"
type: EN
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - BF-MWG7D566WWFH
  - BF-MWAO0VWN2PXJ
  - BF-MWAOFV7Z8OAT
  - BF-MWG794WH36RM
  - T-MX4EZPZJ22RV
  - RS-MW1GTTRI4WX2
  - RS-MW1GTU568YK7
  - T-MW1RBOD2U316
  - T-MW2WDMVWCOUE
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria: []
---

Consequence-low compounding drain of 9 ready tasks (28 pts) vetted by cross-family Codex Socrates critique (`2026-12-02-wave5-compounding-drain.socrates-codex.md`). Excludes `T-MW1RBO3DWZX6` so `BF-MX3WI4TYVTEF` can run right after `EN-MX4LWR0P734D` without overlapping `docs/OPS-MENU.md`, and excludes `ops/agents.zsh`/`chain/harnesses.mjs`/`lib/operator-help.mjs` tasks until the Router control-plane queue lands.

Tracks:
- Backlog observer/index perf & hygiene (serialized internally on `ops/backlog_observer.mjs`, `lib/backlog-index.mjs`, `tests/backlog-state.test.mjs`): `BF-MWG7D566WWFH`, `BF-MWAO0VWN2PXJ`, `BF-MWAOFV7Z8OAT`, `BF-MWG794WH36RM`.
- Router test reliability: `T-MX4EZPZJ22RV`.
- Seedling & core architecture research specs: `RS-MW1GTTRI4WX2`, `RS-MW1GTU568YK7`, `T-MW1RBOD2U316`, `T-MW2WDMVWCOUE`.

## Members

- [BF-MWG7D566WWFH](bf-mwg7d566wwfh.md)
- [BF-MWAO0VWN2PXJ](bf-mwao0vwn2pxj.md)
- [BF-MWAOFV7Z8OAT](bf-mwaofv7z8oat.md)
- [BF-MWG794WH36RM](bf-mwg794wh36rm.md)
- [T-MX4EZPZJ22RV](t-mx4ezpzj22rv.md)
- [RS-MW1GTTRI4WX2](rs-mw1gttri4wx2.md)
- [RS-MW1GTU568YK7](rs-mw1gtu568yk7.md)
- [T-MW1RBOD2U316](t-mw1rbod2u316.md)
- [T-MW2WDMVWCOUE](t-mw2wdmvwcoue.md)

Closure reconciliation (2026-12-04): `node ops/backlog_cli.mjs delivery-map EN-MX5EM9PGIUC7` confirms 9/9 members DONE with no missing or non-DONE members. Closed under the operator decision recorded in CH-MX8EL6AMYHOE.
