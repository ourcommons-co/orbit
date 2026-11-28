---
id: BF-MV5A62U4NP7V
title: Reload Ops helper facts when an explicit repository differs from inherited ORBIT_MAIN
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-program-yolo-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With a fully populated ORBIT_* fact group for another adopted repository, ensureProjectEnv(localRepo, env) resolves the explicit local repository's base, backlog, operator, adapter and project identity; a regression fails before the fix and passes after it, and same-repository overrides remain supported.
    check:
      command: node --test tests/review-chain.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 605, cycle_minutes: 25, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Found during BF-MV3K4HKXAPYN's sibling search. `ops/project.mjs` returns early from `ensureProjectEnv(repo, env)` whenever all FACTS keys are defined, without checking whether ORBIT_MAIN and the explicit repo identify the same repository. Even its fallback only fills missing keys. Callers such as the backlog and stranded-task views can consequently use a foreign base, backlog CLI or adapter after moving into another project. The built-in backlog reader is fixed separately; this task covers the shared Ops helper.

Use temporary adopted Git repositories and a temporary HOME to reproduce a fully populated foreign environment through the real helper (and a consuming helper where useful). Cover an external linked worktree of the same repository, and a malformed target config that must report its error instead of accepting foreign facts. Keep explicit unscoped overrides compatible. Follow the bugfix kind template: record the root-cause hypothesis, observe the regression failing before implementation, fix the source and run the whole suite.

Agent decision (2026-10-13, yolo): mint the shared-helper defect separately. Why: it is the same stale-environment assumption in a different entry point, whose contract and callers deserve their own regression and fix. Alternatives: widening unit 1 (rejected: would couple the backlog CLI fix to every Ops helper); dropping it (rejected: would leave the evidence untracked).
Reserved through program mint slot 16.

Root-cause hypothesis (2026-10-23): `ops/project.mjs:26` treats a complete fact group as authoritative without checking its Git identity, and lines 30–37 retain foreign values even when loading the target config. A real-helper regression with two adopted repositories should return the foreign facts before the fix; a malformed target config should also be hidden. Comparing main checkouts before the fast path and replacing the foreign fact group should resolve both, while preserving same-repository and unscoped overrides.

Confirmed before implementation on base `97eb008`: `node --test tests/review-chain.test.mjs` failed three regressions (foreign snapshot returned instead of the local group, malformed target accepted with exit 0, and foreign optional facts retained). Same-repository and unscoped override coverage passed. The fix checks Git identity before the complete-group fast path, loads the target config with errors intact, then clears only the helper's foreign facts before filling the local group. The adapter consumer now loads the local module; linked worktrees use their main checkout's identity and config.

Sibling search: the built-in backlog reader already checks main-checkout identity in `backlogOf`; the shared helper's callers (backlog, stranded-task and unblock views, stranded resume, mint brief and chain watch) gain the fix here. No further instance was confirmed. All 32 affected/config/scan tests and backlog lint passed locally. AC2 remains unset locally: proposed closure is conditional on final-head green `ci-ok`, recorded in the pull request body, and merge; no local full suite was run.
