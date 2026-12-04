---
id: BF-MX85KUA2HS36
title: Keep committed branch task-file progress out of PlanFence mismatches and preserve Strike 1 across refused dispatches
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-03
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: 'Two regressions fail before the fix and pass after it: (1) in tests/durable-plan-fence.test.mjs, when a task branch commits execution progress to its own task file ahead of an unchanged forkPoint (base_sha) — appending investigation or decision sections to the Markdown body and updating spec.effects.writes with a clean working tree — orbit plan validate exits 0 with state current (and clears any prior fence-state.json), whereas uncommitted working-tree edits to the task file and task-file changes merged from origin/<base> still exit 3 (replan-required) then 5 (blocked); and (2) in tests/drain-prelaunch.test.mjs, when planCurrency sees a first mismatch (replan-required) and the subsequent orbit dispatch fails or refuses without starting a run, fence-state.json does not advance to a second consecutive mismatch, so once the dispatch refusal clears on a later tick the continuation still launches with replan: ["task_file_sha"] instead of holding blocked at plan_validate.'
    check:
      command: node --test tests/durable-plan-fence.test.mjs tests/drain-prelaunch.test.mjs tests/durable-plan-docs.test.mjs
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
      ref: lib/durable-plan-lineage.mjs
    - kind: path
      ref: lib/durable-plan-store.mjs
    - kind: path
      ref: ops/plan.mjs
    - kind: path
      ref: ops/drain.mjs
    - kind: doc
      ref: docs/DURABLE-PLAN.md
  outputs:
    - kind: path
      ref: lib/durable-plan-lineage.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/drain.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/DURABLE-PLAN.md
      ac:
        - AC1
  effects:
    writes:
      - lib/durable-plan-lineage.mjs
      - lib/durable-plan-store.mjs
      - ops/plan.mjs
      - lib/operator-help.mjs
      - ops/drain.mjs
      - docs/DURABLE-PLAN.md
      - tests/durable-plan-fence.test.mjs
      - tests/drain-prelaunch.test.mjs
      - tests/durable-plan-docs.test.mjs
      - changelog.d/*
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23e35-36af-77d0-b454-3c563f8cb246, usage: { input: 94984, cache_read: 3214336, output: 14362 }, context_pct: 23.9 }
---

Fix the two compounding PlanFence retry defects uncovered by Wave 4-5 drain logs on PRs #135, #151, and #158:

1. **Self-inflicted `task_file_sha` drift on branch commits (`lib/durable-plan-lineage.mjs`, `docs/DURABLE-PLAN.md`):**
   - `taskFileSha` currently strips frontmatter lifecycle fields (`status`, `owner`, `stream`, `blocked_reason`, `actuals`, `route`, `done`), but hashes the worktree HEAD copy of `<backlog.dir>/<id>.md` including execution additions that Orbit templates require workers to commit on Attempt 1 (such as `## Investigation` / `## Reproduction and diagnosis` / `Agent decision` sections in the Markdown body and `spec.effects.writes` updates).
   - When `<backlog.dir>/<id>.md` exists on disk, has no uncommitted working-tree modifications relative to `HEAD` (`git status --porcelain`), and exists at `forkPoint(worktree, base)` (`base_sha`), read the task file at `forkPoint` so the branch's own committed execution progress does not invalidate its plan's `task_file_sha` (allowing `validateCitations` to see `changed: []` and clear stale `fence-state.json` records).
   - Preserve existing mismatch behavior whenever `<backlog.dir>/<id>.md` has uncommitted working-tree changes (including untracked files in fixtures and `stale()` edits), is deleted from disk, or changes on `origin/<base>` and is merged in (advancing `forkPoint`).

2. **Strike-1 burn when `orbit dispatch` refuses to launch (`ops/drain.mjs`, `lib/durable-plan-store.mjs`, `ops/plan.mjs`):**
   - In `ops/drain.mjs`, `planCurrency` calls `orbit plan validate` before `launch()`, incrementing `fence-state.json` to `consecutive: 1` (`replan-required`). If `launch()` returns `false` without starting a run (for example on a transient Router, admission, or preflight refusal), Strike 1 is spent with zero worker turn, causing the next drain tick to hit `consecutive: 2` (`blocked`) before Attempt 2 ever runs.
   - Ensure a launch attempt that starts no worker (`!ok`) leaves `fence-state.json` unadvanced (either via a non-advancing check paired with post-launch commit or by restoring prior `fence-state.json` state when `!ok`), upholding the prelaunch invariant that an unlaunched attempt moves no mismatch count.

Operator decision (2026-12-04): Approved minting and fixing both PlanFence retry defects so future drains never strand trivial CI retries.

## Reproduction and diagnosis

Parent runtime: 87c412ab5c72deca5438d734dcf897cc1c98967f. Regression command before runtime changes: `node --test --test-name-pattern='committed branch investigation|refused continuation' tests/durable-plan-fence.test.mjs tests/drain-prelaunch.test.mjs`.

Root-cause hypothesis: `lib/durable-plan-lineage.mjs:24,60-66` hashes disk task text even when committed branch progress is ahead of the unchanged fork point; `ops/drain.mjs:1515-1518` calls the advancing validation (`lib/durable-plan-store.mjs:240-245`) before dispatch can refuse. Confirmation is a clean branch commit returning exit 3 instead of current, and a refused continuation ending blocked at plan_validate before its next worker. Refutation would be either regression passing against the unchanged runtime.

Agent decision (2026-12-04, yolo): Use a non-advancing validate --check before dispatch and consume the check only after a run is found. Why: refusal leaves private fence state untouched without rollback races. Alternatives: snapshot and restore fence-state (rejected: introduces private-state rollback plumbing); skip validation on retries (rejected: loses the second-strike fence).

Observed before-fix failures: clean committed task progress returned exit 5 instead of 0; drain logged "not dispatched: transient admission refusal" then "held at plan: plan_validate ... blocked ... task_file_sha" with only the first worker launched. The hypothesis is confirmed. Fork-point text now supplies only task_file_sha; dependency and kind inputs keep their worktree semantics. Drain previews validation without state mutations and advances it after launch confirms a run. The help entry documents the new preview flag.

Sibling search: searched task_file_sha/taskFileSha and validateCitations/plan validate callers in lib/ and ops/. There is one task hash implementation and one drain prelaunch validator; other validation is an explicit protected-action check, not a refused dispatch path. No additional defect was found to mint.

Final regression rerun against the parent runtime (restored from HEAD for all four implementation files, then restored to the fix) also failed both named cases: clean committed progress exited 5 rather than 0; the refused-continuation test saw only 1 launched worker rather than 2. Command: `node --test --test-name-pattern='committed branch investigation|refused continuation' tests/durable-plan-fence.test.mjs tests/drain-prelaunch.test.mjs`. All eight focused lineage, preview and drain mismatch cases pass with the fix.

## Verification

AC1 command passed: 57 tests, 0 failures. `orbit test affected` selected 177 files and that local run is in progress. `orbit changelog check --base HEAD` and `git diff --check` passed. AC1 is marked locally; AC2 remains unset for final-head ci-ok evidence in the PR. Proposed task closure is conditional on green CI and merge. Durable lessons are captured in the fork-point and refused-dispatch regression tests and docs/DURABLE-PLAN.md.
