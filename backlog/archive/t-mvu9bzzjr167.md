---
id: T-MVU9BZZJR167
title: Preserve non-ASCII cwd identity in LOAD salvage lsof probes
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "On macOS, LOAD salvage reads a live non-ASCII cwd identically under C and UTF-8 and never offers its process as running in a deleted folder. A named PATH lsof replay regression fails on the parent and passes after the fix; failed/empty queries offer no unverified process for salvage. Preserve ASCII and Linux readlink behavior."
    check:
      command: node --test tests/ops-load.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: 4f2b59c3bf5c448882fc4f086a9e828b, usage: { input: 188023, cache_creation: 0, cache_read: 1957376, output: 20470 } }
---

Found while checking BF-MVTFKAUISYN0's lsof siblings. `ops/load.mjs:readProcs`
(macOS branch, around line 384) inherits the caller's locale through
`chain/headroom.mjs:spawnRunner`. Native macOS lsof emits `wt-é` under UTF-8
and `wt-\xc3\xa9` under C. `salvagePlan` treats the escaped, nonexistent
folder as deleted and offers a live process for termination.

Read-only reproduction in the finding task: create a temporary existing `wt-é`,
feed `readProcs({ platform: 'darwin', sh })` the same `4242 1 5.0 00:30 sleep 60`
ps row and native lsof cwd rows, then pass the result to `salvagePlan`.
UTF-8 yielded no candidates; C yielded candidate 4242. No process was signalled.

Fix only the LOAD lsof path probe after reproducing at the executable boundary.
Do not change ps readers (separate tasks), Linux readlink, or salvage ownership rules.
Use `tests/helpers/locale-lsof.mjs` from the finding task to replay the native rows.

## Tests that prove it

- Named regression beside readProcs/salvagePlan tests: a real existing `wt-é`
  with a busy process is never a salvage candidate in either caller locale;
  run it on the parent before fixing. Include ASCII and U+2028 controls.
- lsof fails with stderr, has partial output, or returns no cwd: report/refuse
  indeterminate evidence without presenting an unverified process as safe to kill.
- Keep the existing deleted-folder case and Linux readlink contract.

## Scope and finish

Record the root-cause hypothesis and consult the routed design map after reproducing
and before fixing, as required by the bugfix kind. Run affected and targeted tests;
suite-green comes from the PR's final ci-ok run. No full local suite.
