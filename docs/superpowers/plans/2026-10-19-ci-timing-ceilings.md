# CI timing ceilings implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline, with a final independent review.

**Goal:** Govern committed timing refreshes with recorded ceilings and report between-refresh growth without gating live timings.

**Architecture:** A pure validator checks the snapshot and its ceiling record, comparing changed ceilings with the preceding fixture revision to require a fresh reason. The same module renders advisory Markdown from the existing CI_SHARD and CI_TIMING log rows. Ubuntu shard 1 publishes that report with continue-on-error; ci-ok has no new dependency.

**Tech Stack:** Node built-ins, existing Node test runner, Git, GitHub Actions YAML.

**Spec:** backlog/archive/ch-mvemucmea09s.md (CH-MVEMUCMEA09S).

## Global constraints

- Work only in the dispatched dev worktree. Prerequisites #418, #420 and #421 are already on this base.
- Validate committed measurements, never live elapsed time, in the failing check.
- Derive a proportional margin from the observed 976.4–1344.3 s C3 range; this is an observational envelope, not a statistical confidence interval or a causal estimate.
- Preserve snapshot durations and source from run 39198651263. Adding a test triggers a future refresh, not fabricated measurements.
- Run the full suite once at the end through `orbit load run --priority side -- npm test`.

## Review focus

- Changed ceilings must not reuse the old nonempty reason; exercise both working edits and committed edits in scratch Git history.
- Missing/malformed blocks and numeric values must fail explicitly, not disappear from iteration.
- An incomplete, duplicate or malformed timing log must report unavailable evidence, not a healthy shard.
- New files must be called out; partial shard measurements must never be compared to the whole serial suite.
- Capturing timing output must preserve the functional runner's failure; only the advisory step tolerates errors.

## Task 1: Deterministic budget and its record

Files: create `tests/helpers/ci-timings-budget.mjs`, `tests/ci-timings-budget.test.mjs`; modify `tests/fixtures/ci-timings.json`.

Interfaces: `validateBudget(snapshot, previous)` returns error strings; `checkSnapshot(cwd, path)` validates the current snapshot and the revision that introduced its ceiling record against the preceding different record, including uncommitted edits.

- [x] Write table cases for under/equal/over ceiling, changes without a fresh reason, reviewed changes, missing/malformed blocks, malformed numbers and measured-source metadata.
- [x] Add scratch-repository command tests with temporary HOME and withoutOrbitEnv, plus the real fixture assertion. Observe failure before implementation.
- [x] Implement validation and record each initial ceiling as measured snapshot milliseconds plus ceil(measurement × (1344.3−976.4)/976.4) milliseconds. Record the measured source, calibration and reason.
- [x] Run the budget tests and mark AC1 once workflow tests also pass.

## Task 2: Advisory and workflow contract

Files: same module/test, `.github/workflows/test.yml`, `tests/ci-workflow.test.mjs`, `docs/BATCH.md`, task record.

Interfaces: `advisory(snapshot, log)` returns Markdown; CLI `report <log>` writes it, with malformed/unavailable input reported as advisory output. CLI `check` exits nonzero on invalid committed ceilings.

- [x] Test realistic CI_SHARD/CI_TIMING rows for per-file and shard growth, equality, missing/duplicate/invalid rows, failed files, unknown new files and malformed snapshot.
- [x] Pin Ubuntu shard 1 report placement, continue-on-error, unchanged ci-ok dependencies and preservation of runner failure. Observe failure.
- [x] Capture the functional log with explicit bash pipefail, then run the report beside isolated performance budgets with continue-on-error and a job-summary destination.
- [x] Document refresh triggers (two consecutive ordinary main-side measurements of the same excess, or any added/removed file), review authority, reason and source requirements, and shard-1 coverage limits.
- [x] Run AC1–AC3 checks and independent review.
- [x] Run AC4 through the load slot, close the task and commit explicit paths.
- Landing follows repository yolo rules: push, open the PR, queue auto-merge and monitor checks; the PR records its final status.
