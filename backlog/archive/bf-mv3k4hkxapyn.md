---
id: BF-MV3K4HKXAPYN
title: Dispatched Orbit task sessions inherit another project's ORBIT_* environment
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Run inside an Orbit checkout whose .orbit/config.json sets backlog.dir to backlog, with another project's ORBIT_MAIN, ORBIT_PROJECT and ORBIT_BACKLOG_DIR=docs/backlog exported, ops/backlog_cli.mjs lint and show find the checkout's own backlog; the test fails before the fix."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-1, unit: 1, model: gpt-6.1-sol, pr: 228, cycle_minutes: 48, ci_attempts: 1, first_pass: true }
---

A task dispatched from the Ops menu into an orbit-dev worktree (CH-MV3FHH7CKFAA, 2026-10-11) ran with another project's shell facts exported: ORBIT_PROJECT, ORBIT_BACKLOG_DIR=docs/backlog, ORBIT_BACKLOG_CLI, ORBIT_BASE=staging and others. ops/backlog_cli.mjs backlogOf() prefers ORBIT_BACKLOG_DIR over .orbit/config.json, so every backlog_cli.mjs command (ac, route, done, lint) failed with 'no task ... under docs/backlog' until the ORBIT_* variables were unset. Find where the session's environment comes from (the dispatching tab, the Bash tool's shell snapshot, or the shell layer's export) and make a dispatched session see its own repository's facts, or make backlogOf() prefer the checkout's config when the exported facts belong to another project (ORBIT_MAIN not containing the checkout).

Root-cause hypothesis: the shell exports project facts in `ops/agents.zsh` (`_orbit_load`), and task dispatch starts a child agent with the inherited environment. `backlogOf()` reads the exported directory, CLI and operator without checking `ORBIT_MAIN`. Running lint against a malformed local task with another repository's exports should incorrectly succeed on the empty `docs/backlog`; that failure would confirm the hypothesis.

Agent decision (2026-10-13, yolo): validate the exported repository identity at the built-in backlog reader and fall back to the current checkout's config when it differs. Why: this covers every backlog command even when an agent's shell snapshot contains old exports, and preserves valid same-repository overrides. Alternatives: refreshing only the dispatch shell (rejected: would not repair an existing snapshot); always preferring config (rejected: would remove supported environment overrides).
Compare Git main checkouts so worktrees outside the main checkout directory remain valid.

Confirmed evidence: before changing production code, `node --test --test-name-pattern='backlog CLI ignores|backlog CLI preserves|foreign backlog exports' tests/backlog-cli.test.mjs` failed two of three tests. Lint returned `ok: 0 task file(s) under docs/backlog` instead of reporting the local malformed task, and foreign exports hid a missing config. After the change all three pass. The regression exercises lint, show and route in both the main checkout and an external worktree, checks the local CLI/operator, preserves same-repository and unscoped overrides, and checks explicit config failures. `backlogOf()` now discards the entire backlog fact group when Git identities differ, so commands cannot mix local paths with a foreign CLI or operator.

Sibling search: `ops/project.mjs` has a similar shortcut in `ensureProjectEnv()` that accepts a fully populated foreign fact group even for an explicit different repo. Recorded separately as BF-MV5A62U4NP7V; it is outside this unit's fix.

Verification environment: the first full suite reported 23 failures under inherited NO_COLOR=1 and CHAIN_PROVIDER=codex: context fixture tests (2), token color cases (4), Ops menu color rows (4), UI color/style cases (11), and the zsh SIGINT cancellation parent/subtest (2). The context cases and cancellation case passed their focused rerun with ordinary CI defaults. Provider/token isolation already has BF-MV3UXFSPDEY4 and BF-MV4W0O4DCB86; uncovered UI/menu color isolation is BF-MV5ALKJGR946. For this unit, unset NO_COLOR and CHAIN_PROVIDER only in the test child shell; real unit usage and context commands continue to select Codex. No tests or checks were weakened. Review found no critical/important issues; its optional coverage suggestion was applied by giving the worktree a different configured CLI/operator.

Final full verification: all 1,586 tests passed, zero failures/skips, with ordinary CI color/provider defaults and two test files at once. A temporary ignored npm test shell places `--test-concurrency=2` before the full file glob. The ordinary-environment default-concurrency run hit the already tracked MERGE QUEUE watcher row-refresh race (BF-MV4Z6C15JNX9); that exact case passed its focused rerun and the final full suite. Backlog lint, JavaScript syntax checks and whitespace checks pass. No production or installed-copy changes.
