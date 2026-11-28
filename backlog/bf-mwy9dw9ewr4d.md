---
id: BF-MWY9DW9EWR4D
title: R16 passes locally while a new runtime file is still untracked
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`R16: every tracked runtime file is reviewed and mapped to an existing test` (tests/review-inventory.test.mjs) reports a runtime file that is on disk but not yet in git's index (untracked, not ignored) and has no row in tests/fixtures/review-coverage.json or no `docs/REVIEW.md` table row, so a run before the commit fails as CI does. A named case beside the existing R16 cases, `R16: an untracked runtime file with no row is reported; an ignored one is not`, builds the scratch repository (`inventoryProject`), writes `ops/unmapped.mjs` without `git add` and asserts the run fails naming it; its failure-mode half lists a runtime file in the scratch repository's `.gitignore` and asserts the run passes. The case fails on the code before the fix. The existing `inventory rejects a non-runtime key that exists only as an untracked file` case still passes."
    check:
      command: "grep -qF 'R16: an untracked runtime file with no row is reported; an ignored one is not' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The sibling R16 cases that walk the tracked set through `unroutedReads` (doc reads, chain modules, ops or plugin imports, lib imports, test-module imports, ops spawns, config reads) also see untracked, non-ignored files: a tracked test importing an untracked lib module with no extra-map row, and an untracked test importing a tracked lib module, are each reported. A named case, `R16: an untracked lib module or test file is walked by the import cases`, covers both in the scratch repository and fails on the code before the fix."
    check:
      command: "grep -qF 'R16: an untracked lib module or test file is walked by the import cases' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/review-inventory.test.mjs }
    - { kind: path, ref: ops/test_affected.mjs }
  outputs:
    - { kind: path, ref: tests/review-inventory.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [tests/review-inventory.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21a97-0776-7830-85c6-6a05da7a3129, usage: { input: 58880, cache_read: 652032, output: 4078 }, context_pct: 15.1 }
---

R16 in tests/review-inventory.test.mjs builds its file set with `git ls-files -z` (line 14 for `R16: every tracked
runtime file is reviewed and mapped to an existing test`, and the same call at lines 63, 135, 174, 199, 206, 213, 251
and 258 for the sibling R16 cases). That lists only files in git's index, so a new runtime file that has not been
`git add`ed is invisible to it: the local run passes, the commit lands the file, and CI fails on the missing rows
(tests/fixtures/review-coverage.json, the `docs/REVIEW.md` table row, a tests/fixtures/review-coverage-extra/<topic>.json
row). Make the local run see what the commit will add, so a new runtime file missing its rows fails before the commit.

Consequence seen: on PR #1565 (T-MWXLVOODI5VD) the 57-file `orbit test affected` list passed locally while
lib/harness-version.mjs was untracked; CI shard 3 then failed both `R16: every tracked runtime file ...` and
`R16: every lib module a test imports selects that test` after 31 minutes (run 45901683336), costing a repair round.
The same pattern hit a new test file on PR #1357 (2026-11-18).

Not the selector: ops/test_affected.mjs puts tests/review-inventory.test.mjs in `TEST_SCANNERS` (line 22) and
`PRESCREEN_FLOOR` (line 26), so it is always selected. Asked whether the selector's own view of changed files includes
untracked files: it does. `affectedTests` (ops/test_affected.mjs:139-144) unions `git diff` against the fork point,
`git diff --cached` and `git ls-files --others --exclude-standard`, so an untracked file already selects its tests;
only R16's own file set misses it. Recorded here, not changed.

## Reproduction (2026-11-27, origin/main 06d49e15)

With a new untracked lib/zz-untracked-probe.mjs, `node --test --test-name-pattern="R16: every tracked runtime file"
tests/review-inventory.test.mjs` passes (exit 0, 1 test). After `git add -N lib/zz-untracked-probe.mjs` the same
command fails with `lib/zz-untracked-probe.mjs: new runtime files need a review and execution test`.

## Root-cause hypothesis

`git ls-files -z` without `--others` excludes untracked files, so every R16 walk (`files` in the first case, and the
`tracked` set `unroutedReads` filters tests and read files by) skips a file not yet added. Confirmed if listing
`git ls-files -z --cached --others --exclude-standard` for those walks makes the reproduction fail with no other
change, while a file named in `.gitignore` stays out; refuted if the untracked file is still not reported.

Agent decision (2026-11-27, yolo): widen only the walks that discover files (runtime files needing rows, and the tests and read files `unroutedReads` checks) to cached plus untracked non-ignored, and keep the "mapped file must exist and be tracked" row checks (lines 22 and 71) on the index alone. Why: a row whose file is on disk but removed from the index fails in CI, and the existing case `inventory rejects a non-runtime key that exists only as an untracked file` pins that; a new file with its rows then fails locally only until `git add`, which matches what the commit will carry. Alternatives: one widened set for every check (rejected: a row for an un-added file would pass locally and fail in CI, breaking the existing untracked-key case); `git add -N` in the developer workflow instead of a code change (rejected: a manual step is the one that was missed on PR #1565).

Leave out: changing ops/test_affected.mjs's selection, and any CI workflow change.

## Implementation evidence (2026-11-27)

Before changing the walks, `node --test --test-name-pattern='R16: an untracked' tests/review-inventory.test.mjs`
failed both named regressions, including independent untracked-module and untracked-test subcases: the scratch
R16 runs incorrectly returned exit 0. The index-only lists at original lines 14 and 206, and the membership
filters in `unroutedReads`, confirmed the root-cause hypothesis above.

Discovery now uses `git ls-files -z --cached --others --exclude-standard` for the runtime inventory and all seven
read/import/spawn walks. Mapped-file validation retains its index-only sets. The regression cases also verify
ignored runtime modules and ignored tests pass; the existing untracked non-runtime key rejection still passes.
`node --test tests/review-inventory.test.mjs`: 29 tests passed after the fix.

Sibling search: all discovery walks in this file used the same index-only pattern and are fixed together.
`tests/static-safety.test.mjs` already includes cached and non-ignored untracked files; `ops/test_affected.mjs`
already includes untracked changes. No additional defect found. No selector or workflow change.

Design-map consultation retained index-only row validation (PH7F6292837C5AE45FBAC4-S1-INVENTORY_EXTRA_KEYS_TRACKED_ONLY)
and documented the discovery/validation distinction (SEAG-08-DOCUMENT_INTENT_COMMENTS). The older staging-only
approach (PHC44594FA258F2C45D551-S1-FIX_BRIEF_NOT_INVENTORY_TEST) is superseded by this task's explicit scope.

Lesson: none. The violated invariant is captured by regression tests.
