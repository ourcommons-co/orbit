---
id: BF-MXBTOZ19CZJP
title: Pass backlog dir to statusLandings in einstein_outcomes.mjs to unblock macOS CI and version tags
type: BF
status: DONE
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
    done: true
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
actuals: { harness: antigravity, session: b7ea09c2-e135-436b-a402-3ca1a97bd4d7 }
---

`ops/einstein_outcomes.mjs:57` calls `statusLandings({ root: main, rel: project.backlog.dir })` without `dir` (`const backlogDir = containedPath(main, project.backlog.dir)`), while `ops/backlog_cli.mjs:1086` (`gitFolder(b)`) computes `relative(b.root, b.dir)` — throwing `TypeError: The "to" argument must be of type string. Received undefined` whenever `daysSinceClose` runs on a closed task during `orbit einstein outcomes --replay`. Because `tests/einstein-outcomes.test.mjs:109` was marked `darwinOnly`, Ubuntu PR CI skipped `daysSinceClose`, breaking `test-macos-subset` and `test-macos-full` on `main` and blocking `.github/workflows/version.yml` from cutting new version tags.

## Fix
1. In `ops/einstein_outcomes.mjs`, bind `const backlogDir = containedPath(main, project.backlog.dir);` once (reusing it for both `readTasks` on line 50 and `statusLandings({ root: main, dir: backlogDir, rel: project.backlog.dir })` on line 57).
2. In `tests/einstein-outcomes.test.mjs`, add a cross-platform regression test (`'BF-einstein-landings: outcomes --replay computes days_since_close on every platform'`) that invokes `outcomesMain(['--replay'], ...)` (or `f.runAsync('--replay')` without `darwinOnly`, asserting `days_since_close === 0` whether `replayCommand` ran under `sandbox-exec` on Darwin or recorded `'not run — containment unavailable'` on Linux) so Ubuntu PR CI also exercises `daysSinceClose` and `statusLandings`.

## Root cause and fix
- Reproduction on parent commit before fix: `node --test --test-name-pattern="BF-einstein-landings" tests/einstein-outcomes.test.mjs` exited 1 with `AssertionError [ERR_ASSERTION]: einstein outcomes: The "to" argument must be of type string. Received undefined` (`1 !== 0`). The existing `darwinOnly` test (`tests/einstein-outcomes.test.mjs:109`) failed with the same error.
- Confirmed cause: Commit `411b795` (`T-MX93ZOKNTZKK`) introduced `gitFolder(b)` at `ops/backlog_cli.mjs:1084-1089`, which computes `relative(b.root, b.dir)` and is called by `statusLandings(b)` at `ops/backlog_cli.mjs:1370`. `ops/einstein_outcomes.mjs:57` (added in `5e2bb19` before `gitFolder(b)` existed) still passed `{ root: main, rel: project.backlog.dir }` without `dir`, causing `path.relative(main, undefined)` to throw `TypeError` whenever `daysSinceClose` ran on a closed task. Ubuntu PR CI missed it because the only `--replay` test with a closed task (`tests/einstein-outcomes.test.mjs:109`) was guarded by `darwinOnly`.
- Why the fix addresses it: Binding `const backlogDir = containedPath(main, project.backlog.dir);` once in `ops/einstein_outcomes.mjs` and passing `{ root: main, dir: backlogDir, rel: project.backlog.dir }` gives `gitFolder(b)` the exact `{ root, dir, rel }` shape `backlogOf` produces (supporting both plain and internally symlinked backlog folders). Adding the cross-platform test `'BF-einstein-landings: outcomes --replay computes days_since_close on every platform'` in `tests/einstein-outcomes.test.mjs` ensures Ubuntu PR CI exercises `daysSinceClose` and `statusLandings` on both committed (`days_since_close === 0`) and uncommitted (`days_since_close === 'unknown'`) closed tasks.
- Verification after fix: `grep -q "BF-einstein-landings: outcomes --replay computes days_since_close on every platform" tests/einstein-outcomes.test.mjs && node --test tests/einstein-outcomes.test.mjs tests/backlog-landings.test.mjs` passed (11/11 tests, exit 0).
- Sibling check: Audited all imports of `ops/backlog_cli.mjs` across `ops/`, `lib/`, `plugin/`, `chain/`, and `bin/`. Every other caller of `statusLandings`, `archiveLandings`, `actualsReport`, `routingLedger`, and `taskHistory` passes a full descriptor from `backlogOf(...)` (or `{ root, dir, rel }` in tests); other partial `{ root, dir }` callers only invoke `readTasks`/`create`, which do not call `gitFolder`. No siblings found.
