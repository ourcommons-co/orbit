---
id: BF-MXBP8PBLXJ0U
title: Fix env-isolation, fixed CODEX_HOME, and brainstorm model assertions to land EN-MXAA9ZJ5MLGW
type: BF
status: TODO
owner: agent
stream: implement
points: 2
depends_on:
  - BF-MXAA9YWXINZK
blocked_reason: null
created: 2026-12-06
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`EN-MXAA9ZJ5MLGW` (`FRONTIER_REVIEW_SEATS`, parallel `orbit socrates panel`, runtime quota fallback, and per-heading rewrite digest check) is applied with `tests/socrates-panel.test.mjs` using `hermeticEnv`, `ops/socrates.mjs` preserving fixed-lane `CODEX_HOME` via `prepareUnattended`, and `tests/ops-brainstorm.test.mjs` updated for `claude-fable-5-1[1m]`; `tests/env-isolation.test.mjs`, `tests/ops-brainstorm.test.mjs`, `tests/socrates.test.mjs`, `tests/socrates-panel.test.mjs`, `tests/socrates-incorporation.test.mjs`, `tests/router-practical.test.mjs`, `tests/pm-guard.test.mjs`, and `tests/pm-health.test.mjs` all pass, and `backlog/en-mxaa9zj5mlgw.md` has `status: DONE`."
    check:
      command: "grep -q 'FRONTIER_REVIEW_SEATS' lib/router/profiles.mjs && grep -q '^status: DONE' backlog/en-mxaa9zj5mlgw.md && node --test tests/env-isolation.test.mjs tests/ops-brainstorm.test.mjs tests/socrates.test.mjs tests/socrates-panel.test.mjs tests/socrates-incorporation.test.mjs tests/router-practical.test.mjs tests/pm-guard.test.mjs tests/pm-health.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/socrates.mjs
    - kind: path
      ref: ops/socrates_panel.mjs
    - kind: path
      ref: tests/ops-brainstorm.test.mjs
    - kind: path
      ref: tests/env-isolation.test.mjs
  outputs:
    - kind: path
      ref: ops/socrates.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/socrates_panel.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/socrates-panel.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/ops-brainstorm.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - backlog/en-mxaa9zj5mlgw.md
      - bin/orbit
      - changelog.d/socrates-panel-frontier-seats.md
      - docs/SOCRATES.md
      - lib/operator-help.mjs
      - lib/pm-health.mjs
      - lib/router/profiles.mjs
      - lib/socrates-incorporation.mjs
      - ops/socrates.mjs
      - ops/socrates_panel.mjs
      - plugin/lib/pm-guard.mjs
      - tests/fixtures/router-activation-record-04ca2f4f.json
      - tests/ops-brainstorm.test.mjs
      - tests/pm-guard.test.mjs
      - tests/pm-health.test.mjs
      - tests/router-practical.test.mjs
      - tests/socrates-incorporation.test.mjs
      - tests/socrates-panel.test.mjs
      - tests/socrates.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
---

Remediate the 3 CI failures on PR #287 (`feat/en-mxaa9zj5mlgw-add-frontier-review-seats-with-live-quot`, commit `bb8eadd52eedc9579aa39b53dc5af4f7ee1ec4cf`, GitHub Actions run `47630302456`) and land `EN-MXAA9ZJ5MLGW` cleanly.

## Exact Steps
1. Fetch `origin feat/en-mxaa9zj5mlgw-add-frontier-review-seats-with-live-quot` (`bb8eadd52eedc9579aa39b53dc5af4f7ee1ec4cf`) and cherry-pick its commit(s) onto this task branch (rebasing cleanly onto current `origin/main`, which now includes PR #286 `EN-MXAA9Z5OQAJ3`).
2. Fix all 3 failing assertions from CI run `47630302456`:
   - **`tests/env-isolation.test.mjs:134` (`R1: every source under tests/ builds a child's environment through hermeticEnv, never by inheriting process.env`):** `tests/socrates-panel.test.mjs:217` spread `process.env` (`{ ...process.env, ... }`). Replace with `hermeticEnv({ ... })` and run `node --test tests/env-isolation.test.mjs` to confirm zero `process.env` spreads remain.
   - **`tests/ops-brainstorm.test.mjs:2281` (`authenticated review: a relocated fixed CODEX_HOME retains the default login denial`):** In `ops/socrates.mjs` (`cliReviewAttempt`), `const launchEnv = seat?.workerHome ? { ...process.env, CODEX_HOME: seat.workerHome } : process.env` pre-overwrote `CODEX_HOME` with `seat.workerHome` BEFORE `prepareUnattended` ran — clobbering `process.env.CODEX_HOME` (`f.operator`) even when `router.mode` is fixed (`routed: false`)! Remove that pre-override and pass `env: process.env` into `prepareUnattended`, letting `prepareUnattended` route `routed.env.CODEX_HOME` to the activated OpenAI worker home when `routed: true` and preserve `process.env.CODEX_HOME` when `routed: false`.
   - **`tests/ops-brainstorm.test.mjs:897` (`second opinion: one critique turn from the other model, written beside the note and nowhere else`, line 936):** Update `['--model', 'opus']` on line 936 to `['--model', 'claude-fable-5-1[1m]']`, matching `EN-MXAA9ZJ5MLGW` AC2 (`ops/socrates.mjs` resolves Claude's primary frontier seat `FRONTIER_REVIEW_SEATS.claude[0]` = `fable-high` = `claude-fable-5-1[1m]` when no profile model overrides it).
3. Run `node --test tests/env-isolation.test.mjs tests/ops-brainstorm.test.mjs tests/socrates.test.mjs tests/socrates-panel.test.mjs tests/socrates-incorporation.test.mjs tests/router-practical.test.mjs tests/pm-guard.test.mjs tests/pm-health.test.mjs` locally and confirm all pass.
4. Mark BOTH `EN-MXAA9ZJ5MLGW` (`node ops/backlog_cli.mjs done EN-MXAA9ZJ5MLGW`) AND this remediation task `DONE`, push, open the PR, close superseded PR #287 (`gh pr close 287 --comment "Superseded by #<new>"`), and queue auto-merge (`gh pr merge <new> --auto --merge --delete-branch`).
