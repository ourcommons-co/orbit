---
id: BF-MX3XHVVFGC02
title: Strip ORBIT_SESSION_ROLE from single-task orbit pm mint worker environment so pm-guard allows writing draft.md
type: BF
status: TODO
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
---

Observed during PM session on 2026-12-01 (`pm-mint-mx3x33hx-690225`): invoking single-task `orbit pm mint --title ... --provider codex` from an active PM session (where `ORBIT_SESSION_ROLE=pm`) spawns the child worker via `runBounded` (`ops/pm_mint.mjs:399`) inheriting `process.env` verbatim. Because `ORBIT_SESSION_ROLE=pm` stays set in the child process, `plugin/lib/pm-guard.mjs` treats the mint worker as a PM session and blocks its write to `.orbit/pm/mints/<jobId>/draft.md` (outside ideas/), causing the mint job to fail with `mint worker exited without writing draft.md`.

Fix: build a child env in `ops/pm_mint.mjs` (both `runMonitor` / single-task `runBounded` and any helper that spawns the mint worker) that deletes `ORBIT_SESSION_ROLE` (and verifies `pm-guard.mjs` / `tests/pm-mint.test.mjs` with a regression test that sets `ORBIT_SESSION_ROLE=pm` in the parent and proves the child worker env omits it and can write `draft.md`). Also preserve `pm-guard` enforcement inside the parent PM session.
