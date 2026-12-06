---
id: BF-MXBTOZ19CZJP
title: Pass backlog dir to statusLandings in einstein_outcomes.mjs to unblock macOS CI and version tags
type: BF
status: TODO
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-06
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`ops/einstein_outcomes.mjs` passes `dir: backlogDir` (`containedPath(main, project.backlog.dir)`) to `statusLandings`, and `tests/einstein-outcomes.test.mjs` passes on both Darwin and Linux including `'BF-einstein-landings: outcomes --replay computes days_since_close on every platform'`."
    check:
      command: 'grep -q "BF-einstein-landings: outcomes --replay computes days_since_close on every platform" tests/einstein-outcomes.test.mjs && node --test tests/einstein-outcomes.test.mjs tests/backlog-landings.test.mjs'
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/einstein_outcomes.mjs
    - kind: path
      ref: ops/backlog_cli.mjs
  outputs:
    - kind: path
      ref: ops/einstein_outcomes.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/einstein-outcomes.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/einstein_outcomes.mjs
      - tests/einstein-outcomes.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

`ops/einstein_outcomes.mjs:57` calls `statusLandings({ root: main, rel: project.backlog.dir })` without `dir` (`const backlogDir = containedPath(main, project.backlog.dir)`), while `ops/backlog_cli.mjs:1086` (`gitFolder(b)`) computes `relative(b.root, b.dir)` — throwing `TypeError: The "to" argument must be of type string. Received undefined` whenever `daysSinceClose` runs on a closed task during `orbit einstein outcomes --replay`. Because `tests/einstein-outcomes.test.mjs:109` was marked `darwinOnly`, Ubuntu PR CI skipped `daysSinceClose`, breaking `test-macos-subset` and `test-macos-full` on `main` and blocking `.github/workflows/version.yml` from cutting new version tags.

## Fix
1. In `ops/einstein_outcomes.mjs`, bind `const backlogDir = containedPath(main, project.backlog.dir);` once (reusing it for both `readTasks` on line 50 and `statusLandings({ root: main, dir: backlogDir, rel: project.backlog.dir })` on line 57).
2. In `tests/einstein-outcomes.test.mjs`, add a cross-platform regression test (`'BF-einstein-landings: outcomes --replay computes days_since_close on every platform'`) that invokes `outcomesMain(['--replay'], ...)` (or `f.runAsync('--replay')` without `darwinOnly`, asserting `days_since_close === 0` whether `replayCommand` ran under `sandbox-exec` on Darwin or recorded `'not run — containment unavailable'` on Linux) so Ubuntu PR CI also exercises `daysSinceClose` and `statusLandings`.
