---
id: BF-MX9SL95AZ4AG
title: Stop Router offlineSmallTask from forcing workspace-write on headless Codex workers without host landing, and finish T-MX8DNU86CVZR
type: BF
status: TODO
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
---

During Wave 8, headless dispatch of T-MX8DNU86CVZR matched offlineSmallTask(taskRow) in ops/router.mjs:285-294, which forced requires.permissions = ["workspace-write"] and work.sandbox = "workspace-write" on Codex. As proven in docs/research/bounded-codex-worker.md (RS-MX8EGG5FYP8C), Codex workspace-write keeps linked-worktree .git/worktrees/<name> metadata read-only, so git commit fails with index.lock EPERM whenever host-side landing is not present, stranding the task in recovery-held.

1. In ops/router.mjs, do not force workspace-write on headless dispatches via offlineSmallTask while landing runs inside the worker (until Phase 3 host landing ships); add a named regression test in tests/router-request.test.mjs or tests/router-practical.test.mjs proving an offlineSmallTask headless request does not force workspace-write.
2. Complete and close T-MX8DNU86CVZR in this same cohesive Router PR: pass harness: fixed.harness to practicalInput in lib/router/unattended.mjs before filtering candidates, add the T-MX8DNU86CVZR unattended and child harness-eligibility regression tests in tests/router-practical.test.mjs, mark T-MX8DNU86CVZR AC1 and status DONE via node ops/backlog_cli.mjs done T-MX8DNU86CVZR, and verify backlog lint passes.
