---
id: BF-MVG370I0IZ3D
title: base-verdict's configured-base reader prefers an inherited CHAIN_REPO_ROOT over the repository it is given
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With CHAIN_REPO_ROOT set to another folder (as a BATCH unit's environment sets it), tests/base-verdict.test.mjs `the reader uses the configured integration branch when --base is omitted` passes, because `gather({ main })` with no `base` reads the base from the repository `main` names; a regression test that sets CHAIN_REPO_ROOT inside the test fails before the fix and passes after it.
    check:
      command: env CHAIN_REPO_ROOT=/ node --test --test-name-pattern='configured integration branch' tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: The base-verdict CLI run from a repository with no --base still reads that repository's configured base, and an unreadable config still falls back to main; the whole of tests/base-verdict.test.mjs passes with and without CHAIN_REPO_ROOT set.
    check:
      command: node --test tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-1-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 618, cycle_minutes: 16, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

`configuredBase(main)` in chain/base-verdict.mjs (line 263 at 5e1f4ed) resolves the project as
`loadProject(process.env.CHAIN_REPO_ROOT || topLevel(main) || main, ...)`, so an inherited CHAIN_REPO_ROOT wins over
the repository the caller passed. A BATCH unit's agent inherits CHAIN_REPO_ROOT pointing at the real repository, so
the test `the reader uses the configured integration branch when --base is omitted` (tests/base-verdict.test.mjs:331),
whose scratch repository configures `trunk`, reads `main` instead and fails (`actual: 'main', expected: 'trunk'`).

Reproduced at the program 2026-10-20-1 boundary on 5e1f4ed: `CHAIN_REPO_ROOT=$PWD node --test
--test-name-pattern "configured integration branch when --base is omitted" tests/base-verdict.test.mjs` fails 1/1;
the same command with CHAIN_REPO_ROOT unset passes 1/1.

Follow the bugfix kind template. Root-cause hypothesis to confirm: the env-first order in `configuredBase` is the only
cause; an explicit `main` argument (or the CLI's working directory) should name the repository, with CHAIN_REPO_ROOT
at most a fallback when no `main` is given. Check the CLI entry point and any caller that relies on CHAIN_REPO_ROOT
(the run gate's base check) before changing the order, and list sibling `process.env.CHAIN_REPO_ROOT ||` reads as
found work rather than widening this task.

Found by program 2026-10-20-1, run 2026-10-20-1-fixtures-0-1, unit 1 (PR #453); minted at the boundary through
program mint slot 1. Until it lands, a BATCH unit's local full suite that fails only on this test records it as owned
by this task (standing decision 1 of program 2026-10-20-1).

Agent decision (2026-10-20, yolo): mint as intake, not as a verified blocker. Why: standing decision 1 lets a unit proceed past a local red owned by another open task, and this task is that owner. Alternatives: a `blocks` edge onto a remaining unit (rejected: no remaining planned AC depends on base-verdict); found-held (rejected: a slot was granted and the evidence reproduces).
Agent decision (2026-10-20, yolo): record the origin as the member unit, not the CLI's `by: operator`. Why: the program brief preserves member run/unit origin, and an operator origin would misclass it as an operator mint. Alternatives: exporting CHAIN_RUN_ID/CHAIN_UNIT when minting (rejected: the CLI takes the run's latest unit-start, now unit 2); leaving `by: operator` (rejected: misreports Intake).

Root-cause hypothesis (2026-10-23, unit 2): chain/base-verdict.mjs:263 selects the inherited root before the repository used by all git/CI reads. A conflicting valid config should make the reader report `other-base` instead of `trunk`; preferring the supplied repository should fix both that regression and the CLI's working-directory selection without changing explicit `--base` or the unreadable-config fallback. The CLI defaults `main` to its working directory (line 305); chain/ready.mjs:181 passes both `main` and an explicit `base` to the adapter's base check, and the agent run gate supplies `--base` (chain/briefs/AGENT.md:57).

Confirmed before the fix on 0e43194: `env CHAIN_REPO_ROOT=/ node --test --test-name-pattern='configured integration branch|base-verdict CLI reads' tests/base-verdict.test.mjs` failed both tests with actual `other-base`, expected `trunk`. Each test sets a conflicting valid inherited root itself. The fix puts the supplied repository before the environment fallback in `configuredBase`; the CLI regression also checks an explicit base and malformed/missing local config from a repository subdirectory.

Verification (2026-10-23): AC1's exact check passes; all 74 tests in tests/base-verdict.test.mjs pass with CHAIN_REPO_ROOT set to `/` and with it unset. Affected backlog-lint/operator-docs tests, scan and backlog lint also pass. AC3 stays locally unmarked; proposed closure requires final-head green ci-ok and merge, with CI evidence in the PR body.

Sibling read found: ops/load_state.mjs:20 uses `root = process.env.CHAIN_REPO_ROOT || process.env.ORBIT_MAIN || process.cwd()` only as a default; an explicit root already wins. Listed for follow-up awareness without changing that surface or claiming a reproduced defect; no new task minted.
