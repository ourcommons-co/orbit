---
id: BF-MXBP8PBLXJ0U
title: Fix env-isolation, fixed CODEX_HOME, and brainstorm model assertions to land EN-MXAA9ZJ5MLGW
type: BF
status: DONE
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
    done: true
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
actuals: { harness: antigravity, session: 3f9d57c3-da57-4d23-9627-b35378d4a144 }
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

## Reproduction (before fix)

Cherry-picked `bb8eadd52eedc9579aa39b53dc5af4f7ee1ec4cf` (`EN-MXAA9ZJ5MLGW`) onto `origin/main` (`8689d48`) and reproduced all 3 CI failures from run `47630302456`:

1. `node --test tests/env-isolation.test.mjs` — failed at `tests/env-isolation.test.mjs:134`:
   `actual: [ 'tests/socrates-panel.test.mjs:217: spreads process.env' ]`, `expected: []`.
2. `node --test --test-name-pattern="second opinion: one critique turn|authenticated review: a relocated fixed CODEX_HOME" tests/ops-brainstorm.test.mjs` — failed with exit 1:
   - `tests/ops-brainstorm.test.mjs:936`: `actual: 'claude-fable-5-1[1m]'`, `expected: 'opus'`.
   - `tests/ops-brainstorm.test.mjs:2285`: `actual: <fixture-worker-openai-dir>`, `expected: <fixture-operator-dir>`.

## Root cause and fix (confirmed)

1. **Env-isolation violation (`tests/socrates-panel.test.mjs:217`):** The off-Darwin `panelMain` check snapshotted `const prevEnv = { ...process.env };` and mutated `process.env` in-process, violating R1 (`tests/env-isolation.test.mjs:33`) and allowing parent `ORBIT_*`/`CHAIN_*`/provider vars to leak into `panelMain`. Fixed by running the `platform: 'linux'` `panelMain` invocation in a child `node` process via `spawnExited` with `env: hermeticEnv(fLinux.env)` — zero `process.env` spreads remain and `tests/env-isolation.test.mjs` passes (6/6).
2. **Fixed-mode `CODEX_HOME` overwrite (`ops/socrates.mjs:397` & `ops/socrates.mjs:549`):** `resolveFrontierSeats` computed `workerHome = reviewer === 'codex' && activated ? (activation.homes?.openai ?? null) : null` solely from an on-disk activation record without checking `launchContext(context).mode === 'automatic' && practicalPolicy(config.router?.policy)`, and `cliReviewAttempt` pre-overwrote `launchEnv.CODEX_HOME = seat.workerHome` before `prepareUnattended`. In `router.mode: 'fixed'` (when an activation file also exists on disk), this clobbered the operator's `CODEX_HOME` (`f.operator`) with `activation.homes.openai`. Meanwhile, `cliReviewAttempt` must keep `ownModel: Boolean(profile.model || seat)` so `prepareUnattended` does not replace `FRONTIER_REVIEW_SEATS` (`fable-high`, `astra-62-high`) with `PREFERENCES.consequential` (`opus-high`, `astra-high`) in `automatic` mode. Fixed by gating `seat.workerHome` on `routerContext.mode === 'automatic' && practicalPolicy(routerContext.config?.router?.policy)` using `launchContext(context)` from `lib/router/launch-log.mjs`, preserving `process.env.CODEX_HOME` through `prepareUnattended` in `fixed`/`shadow` modes while routing `CODEX_HOME` to `activation.homes.openai` and retaining frontier seats in `automatic` mode; verified by `tests/ops-brainstorm.test.mjs` and a new regression test in `tests/socrates.test.mjs`.
3. **Stale brainstorm second-opinion model assertion (`tests/ops-brainstorm.test.mjs:936`):** `EN-MXAA9ZJ5MLGW` AC2 upgraded default unprofiled Claude Socrates reviews from `opus` to `FRONTIER_REVIEW_SEATS.claude[0]` (`fable-high` = `claude-fable-5-1[1m]`), leaving line 936 asserting the old `['--model', 'opus']`. Updated line 936 to `['--model', 'claude-fable-5-1[1m]']`.

Siblings checked: `grep` across `ops/`, `lib/socrates*`, and `tests/` found no other `workerHome` pre-overrides on fixed lanes, no other `process.env` spreads under `tests/`, and only `tests/ops-brainstorm.test.mjs:491` asserting `['--model', 'opus']` (which tests interactive `brainstorm`, not `socrates`).

## Agent decisions

- Agent decision (2026-12-06, yolo): Gate `seat.workerHome` in `ops/socrates.mjs` (`resolveFrontierSeats`) on `launchContext(context).mode === 'automatic' && practicalPolicy(routerContext.config?.router?.policy)` while keeping `ownModel: Boolean(profile.model || seat)` in `cliReviewAttempt`, rather than unconditionally dropping `seat.workerHome` or setting `ownModel: Boolean(profile.model)`. Why: Verified in `lib/router/unattended.mjs:33,104` that `prepareUnattended` skips `siteRoute` whenever `ownModel: true` (so dropping `launchEnv` alone would fail `tests/ops-brainstorm.test.mjs:2269` and `tests/socrates.test.mjs:114-141` in `automatic` mode), whereas setting `ownModel: Boolean(profile.model)` lets `route()` pick `PREFERENCES.consequential` (`opus-high` / `astra-high`) and silently override `FRONTIER_REVIEW_SEATS` (`fable-high` / `astra-62-high`) in every `automatic`-mode repo. Alternatives: Remove `launchEnv` while keeping `ownModel: Boolean(profile.model || seat)` (rejected: breaks routed `CODEX_HOME` worker isolation in `automatic` mode); remove `launchEnv` and change `ownModel` to `Boolean(profile.model)` (rejected: `PREFERENCES.consequential` overrides `FRONTIER_REVIEW_SEATS` in `automatic` mode, violating `EN-MXAA9ZJ5MLGW` AC2); modify `lib/router/unattended.mjs` to route `CODEX_HOME` under `ownModel: true` (rejected: outside task `spec.effects.writes`, touches `severity.high` router core, and breaks operator-own-model `CODEX_HOME` preservation).
- Agent decision (2026-12-06, yolo): Run the `platform: 'linux'` `panelMain` check in `tests/socrates-panel.test.mjs` inside a child `node` process via `spawnExited` with `env: hermeticEnv(fLinux.env)` instead of adding `// env-allow:` to an in-process `process.env` snapshot. Why: Satisfies both R1 (`tests/env-isolation.test.mjs`) and AC1 (`tests/socrates-panel.test.mjs` using `hermeticEnv`) while eliminating parent environment leakage (`ORBIT_*`, `ANTHROPIC_API_KEY`, etc.) during the test. Alternatives: Add an `env-allow:` comment on `const prevEnv = { ...process.env }` (rejected: leaves parent env variables leaking into `panelMain` and does not use `hermeticEnv` as AC1 specifies); replace `prevEnv` with `hermeticEnv()` while still mutating `process.env` in-process (rejected: `finally` would strip non-`KEEP` env vars from the parent test runner process).
