---
id: T-MVKFJWNQJ2H4
title: UNBLOCK dry run retains a foreign ORBIT_WT for an explicit repository
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-bf-ops-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With an explicit adopted local repository and a complete inherited snapshot scoped to another repository, UNBLOCK's dry run plans under the local configured worktree root rather than inherited ORBIT_WT; a real-CLI regression fails before the fix and passes after it. Explicit --root, same-repository linked-worktree overrides and unscoped overrides remain supported, and dry run stays read-only.
    check:
      command: node --test tests/unblock.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 3, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 826, cost_usd: 5.25, cycle_minutes: 43, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Make UNBLOCK's dry-run worktree root follow the explicit repository when an inherited snapshot belongs to another project. `ops/unblock_view.mjs:99` calls `ensureProjectEnv(repo)`, but `ops/unblock_view.mjs:106` still selects `v.root ?? process.env.ORBIT_WT ?? p.worktrees`. ORBIT_WT is outside that helper's enumerated fact group. A dry run can therefore preview a foreign project's worktree directory even after the base, backlog and project identity have been refreshed.

Found in unit 5's read-only review while implementing related BF-MV5A62U4NP7V. Confirmed through the real `ops/unblock_view.mjs --repo <local> --dry-run` on two temporary adopted Git repositories, committed fixture HEADs and an isolated HOME. Local config used `paths.worktrees: ~/local-wt`; inherited ORBIT_MAIN identified the other repository and ORBIT_WT named `~/other-wt`. The command exited 0 and printed `Worktree: <home>/other-wt/chore-refresh-unblock-2026-10-23` instead of the local root. No existing duplicate was found in the backlog/archive or the caller's history. Reserved through program 2026-10-23-1 mint slot 3.

Follow the bugfix kind template. State and test the root-cause hypothesis before implementation. Extend the real dry-run fixture coverage in `tests/unblock.test.mjs`: distinct local/foreign configured roots, complete foreign facts, an external linked worktree of the same repository, explicit --root precedence and unscoped overrides. Reuse its repository/tree snapshots to prove dry run does not fetch, create a worktree or change refs. Cover the occupied-path error in the local root so a foreign root cannot hide it. Fix the source of root selection without expanding this task into all ORBIT_* exports or changing repository selection when --repo is omitted. No task in the current plan requires this follow-up first; depends_on stays empty.

Root-cause hypothesis (2026-10-28): `ops/unblock_view.mjs:113` selects the dry run's root as `v.root ?? process.env.ORBIT_WT ?? p.worktrees`. `ensureProjectEnv` (`ops/project.mjs:27-45`) replaces only ORBIT_MAIN and its FACTS group when ORBIT_MAIN names another Git repository, so a foreign ORBIT_WT survives and wins over the explicit repository's configured `paths.worktrees`, which `loadProject(repo)` already resolves correctly. Confirming evidence: with the same complete foreign snapshot minus ORBIT_WT alone, the dry run plans under the local root; refuting evidence would be a foreign root without ORBIT_WT (then `p.worktrees` itself would be wrong).

Confirmed before implementation on base `8cbc9b7`: the two new real-CLI regressions in `tests/unblock.test.mjs` failed (`Worktree: <home>/other-wt/chore-refresh-unblock-<date>` instead of `<home>/local-wt/...`, and exit 0 with an occupied local day path hidden by the foreign root). A scratch probe on the same fixture printed the local root once ORBIT_WT alone was removed from the foreign snapshot, and the foreign root with it.

Agent decision (2026-10-28, yolo): fix the dry run's root selection in `ops/unblock_view.mjs`, reading ORBIT_WT only when the snapshot is not foreign, through a `foreignSnapshot(repo, env)` predicate extracted from `ensureProjectEnv` so both apply one Git identity rule. Why: it changes only the faulty root choice, keeps `ensureProjectEnv`'s contract for its six other callers, and stays within the task's "source of root selection" scope. Alternatives: clear ORBIT_WT inside `ensureProjectEnv` on a foreign snapshot (rejected: changes what every helper and its children inherit, beyond this task); add ORBIT_WT to FACTS and refill it (rejected: a complete-snapshot fast path would then demand ORBIT_WT and helpers would start exporting it, expanding into ORBIT_* exports the task excludes).

Fix: `ops/unblock_view.mjs` reads the inherited root as `v['dry-run'] && !foreignSnapshot(repo) ? ORBIT_WT : undefined` before `ensureProjectEnv` replaces a foreign ORBIT_MAIN, then selects `--root ?? inherited ?? p.worktrees`; repository selection without `--repo` is unchanged. Both regressions pass after it, with explicit `--root`, the same-repository linked-worktree override and the unscoped override kept, and neither repository's files, branches or worktrees changed and no fetch.

Sibling search: no other `ensureProjectEnv` caller (backlog, stranded-task and unblock queue views, stranded resume, mint brief, chain watch) reads ORBIT_WT or another ORBIT_* export outside the fact group. `ops/open_file.mjs:46` reads ORBIT_WT, but it takes its repository from ORBIT_MAIN itself, so both come from one snapshot. The Ops menu's dry run (`ops/ops_menu.zsh:985`) passes `--repo "$ORBIT_MAIN" --root "$ORBIT_WT"` as one pair. No sibling found.
