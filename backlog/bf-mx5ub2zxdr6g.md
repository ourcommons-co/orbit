---
id: BF-MX5UB2ZXDR6G
title: Fix Ops HOME false warnings, LIMITS layout, router daily budget leak, and telemetry 0%
type: BF
status: TODO
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-02
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'Six Ops HOME and system-state regressions fail on the parent commit and pass after the fix: (1) Router paid budget (`lib/router/budget.mjs`, `ops/router-usage.mjs`): prior-day unresolved reservations (`state === "reserved" && day !== today`) stay counted in `reserved_usd` / `remaining_usd` / `total` ceiling exposure, while `today_reserved_usd` scopes `prefer_subscription` and the `router` `day` window strictly to today (`day === today`), and `settlePaid(id, null, ...)` settles `amount === 0` (`provider-free-allowance`) reservations to `spent: 0`; (2) HOME `LIMITS` & `HEADROOM` (`ops/for_you.mjs`): `renderHome` compacts `systems` before `headroom`, `headroomBlock` adds an intermediate `limits` form keeping grouped `LIMITS` bars while compacting `HEADROOM` to 1 line before full `compact`, and compact `HEADROOM`/`LIMITS` align labels in a left column (`padEnd(10)`) rather than right-justifying values with `spread()`; (3) `NEEDS YOU` truncation (`ops/for_you.mjs`): overlong item text clips with `…` before dropping the right-aligned `view` hint; (4) `pm mint` noise (`ops/pm_mint.mjs`, `ops/systems_state.mjs`): `pmMintsStateSummary` excludes `dryRun === true` failures and failures superseded by a newer successful job with the same `slug`, `orbit pm mints --prune` removes `dryRun`/superseded/expired failed receipts and supports `--clear-failed`, and 1-task `--plan` jobs without an initiative default `title` to `tasks[0].title` instead of `batch-1-tasks`; (5) closed-initiative `DRAIN` parity (`ops/drain_view.mjs`, `ops/pm_status.mjs`): `drainState` judges an ended drain `complete` when its `meta.initiative` row in `byId` is `DONE` or `WONTFIX`, and `ops/pm_status.mjs` uses `drainState` with `byId` so `pm status` and `HOME` agree; (6) health telemetry (`ops/health_scorecard.mjs`, `ops/reconcile_actuals.mjs`, `ops/maintain.mjs`): `telemetryMetrics` scopes its 40-close denominator to session/run-backed `DONE` tasks (excluding `WONTFIX` and non-session umbrella closes), `reconcileBacklog` sorts by `created` + `id` matching `telemetryMetrics`, `queryPr` includes `title` in `gh pr list --json` and falls back to local `gitLogLines` merge-PR parsing when `gh` returns null, and `maintain.mjs` recomputes a same-day scorecard if the cached entry had `scanned > 0 && completeness_pct === 0`.'
    check:
      command: node --test tests/router-reservations.test.mjs tests/router-usage.test.mjs tests/ops-home.test.mjs tests/ops-tokens.test.mjs tests/ops-systems-state.test.mjs tests/pm-mint.test.mjs tests/drain-view.test.mjs tests/pm-snapshot.test.mjs tests/health-scorecard.test.mjs tests/reconcile-actuals.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/router/budget.mjs
    - kind: path
      ref: ops/router-usage.mjs
    - kind: path
      ref: ops/for_you.mjs
    - kind: path
      ref: ops/pm_mint.mjs
    - kind: path
      ref: ops/systems_state.mjs
    - kind: path
      ref: ops/drain_view.mjs
    - kind: path
      ref: ops/pm_status.mjs
    - kind: path
      ref: ops/health_scorecard.mjs
    - kind: path
      ref: ops/reconcile_actuals.mjs
    - kind: path
      ref: ops/maintain.mjs
  outputs:
    - kind: path
      ref: lib/router/budget.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/router-usage.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/for_you.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/pm_mint.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/systems_state.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/drain_view.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/pm_status.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/health_scorecard.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/reconcile_actuals.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/maintain.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/budget.mjs
      - ops/router-usage.mjs
      - ops/for_you.mjs
      - ops/pm_mint.mjs
      - ops/systems_state.mjs
      - ops/drain_view.mjs
      - ops/pm_status.mjs
      - ops/health_scorecard.mjs
      - ops/reconcile_actuals.mjs
      - ops/maintain.mjs
      - tests/router-reservations.test.mjs
      - tests/router-usage.test.mjs
      - tests/ops-home.test.mjs
      - tests/ops-systems-state.test.mjs
      - tests/pm-mint.test.mjs
      - tests/drain-view.test.mjs
      - tests/pm-snapshot.test.mjs
      - tests/health-scorecard.test.mjs
      - tests/reconcile-actuals.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Forensic audit of Ops HOME / FOR YOU / TOKENS / SYSTEMS uncovered six concrete code and formatting bugs producing false or misformatted warnings:

1. **Router paid-budget daily leak & zero-dollar free-allowance settlement (`lib/router/budget.mjs:22-30, 62-75`, `ops/router-usage.mjs:23-29`):**
   - `budgetSummary()` sums every `state === "reserved"` row across all dates and adds `s.reserved_usd` into `prefer_subscription` (`today + reserved >= target_usd`), while `routerUsage()` computes `day = s.today_usd + s.reserved_usd`. Unsettled bounds from prior days permanently inflate every subsequent day's `day` window (`120%` of the `$25` daily target), raising a permanent `NEEDS YOU` warning (`router day at 120%, then subscriptions`) and `TOKENS · router 120%`. Add `today_reserved_usd` (`r.state === "reserved" && r.day === day`) for `prefer_subscription` and the `day` window while keeping all unresolved reservations in `reserved_usd`, `remaining_usd`, and the `total` ceiling window.
   - In `settlePaid()`, when `spent == null` and `r.amount === 0` (`bound.kind === "provider-free-allowance"`), settle immediately to `spent: 0` instead of leaving zero-dollar free-allowance runs stuck in `state: "reserved"` (`pending-usage`).

2. **HOME `LIMITS` & `HEADROOM` premature collapse and wide-pane chasm (`ops/for_you.mjs:832-887`):**
   - `renderHome` shrinks `["headroom", "compact"]` before `["systems", "compact"]`, collapsing PR #160's grouped multi-line `LIMITS` bars into one line while leaving `SYSTEMS` fully expanded with static `ok` rows and empty space at the bottom of the pane. Reorder `steps` so `["systems", "compact"]` runs before shrinking `headroom`, and add an intermediate `limits` form on `headroomBlock` (1-line compact `HEADROOM` + full grouped `LIMITS` bars) before falling back to 1-line `compact` `LIMITS`.
   - Fix `headroomBlock().compact` (`ops/for_you.mjs:849`), which used `spread()` to right-justify `loadLine` and `worst` to the far right edge of wide panes (creating a 30-80 column blank gap after `HEADROOM` and `LIMITS`); format compact `HEADROOM` and `LIMITS` left-aligned (`"  " + label.padEnd(10) + " " + value`, matching `SYSTEMS`).

3. **`NEEDS YOU` overlong-line truncation dropping right-aligned action hint (`ops/for_you.mjs:327-330, 480-485`):**
   - `spread(left, right, width)` drops `right` (`orbit pm mints`) whenever `left` + `right` + 2 exceeds `width`, leaving `fitPreviewLine` to clip `left` at the right margin without any view hint. Clip item `text` with `…` inside `needsBlock` so the right-aligned `view` hint stays visible whenever `width` fits the hint.

4. **Stale/dry-run `pm mint` failure alerts, `batch-1-tasks` fallback title, and `--prune` (`ops/pm_mint.mjs:164-184, 461-464, 588-594`, `ops/systems_state.mjs:310-337`):**
   - `pmMintsStateSummary` surfaces `dryRun === true` validation probes and failures already superseded by a newer successful (`landed` / `pr-open` / `merge-queued` / `lander-queued`) mint sharing the same `slug`. Exclude both from `pmMintsStateSummary().failed`.
   - Update `pruneMintReceipts` (`orbit pm mints --prune`) to also prune `dryRun` failures, superseded failures, and failed/crashed receipts past TTL, and add `--clear-failed` to prune all non-running failed/crashed receipts on demand.
   - In `startMintJob`, when `validatedPlan` has no `initiative` and `validatedPlan.tasks.length === 1`, default `effectiveTitle` to `validatedPlan.tasks[0].title` rather than `batch-1-tasks`.

5. **Closed-initiative `DRAIN` false `needs you` & `pm status` mismatch (`ops/drain_view.mjs:223-238`, `ops/pm_status.mjs`):**
   - When an initiative task (`d.meta.initiative`) is itself closed (`DONE` or `WONTFIX`) in `byId`, `drainState` still marks the ended drain `needs you` if `report.json` held an old unmerged `pending` mint entry. Mark ended drains whose `meta.initiative` is `DONE` or `WONTFIX` in `byId` as `complete` (`why: "initiative closed"`), and reconcile ended drains through `drainState(..., { byId })` in `ops/pm_status.mjs` so `orbit pm status` and Ops `HOME` report identical incomplete drain counts.

6. **Health scorecard `telemetry 0% (<95%)` false zero (`ops/health_scorecard.mjs:87-121`, `ops/reconcile_actuals.mjs:92-98, 205-230`, `ops/maintain.mjs:268-295`):**
   - `telemetryMetrics` included `WONTFIX` tasks and administrative/umbrella `DONE` tasks without `actuals.session` or `actuals.run` in its 40-task denominator; restrict the completeness denominator to agent-executed `DONE` tasks (`r.status === "DONE" && (r.actuals?.session || r.actuals?.run)`).
   - `reconcileBacklog` sliced `ledger(b).all.filter(...).slice(-last)` in alphabetical ID order (`T-*` tasks) instead of sorting by `created` + `id` like `telemetryMetrics`, so `maintain --tick` reconciled the wrong 40 tasks.
   - `queryPr` omitted `title` from `gh pr list --json` while matching `p.title`, and had no offline/launchd fallback when `gh` returned null. Add `title` to `--json` and fall back to matching merge commits (`Merge pull request #<N>` mentioning the task ID or branch slug) in `gitLogLines` to populate `pr` and `outcome: "accepted"` (plus `ci_attempts: 1, first_pass: true` only when verifiable, or let `telemetryMetrics` treat git-verified merged PRs or reconciled tasks accurately; ensure offline/launchd reconciliation populates `pr`, `outcome`, and `ci_attempts` when merge commit proves landed on protected `main`, or check `telemetryMetrics` fields accordingly — specifically: on repositories where `main` requires `ci-ok`, a merged PR commit in `gitLogLines` proves `pr`, `outcome: "accepted"`, and `ci_attempts >= 1` fallback `1` when `gh` rollup is unavailable, or check `reconcileTask` tests so existing `reconcile-actuals.test.mjs` contracts stay satisfied).
   - In `maintain.mjs`, do not skip recomputing today's scorecard when the cached same-day scorecard recorded `scanned > 0 && completeness_pct === 0`.
