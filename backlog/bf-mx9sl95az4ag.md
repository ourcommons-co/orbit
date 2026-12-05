---
id: BF-MX9SL95AZ4AG
title: Stop Router offlineSmallTask from forcing workspace-write on headless Codex workers without host landing, and finish T-MX8DNU86CVZR
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Headless Router requests for offlineSmallTask rows no longer force workspace-write before host landing exists, lib/router/unattended.mjs narrows practicalInput to fixed.harness before computing eligible_classes, both named regression tests pass in tests/router-practical.test.mjs and tests/router-request.test.mjs, and backlog/t-mx8dnu86cvzr.md is closed DONE.
    check:
      command: 'grep -q "^status: DONE$" backlog/t-mx8dnu86cvzr.md && node --test tests/router-practical.test.mjs tests/router-request.test.mjs && node ops/backlog_cli.mjs lint'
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
      ref: lib/router/unattended.mjs
    - kind: path
      ref: lib/router/children.mjs
    - kind: path
      ref: lib/router/practical.mjs
    - kind: path
      ref: backlog/t-mx8dnu86cvzr.md
  outputs:
    - kind: path
      ref: ops/router.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/unattended.mjs
      ac:
        - AC1
    - kind: path
      ref: backlog/t-mx8dnu86cvzr.md
      ac:
        - AC1
  effects:
    writes:
      - ops/router.mjs
      - lib/router/unattended.mjs
      - lib/router/children.mjs
      - tests/router-practical.test.mjs
      - tests/router-request.test.mjs
      - docs/ROUTER.md
      - backlog/t-mx8dnu86cvzr.md
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.179697, session: 4ab8235c-a80f-4ca9-bb7b-b26e5558130c, usage: { input: 134, cache_creation: 137916, cache_read: 7229663, output: 31495 }, context_pct: 15.2 }
---

During Wave 8, headless dispatch of T-MX8DNU86CVZR matched offlineSmallTask(taskRow) in ops/router.mjs:285-294, which forced requires.permissions = ["workspace-write"] and work.sandbox = "workspace-write" on Codex. As proven in docs/research/bounded-codex-worker.md (RS-MX8EGG5FYP8C), Codex workspace-write keeps linked-worktree .git/worktrees/<name> metadata read-only, so git commit fails with index.lock EPERM whenever host-side landing is not present, stranding the task in recovery-held.

1. In ops/router.mjs, do not force workspace-write on headless dispatches via offlineSmallTask while landing runs inside the worker (until Phase 3 host landing ships); add a named regression test in tests/router-request.test.mjs or tests/router-practical.test.mjs proving an offlineSmallTask headless request does not force workspace-write.
2. Complete and close T-MX8DNU86CVZR in this same cohesive Router PR: pass harness: fixed.harness to practicalInput in lib/router/unattended.mjs before filtering candidates, add the T-MX8DNU86CVZR unattended and child harness-eligibility regression tests in tests/router-practical.test.mjs, mark T-MX8DNU86CVZR AC1 and status DONE via node ops/backlog_cli.mjs done T-MX8DNU86CVZR, and verify backlog lint passes.

## Reproduction and root cause (2026-12-05)

Parent commit a4ea834. Reproduced before any fix:

- `node --test --test-name-pattern='BF-MX9SL95AZ4AG' tests/router-request.test.mjs` fails:
  `unrestricted-write: the launcher's permission is kept`, actual `['workspace-write']`. The test builds the
  dispatch preview input (`dispatchPreviewInput`, the same `request` that `buildDecision` runs with
  `--offline-workspace`) for a row `offlineSmallTask` accepts.
- `node --test --test-name-pattern='T-MX8DNU86CVZR' tests/router-practical.test.mjs`: the unattended case fails,
  a mirror launcher's read-only work records `eligible_classes` `['ordinary','complex','consequential','small','extraction']`
  where mirror serves none. The child case passes on the parent commit (see below).

Hypothesis 1 (Router sandbox): ops/router.mjs:285-294 computes `bounded` from `offlineSmallTask(taskRow)` and, when it
holds, overwrites `requires.permissions` with `['workspace-write']`, sets `work.sandbox = 'workspace-write'` and narrows
the candidates to Codex. ops/dispatch_headless.mjs:509-511 then drops the yolo flag and launches Codex under
`--sandbox workspace-write`, which keeps the linked worktree's git directory read-only, so the worker's own commit
fails. Confirmed if the request test sees `workspace-write` and a `work.sandbox` for a yolo request; refuted if the
permission arrives unchanged. Confirmed: the permission is replaced.

Hypothesis 2 (T-MX8DNU86CVZR): lib/router/unattended.mjs:50 filters `ctx.candidates` to `fixed.harness` only after
`practicalInput` (lib/router/practical.mjs:27-28) computed `eligible_classes` over every profile. Confirmed by the
unattended case above. For children, `childHarnessReason` (lib/router/eligibility.mjs:102-105) already gives every
other harness a `child-harness-mismatch` reason inside the `eligibility` call that computes the classes, so a mirror
child records `[]` on the parent commit: children.mjs needs no change, and its test stays as a guard.

## Fix (2026-12-05)

- ops/router.mjs: `HOST_LANDS_BOUNDED_WORKERS = false` gates the `bounded` branch, so a headless small-fix request
  keeps the permission its launcher asked for, gets no `work.sandbox` and is not narrowed to Codex. Flip the constant
  when the host lands a bounded worker's work (docs/research/bounded-codex-worker.md, follow-on 1).
- lib/router/unattended.mjs: `runDecision` passes `harness: fixed.harness` to `practicalInput` (T-MX8DNU86CVZR).
- tests/router-request.test.mjs 'BF-MX9SL95AZ4AG: a headless offlineSmallTask request does not force
  workspace-write while the worker lands its own work': fails on a4ea834 (permission rewritten to
  `workspace-write`), passes after.
- tests/router-dispatch-decision.test.mjs: the old 'headless YOLO dispatch selects and records a bounded small Codex
  profile' asserted the stranding launch (`--sandbox workspace-write`, yolo flag dropped). It is now
  'BF-MX9SL95AZ4AG: headless YOLO dispatch of a small-fix task keeps the yolo launch and imposes no workspace
  sandbox': the end-to-end dispatch, pinned to Codex, still selects sol-low but keeps the yolo flag and passes no
  `--sandbox`. It fails on a4ea834 and passes after. It dropped `--router-harness`: with the Codex narrowing gone the
  Router may pick Mirror, which this fixture cannot launch; the old branch fired for a Codex-pinned request too.
- docs/ROUTER.md: the small-fix paragraph says the bounded launch is off and why.

Why the fix addresses the cause: the stranding came only from `work.sandbox = 'workspace-write'`, which made
dispatch_headless replace the yolo flag with `--sandbox workspace-write`. With `bounded` false nothing sets it, so
the worker runs with the flags the operator launched it with and can commit in its worktree.

Siblings searched: `work.sandbox` is set only in ops/router.mjs, and dispatch_headless.mjs:509-511 is its one reader.
lib/router/managed-child.mjs also runs Codex under workspace-write, but for managed children, which never commit
(lib/router/child-writer.mjs publishes their work from the host). No sibling found.

Agent decision (2026-12-05, yolo): disable the bounded launch behind a named constant, HOST_LANDS_BOUNDED_WORKERS = false, in ops/router.mjs. Why: the smallest change that stops the forcing, it keeps the code the host-landing task will turn back on, and it is undone by flipping one line. Alternatives: delete the bounded branch and offlineSmallTask's import (rejected: the host-landing follow-on would have to rebuild it); a project config key to turn it on (rejected: it would offer adopters a launch known to strand work, and adds an adopter-visible setting for a temporary state).
Agent decision (2026-12-05, yolo): keep the post-practicalInput candidate filter in unattended.mjs beside the new harness option. Why: practicalInput treats a missing harness as every harness, so the filter keeps a launcher without a harness at no candidate, as before. Alternatives: drop the filter as T-MX8DNU86CVZR's body suggested (rejected: it would widen candidates if fixed.harness were ever empty); validate fixed.harness and throw (rejected: a new failure mode for callers outside this task's scope).
Agent decision (2026-12-05, yolo): rewrite the existing bounded-launch test in tests/router-dispatch-decision.test.mjs, a file outside effects.writes. Why: it asserted the exact launch this task removes, so the suite cannot pass without changing it. Alternatives: delete the test (rejected: loses the end-to-end check of the new behaviour); skip it (rejected: hides a known-wrong expectation).
