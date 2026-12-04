---
id: BF-MX5MS4ZKCZTA
title: Read authoritative task status from main in orbit router request so CI retries on proposed-closure branches do not deadlock
type: BF
status: DONE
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.309844, session: 4d1d9291-c263-4ea8-b7bb-24d642d8d063, usage: { input: 44, cache_creation: 85071, cache_read: 1689000, output: 14565 }, context_pct: 9.9 }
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

## Cause (recorded by the implementing agent, 2026-12-02)

Hypothesis: `orbit router request`, run with `cwd` the linked worktree (`lib/router/dispatch.mjs:73`), reads the task
row through the worktree's backlog (`ops/router.mjs:216`, `backlogAnswer(cli, root, ...)`), so the first attempt's
proposed closure (`status: DONE` on the branch) becomes the task's status and `handoutReasons`
(`lib/router/eligibility.mjs:56`) refuses `task-not-open`. Confirmed if a request from a worktree with `DONE` on the
branch and `TODO` on main is refused, and refuted if it is not.

Reproduction on the parent commit (037a490), command
`node --test --test-name-pattern 'BF-MX5MS4ZKCZTA' tests/router-request.test.mjs`:
- (a) failed with `[{ code: 'task-not-open', detail: 'T-... is DONE' }]` where none was expected: confirmed.
- (b) a task `DONE`/`WONTFIX`/`BLOCKED` on main but `TODO` on a stale branch read the branch's `TODO`, and was not refused.
- dependency rows also read the branch's status (`TODO` for a dependency closed on main).
- (c) a branch-only task passed before the fix too; it guards the fallback.
- a main CLI that cannot run (EACCES) silently read the worktree instead of reporting the task unknown.

Fix: `mainRow` in `ops/router.mjs` answers the task and its dependency rows from the main checkout with main's own
backlog CLI. The worktree answers only when main's CLI ran and said no (exit non-zero: a branch-only draft) or main has
no CLI file. A CLI that cannot run or times out throws, so the row is unknown and the handout refuses, never the branch's
word. With `root === main` it reads once, as before. All five regressions pass after the fix; AC1's check passes
(125 tests), and the `orbit test affected` selection passes (605 tests).

Siblings searched: the other reader that uses the worktree is the uncached ledger read (`readLedger(main, { cli,
cwd: root })`). Drain passes `--ledger-cached`, which reads main's cache, so the retry path does not reach it. It
affects only evaluation history, not handout status, so no task was minted.

Agent decision (2026-12-02, yolo): fall back to the worktree when main's CLI ran and exited non-zero, or main has no CLI file; a spawn error or timeout is unknown. Why: the CLI contract (docs/CONFIG.md) names no not-found code, and treating an unrunnable main CLI as unknown keeps a stale branch from vouching for a task closed on main. Alternatives: fall back on any main failure (rejected: a transient failure on main would let a stale branch's TODO route a closed task); match a "no task" message (rejected: project CLIs are free to word it differently).
Agent decision (2026-12-02, yolo): leave tests/drain-prelaunch.test.mjs unchanged. Why: the defect and fix are in the request's readers, which tests/router-request.test.mjs drives end to end through `orbit router request`; drain-prelaunch still passes as part of AC1's check. Alternatives: a drain-level retry fixture (rejected: it would re-test the same reader through more machinery); editing drain retry logic (rejected: the drain was not at fault).
Agent decision (2026-12-02, operator note): push and open the pull request but do not merge or queue auto-merge. Why: the operator's dispatch note withholds `gh pr merge` for this high-consequence change. Alternatives: yolo's auto-merge (rejected: the operator's note for this dispatch is narrower); leaving the branch unpushed (rejected: the note asks for an open PR with ci-ok green).
