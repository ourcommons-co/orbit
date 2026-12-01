---
id: BF-MX3XHVVFGC02
title: Strip ORBIT_SESSION_ROLE from single-task orbit pm mint worker environment so pm-guard allows writing draft.md
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: When `orbit pm mint` runs from an environment with `ORBIT_SESSION_ROLE=pm`, the single-task mint worker receives an environment without `ORBIT_SESSION_ROLE` so pm-guard does not block writing `draft.md`. Proven by the named regression test 'single-task pm mint worker strips ORBIT_SESSION_ROLE' in `tests/pm-mint.test.mjs`, which fails on the parent commit.
    check:
      command: grep -Fq 'single-task pm mint worker strips ORBIT_SESSION_ROLE' tests/pm-mint.test.mjs && node --test --test-name-pattern='single-task pm mint worker strips ORBIT_SESSION_ROLE' tests/pm-mint.test.mjs
      expected_exit: 0
      timeout_s: 120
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
      ref: ops/pm_mint.mjs
    - kind: path
      ref: plugin/lib/pm-guard.mjs
    - kind: path
      ref: tests/pm-mint.test.mjs
  outputs:
    - kind: path
      ref: ops/pm_mint.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/pm-mint.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/pm_mint.mjs
      - tests/pm-mint.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23197-a4ef-7a51-873e-a68f5d28acb9, usage: { input: 52097, cache_read: 520576, output: 3296 }, context_pct: 13.7 }
---

Observed during PM session on 2026-12-01 (`pm-mint-mx3x33hx-690225`): invoking single-task `orbit pm mint --title ... --provider codex` from an active PM session (where `ORBIT_SESSION_ROLE=pm`) spawns the child worker via `runBounded` (`ops/pm_mint.mjs:399`) inheriting `process.env` verbatim. Because `ORBIT_SESSION_ROLE=pm` stays set in the child process, `plugin/lib/pm-guard.mjs` treats the mint worker as a PM session and blocks its write to `.orbit/pm/mints/<jobId>/draft.md` (outside ideas/), causing the mint job to fail with `mint worker exited without writing draft.md`.

Fix: build a child env in `ops/pm_mint.mjs` (both `runMonitor` / single-task `runBounded` and any helper that spawns the mint worker) that deletes `ORBIT_SESSION_ROLE` (and verifies `pm-guard.mjs` / `tests/pm-mint.test.mjs` with a regression test that sets `ORBIT_SESSION_ROLE=pm` in the parent and proves the child worker env omits it and can write `draft.md`). Also preserve `pm-guard` enforcement inside the parent PM session.

## Root-cause hypothesis

At parent head 0dcb670c6ada3269d835e779a378f1758095196c, ops/pm_mint.mjs:399 omits env when calling runBounded, whose default at line 187 is process.env; startMintJob also passes its env unchanged to the detached monitor. plugin/lib/pm-guard.mjs activates judgePm only when ORBIT_SESSION_ROLE is pm. Confirmation: a fake provider launched by the actual monitor sees that role and its draft Write is denied; removing only that variable at child boundaries permits the draft while the parent guard still denies it. Refutation: a worker already lacking the role still gets the same guard denial.

## Reproduction and fix evidence

Before any production change, `node --test --test-name-pattern='single-task pm mint worker strips ORBIT_SESSION_ROLE' tests/pm-mint.test.mjs` failed (exit 1) on parent production code: the fake Codex provider called judgePm with its inherited environment and logged that draft.md was outside the ideas folder; the monitor recorded `mint worker exited with code 1`. This confirms the hypothesis. The fix copies the environment and deletes ORBIT_SESSION_ROLE at both the detached monitor spawn and bounded provider launch, without changing judgePm or mutating the parent environment. The regression checks the actual child environment, guard verdict, draft creation, successful dry-run and continued parent denial. A separate failure case verifies a successful worker that omits the draft is reported as failed.

Agent decision (2026-12-01, yolo): Sanitize copied environments at both mint process boundaries with one private helper. Why: covers detached launch and direct monitor entry while preserving the generic runBounded contract and parent guard. Alternatives: relax pm-guard for mint paths (rejected: weakens parent restrictions); delete the role from process.env (rejected: changes parent session enforcement).

## Sibling search

Searched workerInvocation/runBounded callers across ops/ and lib/ and role handling in ops/pm*. The only provider worker launch is runMonitor; startMintJob is its detached monitor boundary and is covered by the same helper. Batch mint runs the backlog CLI directly rather than an agent with PreToolUse hooks. No additional sibling defect found.
