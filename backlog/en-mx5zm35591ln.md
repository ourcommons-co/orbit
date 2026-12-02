---
id: EN-MX5ZM35591LN
title: "Wave 6 compounding drain: Ops DRAIN/FOR YOU calm states, Claude session continuation, typed waits, Seedling entry/landing, and WORKTREES/OSC8 views"
type: EN
status: TODO
owner: agent
stream: implement
points: 2
depends_on:
  - BF-MX5X08Z9PSOO
  - BF-MVRNPP1RHPUT
  - T-MVZTP65OSH7B
  - T-MX5GR3968GDM
  - T-MW1RBO3DWZX6
  - EN-MW1GTTDN5FST
  - EN-MW1GTUIR0VHO
  - T-MVZTP6F5SCN1
  - T-MWM6DSM1GN7T
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria: []
---

Consequence-low compounding drain of 9 ready tasks (44 pts) under `orbit-best-guess-v2`, incorporating the Codex Socrates critique (`2026-12-02-wave6-compounding-drain.socrates-codex.md`: single unified queue with bounded workers rather than split sub-waves, keeping stalled PRs #135/#151/#158 separate for targeted salvage).

Measurable outcomes targeted:
- Eliminate false `FOR YOU` / `NEEDS YOU` red drain alerts for ended drains with leftovers, align failed-lanes preview columns, and suppress config unknown-key stderr inside cached fzf panes (`BF-MX5X08Z9PSOO`).
- Continue dispatched Claude tasks in their existing background session rather than spawning duplicate `claude --bg` sessions (`T-MVZTP65OSH7B`).
- Fix the `_wt_clean --preview` crash in the live-seedling clean-up test (`BF-MVRNPP1RHPUT`) and restore Codex managed-child fallback coverage post-DeepSeek (`T-MX5GR3968GDM`).
- Type non-dependency waits and reduce `REFRESH` to a manual audit (`T-MW1RBO3DWZX6`), unify Seedling intake/landing (`EN-MW1GTTDN5FST`, `EN-MW1GTUIR0VHO`), unify cross-provider `WORKTREES` (`T-MVZTP6F5SCN1`), and add OSC 8 links in `HOME`/`FOR YOU`/`BACKLOG` previews (`T-MWM6DSM1GN7T`).

Note on concurrency: 7 members declare writes to `docs/OPS-MENU.md` and 4 to `ops/agents.zsh`; drain overlap serialization bounds live concurrent overlapping workers to 1-2 while disjoint tasks (`BF-MVRNPP1RHPUT`, `T-MX5GR3968GDM`) pair in parallel.

## Members

- [BF-MX5X08Z9PSOO](bf-mx5x08z9psoo.md)
- [BF-MVRNPP1RHPUT](bf-mvrnpp1rhput.md)
- [T-MVZTP65OSH7B](t-mvztp65osh7b.md)
- [T-MX5GR3968GDM](t-mx5gr3968gdm.md)
- [T-MW1RBO3DWZX6](t-mw1rbo3dwzx6.md)
- [EN-MW1GTTDN5FST](en-mw1gttdn5fst.md)
- [EN-MW1GTUIR0VHO](en-mw1gtuir0vho.md)
- [T-MVZTP6F5SCN1](t-mvztp6f5scn1.md)
- [T-MWM6DSM1GN7T](t-mwm6dsm1gn7t.md)
