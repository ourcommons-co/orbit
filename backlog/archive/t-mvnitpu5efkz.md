---
id: T-MVNITPU5EFKZ
title: base-verdict's pinned-tip check fails EISDIR on its own node_modules symlink, so every backlog-only main tip reads base-red
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-aristotle-0-2, unit: 1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "When the main checkout has a node_modules directory and the judged tip differs from the tested tree only under backlog/, base-verdict's pinned-tip validation (chain/base-verdict.mjs validateTip) reports lint and scan `success` for a tip whose backlog lint, tests/scan.test.mjs and every BACKLOG_INTEGRITY_TESTS file pass in CI. A named test in tests/base-verdict.test.mjs, 'pinned-tip validation ignores its own node_modules link', builds a fixture repository with a node_modules directory beside it, runs the tip validation with tests/static-safety.test.mjs among the integrity tests, and asserts scan `success`; it fails on the code before the fix with EISDIR from tests/static-safety.test.mjs discoverSources."
    check:
      command: "grep -q 'pinned-tip validation ignores its own node_modules link' tests/base-verdict.test.mjs && node --test tests/base-verdict.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "A real lint or scan failure on the pinned tip still reads red: a named case in tests/base-verdict.test.mjs runs the same validation on a fixture tip with a failing integrity test and asserts scan `failure`, so the fix does not turn every scan into success."
    check:
      command: node --test tests/base-verdict.test.mjs tests/static-safety.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The green-base gate judges a backlog-only main tip by cloning it into a temporary folder and running backlog lint,
tests/scan.test.mjs and BACKLOG_INTEGRITY_TESTS there (chain/base-verdict.mjs `validateTip`, line 162 at 9168d30).
It symlinks the main checkout's node_modules into that clone. `.gitignore` ignores `node_modules/`, a pattern that
matches only a directory, so git lists the symlink as an untracked file. tests/static-safety.test.mjs (in
BACKLOG_INTEGRITY_TESTS since 9817f43, 2026-10-23) discovers sources with `git ls-files --cached --others
--exclude-standard` and reads each one; `readFileSync` follows the link to a directory and throws EISDIR, the file
fails, and the verdict reads `pinned tip backlog lint/scan/doc integrity failed or unreadable`. CI has no symlink,
so the same tip is green there.

Evidence (program 2026-10-23-1, aristotle stage): runs 2026-10-23-1-aristotle-0-1 and -0-2 both ended base-red on
9168d30, whose push run 40171053765 has ci-ok success. Reproduced at the boundary with the same steps as validateTip
(shared clone, detached checkout, node_modules symlink, `node --test --test-reporter=tap tests/scan.test.mjs` plus
the five integrity tests): lint `{"ok":true}`, 74 of 75 pass, `not ok 6 - tests/static-safety.test.mjs` with
`EISDIR: illegal operation on a directory, read` at tests/static-safety.test.mjs:14 inside discoverSources, and
`git ls-files --others --exclude-standard` in the clone prints `node_modules`.

Root-cause hypothesis: the untracked node_modules link is the only cause; with it excluded (or not listed), the
same tip validates `success`. Smallest fixes to weigh: write `node_modules` to the clone's `.git/info/exclude` in
validateTip, or ignore `node_modules` without the trailing slash in `.gitignore`; making discoverSources skip
non-regular files is a sibling hardening, not a substitute. Until it lands, every main tip whose only change from
the tested tree is under backlog/ reads base-red on any machine, which stops a program's next lane at its start.

## Cause (confirmed)

The hypothesis held: the untracked node_modules link is the only cause. Evidence: the new test 'pinned-tip validation
ignores its own node_modules link' (tests/base-verdict.test.mjs) builds a fixture tip carrying this repository's
`.gitignore` and static-safety's own `discoverSources` (read from tests/static-safety.test.mjs), with a node_modules
directory beside the main checkout, and runs the real `gatherProof` → `validateTip`. On the parent commit 3f000c0,
`node --test --test-name-pattern='node_modules link' tests/base-verdict.test.mjs` fails: scan `failure` instead of
`success`, and the pinned scan's TAP shows `not ok 6 - static-safety discovery` with `EISDIR: illegal operation on a
directory, read` at `readFileSync` inside `discoverSources`. With the link ignored, the same tip validates lint and
scan `success`, while a tip carrying a real integrity failure still reads scan `failure` and proof `red` (the AC2 case,
which also asserts the failure is not EISDIR).

Fix: `.gitignore` ignores `node_modules` (no trailing slash), which matches the link as well as a directory. The clone
reads `.gitignore` from the tip it judges, so every tip after this merge validates even under an installed copy whose
base-verdict predates it. Defence in depth: `validateTip` also writes `/node_modules` to its clone's
`.git/info/exclude` when it makes the link, so a tip whose own `.gitignore` still says `node_modules/` (an older tip,
or another project) validates too. The named test pins each half on its own: with only the `.gitignore` change it
fails on the older-`.gitignore` variant, and with only the exclude it fails the `.gitignore` listing check.
Sibling search: `git grep` finds no other place that links node_modules into a clone or worktree outside tests.

Agent decision (2026-10-25, yolo): fix with `.gitignore`'s `node_modules` pattern (matching the symlink) and undo the four aristotle routes in the same code PR. Why: the gate's clone reads .gitignore from the judged tip, so the fix acts on every installed copy without an orbit update, and a code merge leaves main's tip a fully tested tree so the held lane can restart. Alternatives: change only validateTip in chain/base-verdict.mjs (rejected: installed copies keep the bug until an orbit update the operator must authorise); make static-safety skip non-regular files (rejected: it hides the symptom in one test while any other reader of untracked files can hit it).
