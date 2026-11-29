---
id: EN-MX1C5I75LUM9
title: Add BAU health scorecard and daily backlog reconcile to orbit maintain and orbit status
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/health_scorecard.mjs` computes a deterministic, zero-LLM BAU health scorecard from local project state (post-exit telemetry completeness over the last 40 closed tasks, dead-PID freeze and stale-state hygiene counters, 7-day drain human-escalation/tripwire/quarantine counts, and Socrates diff-incorporation ratio), writes `<state>/health/scorecard.json` atomically, appends at most one UTC-daily snapshot to `<state>/health/scorecard-history.jsonl`, and `tests/health-scorecard.test.mjs` proves threshold evaluation and missing/malformed-state tolerance."
    check:
      command: "test -f tests/health-scorecard.test.mjs && node --test tests/health-scorecard.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`ops/maintain.mjs` `tick()` runs at most one daily `reconcileBacklog` + `computeHealthScorecard` pass per opted-in project (throttled by UTC day, isolated from pull outcomes, and skippable via `--no-scorecard`), and `ops/status.mjs` + `lib/status.mjs` (`orbit status` and `orbit status --json`) surface a read-only 1-line `health:` rollup from `<state>/health/scorecard.json` without mutating or initialising state."
    check:
      command: "grep -q 'computeHealthScorecard' ops/maintain.mjs && grep -q 'healthLine' lib/status.mjs && node --test tests/maintain-tick.test.mjs tests/orbit-status.test.mjs tests/health-scorecard.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "`docs/OPS-MENU.md` documents the daily reconcile and BAU health scorecard under `orbit maintain` and the read-only `health:` line under `orbit status`, and `tests/operator-docs.test.mjs` passes."
    check:
      command: "grep -q 'scorecard.json' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/maintain.mjs }
    - { kind: path, ref: ops/reconcile_actuals.mjs }
    - { kind: path, ref: ops/status.mjs }
    - { kind: path, ref: lib/status.mjs }
    - { kind: path, ref: lib/freeze.mjs }
    - { kind: path, ref: lib/socrates-incorporation.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: path, ref: ops/health_scorecard.mjs, ac: [AC1] }
    - { kind: path, ref: tests/health-scorecard.test.mjs, ac: [AC1] }
    - { kind: path, ref: ops/maintain.mjs, ac: [AC2] }
    - { kind: path, ref: ops/status.mjs, ac: [AC2] }
    - { kind: path, ref: lib/status.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: ["ops/health_scorecard.mjs", "ops/maintain.mjs", "ops/status.mjs", "lib/status.mjs", "tests/health-scorecard.test.mjs", "tests/maintain.test.mjs", "tests/status.test.mjs", "docs/OPS-MENU.md"]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: small
---

Orbit now ships deterministic freeze/stale-state hygiene (`ops/maintain.mjs`), post-exit telemetry reconciliation (`ops/reconcile_actuals.mjs`), drain tripwires/quarantine (`lib/tripwires.mjs`), and Socrates diff-incorporation tracking (`lib/socrates-incorporation.mjs`), but nothing rolls those measurements up automatically during normal BAU operations.

Wiring a zero-LLM daily reconcile and health scorecard into `orbit maintain --tick` and surfacing a read-only summary in `orbit status` turns post-remediation checkpoints (Day 15 hygiene, Day 45 telemetry completeness, Day 75 human escalation rate, and Socrates precision) into continuous autonomous observability with zero extra daemon processes or LLM calls.

## What to build

- **`ops/health_scorecard.mjs`** (pure computation + atomic writers):
  - `computeHealthScorecard({ main, env, now, hygiene })` reading local backlog closed actuals (last 40 closed tasks: `%` non-null `usage`/`pr`/`ci_attempts`/`outcome` against `>= 95%` target, plus count of `shared-session` duplicate attributions against `0` target), freeze/stale-state hygiene metrics (`pruned_freezes`, `cleaned_state`, active live freezes), 7-day drain logs under `<state>/drain/` (human escalations against `< 2/week` target, tripwire fires, quarantined tasks), and recent Socrates incorporation records (mean incorporation ratio & hit count).
  - `writeHealthScorecard(stateDir, scorecard)` writing `<state>/health/scorecard.json` atomically (`writeAtomic`) and appending one compact JSONL line to `<state>/health/scorecard-history.jsonl` at most once per UTC day (`YYYY-MM-DD`).
  - `readHealthScorecard(stateDir)` returning the parsed scorecard, `null` when absent, or `{ unavailable }` on malformed JSON (never throwing or writing).
- **`ops/maintain.mjs`**:
  - Inside `tick()`, after the per-project pull loop, run at most once per UTC day per opted-in project (guarded by the existing `scorecard.json` UTC date or a state stamp): call `reconcileBacklog` (non-fatal if `gh` is offline or backlog is absent) and `computeHealthScorecard` + `writeHealthScorecard`.
  - Add `--no-scorecard` flag to `orbit maintain --tick` (default enabled) so tests and manual invocations can opt out cleanly without changing pull behavior.
- **`ops/status.mjs` and `lib/status.mjs`**:
  - Keep `orbit status` strictly read-only (never fetch, reconcile, or write state). Read `<state>/health/scorecard.json` via `readHealthScorecard`, include `health` in `orbit status --json` when present, and render a concise 1-line `health:` summary in `renderStatus()` via `healthLine(h)` (e.g., telemetry completeness %, 7d escalations, quarantines, and scorecard date/staleness).
- **Tests and docs**:
  - `tests/health-scorecard.test.mjs`: hermetic fixture tests (using `hermeticEnv` / `withoutOrbitEnv`, temp HOME/state dirs) covering threshold statuses (`ok` / `warn`), UTC-daily history deduplication, missing/corrupt state files, and offline `reconcileBacklog` tolerance.
  - Extend `tests/maintain.test.mjs` and `tests/status.test.mjs` for daily throttling, `--no-scorecard`, and read-only `health:` rendering.
  - Update `docs/OPS-MENU.md` under `orbit maintain` and `orbit status`.
