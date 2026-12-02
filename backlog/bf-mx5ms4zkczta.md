---
id: BF-MX5MS4ZKCZTA
title: Read authoritative task status from main in orbit router request so CI retries on proposed-closure branches do not deadlock
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-02
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "When a linked worktree commits proposed closure (`status: DONE` and evidence appended to `backlog/<id>.md`) while `main` still holds `status: TODO`, `orbit router request <id>` reads the authoritative task row from `main` (falling back to the worktree only when the task is absent on `main`) so `handoutReasons` does not refuse the retry with `task-not-open`, allowing a CI-retry launch in that worktree to proceed instead of failing into a second `orbit plan validate` permanent `plan_validate` block. Deterministic fixture regressions in `tests/router-request.test.mjs` fail on the parent commit with `task-not-open` and pass after the fix, while preserving `task-not-open` refusal when the task is actually `DONE` on `main`."
    check:
      command: node --test tests/router-request.test.mjs tests/router-eligibility.test.mjs tests/drain-prelaunch.test.mjs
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
      ref: ops/router.mjs
    - kind: path
      ref: lib/router/eligibility.mjs
    - kind: path
      ref: lib/router/dispatch.mjs
    - kind: path
      ref: lib/durable-plan-lineage.mjs
    - kind: path
      ref: ops/drain.mjs
    - kind: path
      ref: tests/router-request.test.mjs
    - kind: path
      ref: tests/drain-prelaunch.test.mjs
  outputs:
    - kind: path
      ref: ops/router.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/router-request.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/router.mjs
      - tests/router-request.test.mjs
      - tests/drain-prelaunch.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Observed three times across recent drains (`BF-MX4OLBGRV02K` PR #135, `RS-MW1GTTRI4WX2` PR #151, `BF-MWAOFV7Z8OAT` PR #158): when attempt 1 follows `AGENTS.md` (records implementation evidence in `backlog/<id>.md` and runs `ops/backlog_cli.mjs done <id>` as a proposed closure conditional on CI) and CI fails on the PR, drain retries in the existing worktree and permanently deadlocks.

Root cause confirmed in code:
1. On retry tick 1, `orbit plan validate` sees `task_file_sha` changed by the worker's own evidence additions in `backlog/<id>.md`, transitions the plan from `active` to `replan-required` (exit 3), and drain attempts to launch retry #1 so the worker can replan and fix CI.
2. `lib/router/dispatch.mjs:73` invokes `orbit router request <id>` with `cwd: dir` (the linked worktree). At `ops/router.mjs:216`, `row: (id) => backlogAnswer(cli, root, env, ['show', id, '--json'])` queries `root` (the worktree, where proposed closure set `status: DONE`) instead of `main` (where the task is still `status: TODO`).
3. `handoutReasons()` in `lib/router/eligibility.mjs:56` refuses the retry with `task-not-open` (`<id> is DONE`), so no worker launches.
4. On the next drain tick, `orbit plan validate` runs a second time against the un-replanned `replan-required` plan and permanently marks it `blocked` (`plan_validate: its plan still cites old task_file_sha`).

Fix:
1. In `ops/router.mjs:216`, read authoritative backlog rows from `main` (using the CLI resolved in `main` when present, falling back to `root` only if the task ID does not exist on `main`, e.g., a branch-only draft or single-checkout fixture where `root === main`). Check whether any sibling readers in `ops/router.mjs` (such as dependency rows) also need the same `main`-first lookup so dependency statuses match `main` consistently.
2. Keep `task-not-open` refusal intact whenever the task truly is `DONE`, `WONTFIX`, or `BLOCKED` on `main`.
3. Add deterministic regression tests in `tests/router-request.test.mjs` covering: (a) a linked worktree whose `backlog/<id>.md` has proposed `status: DONE` while `main` has `status: TODO` — verify `orbit router request` fails with `task-not-open` on the parent commit and succeeds (no `task-not-open`) after the fix; (b) a linked worktree where `main` itself has `status: DONE` — verify `task-not-open` is still refused; and (c) a branch-only task absent from `main` still resolves from `root`.
