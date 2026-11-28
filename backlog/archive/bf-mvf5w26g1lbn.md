---
id: BF-MVF5W26G1LBN
title: Backlog-only CI skips suite tests that read repository task files
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A test reproduces the reported inputs: a suite test that reads one of this repository's own task files under backlog/ (today tests/operator-docs.test.mjs reads the open backlog/en-mv9gskjywb8l.md and asserts status BLOCKED, and reads the archived A1 record; tests/program-spec.test.mjs and tests/voyager-design.test.mjs read archived records), while a pull request or main push whose files are all under backlog/ runs only backlog lint and the scan. The test fails on the code before the fix and passes after it: either no suite test depends on a repository task file's content, or a backlog-only change to a file a suite test reads is no longer classified backlog-only. Test fixtures under temporary directories are not repository task files."
    check:
      command: node --test tests/static-safety.test.mjs tests/ci-workflow.test.mjs tests/operator-docs.test.mjs tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by RS-MVEWYU4JVWKT (docs/research/pr-closure-evidence-reuse.md, "Current proof" and "Authority"). While
checking whether a path under backlog/ proves a change harmless, the study found suite tests that read this
repository's own task files: tests/operator-docs.test.mjs asserts `status: BLOCKED` in the open
backlog/en-mv9gskjywb8l.md and pins text in backlog/archive/ch-mvemuce0j54r.md; tests/program-spec.test.mjs and
tests/voyager-design.test.mjs read archived records.

.github/workflows/test.yml classifies a pull request (and a main push) as backlog-only when every changed path is
under backlog/, and then runs only `node ops/backlog_cli.mjs lint` and `node --test tests/scan.test.mjs`. The
green-base reader's tree-backlog exception (chain/base-verdict.mjs) likewise accepts a backlog-only difference
with lint and scan. So a backlog-only change that releases EN-MV9GSKJYWB8L from BLOCKED (an /unblock answer, for
example) or edits a pinned archived record lands on main green, and the next pull request's full matrix fails in
a test it did not touch.

Root-cause hypothesis to confirm first: the backlog-only predicate assumes task text is not suite input, and
these tests made it suite input. Evidence that would refute it: a backlog-only PR run that does execute those
test files. Prefer the fix that keeps the backlog-only fast path: pin the facts those tests need where a
backlog-only change cannot reach them (or read them in the backlog job), rather than widening every backlog-only
run to the matrix. List any sibling (another test reading a repository task file) as found work.

Out of scope: any cross-head evidence reuse; RS-MVEWYU4JVWKT recommends against building it.

## Fix

Root cause confirmed: the backlog-only predicate (`grep -qv '^backlog/'` in the workflow's scope step, and
`backlogOnly` in chain/base-verdict.mjs for the green-base reader) treats every task file as non-suite input, while
tests/operator-docs.test.mjs reads the open backlog/en-mv9gskjywb8l.md and pins backlog/archive/ch-mvemuce0j54r.md, and
tests/program-spec.test.mjs reads archived records by id. No backlog-only run executes those files.

- **One predicate.** `suiteNamedTasks(root, paths, { rev })` (chain/base-verdict.mjs) returns the changed task files
  a suite test names: the file's id (name without .md) appears anywhere under `tests/` at `rev`, case-insensitively
  (`git grep -i -F`). A search that cannot run throws.
- **CI scope.** The workflow classifies a change as backlog-only through `node chain/base-verdict.mjs backlog-only
  --tip HEAD` (paths on stdin): true only when every path is under backlog/ and no suite test names one; any error
  prints false, so the matrix runs.
- **Green-base reader.** `gatherProof` records `suiteReads` for a backlog-only tree difference, read at the judged
  tip, and `judgeProof` refuses the tree-backlog exception when it is non-empty or missing, after the pinned
  lint/scan verdict (a red lint or scan still reads red).
- docs/BATCH.md states the rule.

The fix keeps the backlog-only fast path for every task no test names, and covers any test that names the task
file it reads, the listed siblings included, with no list to keep. It does not cover a test that takes its task
ids from docs: tests/program-spec.test.mjs and tests/program-pm-practice.test.mjs do, and every such id is also
named under tests/ today, so nothing slips through now. That gap is found work, BF-MVFC51L7AQ49.

- **Renames.** The scope step's two `git diff --name-only` calls now pass `--no-renames`, as `gatherProof` already
  did: a rename used to list only its new path, so code moved into backlog/ classified as backlog-only (found by
  review; red before). Today it names 5 of 69 open task files
(README, EN-MV9GSKJYWB8L, this task, BF-MV66MYOAB4XK, T-MV72Z1BV9W7Q) and 120 of 277 archived ones.

## Tests

- tests/ci-workflow.test.mjs: the real scope step on a fixture repository: a backlog-only pull request or push to
  a task a test reads by path, or names by id in a comment, runs the matrix (red before); an unnamed task stays
  backlog-only. The reported inputs on this repository: EN-MV9GSKJYWB8L and the archived A1 record are named, an id
  no file mentions is not (the test builds those names at run time, so it does not name them itself).
- tests/base-verdict.test.mjs: the tree-backlog exception refuses when a suite test names a changed task, or when
  that is unknown; the gathered facts carry `suiteReads: []` where it applies.
- tests/operator-docs.test.mjs: the overlap study's whole-PR-scope pin follows the workflow's new classification line.

Agent decision (2026-10-19, yolo): name a task file when its id appears anywhere under tests/, comments included, rather than only after a quote or slash. Why: a missed read lets main go red, while an extra match only costs one full run; the quote-or-slash rule halves the matches (74 against 125 of 346 files) but can miss an id cited mid-string. Alternatives: the quote-or-slash rule (rejected: fails open on an unanticipated form); a list of known task-reading tests run in the backlog job (rejected: the list itself drifts, and a new reader would be missed until someone adds it).
Agent decision (2026-10-19, yolo): read the tests at the judged revision with git grep, not the working tree. Why: the local green-base reader runs in the operator's main checkout, whose files need not match the tip it judges. Alternatives: walk the working tree (rejected: judges the wrong revision outside CI); pin the facts inside the tests so none reads a task file (rejected: every future test would need the same discipline, with nothing to enforce it).
Agent decision (2026-10-19, yolo): mint the doc-sourced readers (program-spec, program-pm-practice) as found work rather than widen the search to docs/ here. Why: the task's criteria ask for siblings to be listed as found work, the gap is latent (every such id is named under tests/ today), and searching all docs/ would name 286 of 346 task files and end the fast path. Alternatives: search docs/ too (rejected: the fast path would almost never apply); search the two docs alone (rejected: a hand-kept list of docs that drifts the same way).

## Found work

- BF-MVFC51L7AQ49: Two tests check task files whose ids come from docs, which a backlog-only change can break.
- BF-MVFC51PRDC2J: ops-backlog 'view writes nothing' failed once on hosted Ubuntu: the fixture tree digest changed
  (found while landing CH-MVF6ODMFXRV3, PR #438; minted here because that PR's checks had already passed).

## Validation

- AC1: `node --test tests/static-safety.test.mjs tests/ci-workflow.test.mjs tests/operator-docs.test.mjs
  tests/base-verdict.test.mjs` with scan: 152/152.
- AC2: `orbit load run --priority side -- env -u NO_COLOR npm test` on 679fc11 (this fix merged with main b83100d):
  exit 0, 2,487/2,487 passed, 0 skipped, 532.0 s.
- Independent code review (pr-review-toolkit:code-reviewer): no fail-open in the change; it found the real-repo test
  passing on its own title (fixed), the doc-sourced readers (found work BF-MVFC51L7AQ49) and the scope diffs'
  rename detection (fixed with a regression).

Lesson: none. The invariants are covered by the tests above.
