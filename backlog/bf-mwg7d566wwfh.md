---
id: BF-MWG7D566WWFH
title: Read a worktree's unchanged task files without three file calls each on a cold backlog reconcile, and parse the base's tasks off one synchronous loop
type: BF
status: TODO
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-14
kind: bugfix
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With a fixture of at least 47 linked worktrees whose task files are unchanged from the base, the test 'a cold reconcile does not read each worktree's unchanged task files' in tests/backlog-state.test.mjs passes: it counts the observer's file calls on task files, as 'a fresh association request does not grow with worktrees times task files' does, and a verifying reconcile from an empty index makes fewer of them than one call for each worktree and task file (today it makes about four); a task edited in one worktree, staged or not, is still read and observed, and a task changing during verification is still refused. It fails on the code before the fix."
    check:
      command: "grep -q 'a cold reconcile does not read each worktree' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: regression-test
    text: "Parsing the base's tasks no longer holds the event loop for the whole parse: with an index over about 300 base tasks, the test 'the base source yields to the event loop while it parses' in tests/backlog-state.test.mjs passes, a counter driven by setImmediate advancing while the parse runs. It fails on the code before the fix."
    check:
      command: "grep -q \"^test('the base source yields to the event loop while it parses'\" tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/backlog-index.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
  outputs:
    - { kind: path, ref: lib/backlog-index.mjs, ac: [AC1, AC3] }
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC1, AC3] }
  effects:
    writes: [lib/backlog-index.mjs, tests/backlog-state.test.mjs, changelog.d/bf-mwg7d566wwfh.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still present; nothing has landed for it (T-MW22UH220H30 fixed serialising only). In lib/backlog-index.mjs,
`fileSource` (about lines 174-223) spends an lstat, a read and a second lstat on a file with no stored identity,
a verifying reconcile adds a fourth lstat (about 391-394), and `baseSource` parses in two synchronous loops (about
239-253) with no yield.

What this review changed:

- AC1's bound was "the bound the test names", which let the worker choose it. It is now fewer than one call for
  each worktree and task file; today the count is about four times that.
- AC3 is new: the title's second half, the yield, had no criterion.
- The fix changes two pinned read counts in tests/backlog-state.test.mjs (about lines 185 and 268). Those two
  assertions may change, to the new counts; say the old and new numbers in the pull request. Keep
  `index.fileSource` as an entry point: a test wraps it.

Build AC1's test on the file's 47-worktree fixture with the counting observer, with one unstaged and one staged
edit, and keep the refusal of a file that changes during verification. Both new checks grep for their named test,
so they fail today. Complex: an index shared across worktrees and processes. Files this task creates:
changelog.d/bf-mwg7d566wwfh.md.

The observer's files and tests/backlog-state.test.mjs are written by several open tasks (BF-MWAO0VWN2PXJ,
BF-MWAOFV7Z8OAT, BF-MWESTRQOJVVM, BF-MWG7D4XQ1M07, EN-MWX9MMLK1GIH, BF-MWYBSBJVBYLC): no prerequisite among them;
whichever lands later merges `origin/main` first.

Found while fixing T-MW22UH220H30, which removed the serialising of every worktree's rows. What a verifying
reconcile from an empty index still costs, on a copy of Orbit's own backlog (1,020 task files, 47 worktrees):

- `fileSource` (`lib/backlog-index.mjs`) makes three file calls for each task file of each worktree (`lstat`,
  `readFile`, `lstat`), then hashes the text: about 144,000 calls and 415 MB. On a loaded machine that alone passed
  the five-second deadline (`index deadline exceeded: reading the task files took too long`); the CPU profile showed
  about two thirds of that time in Node's own work for each call, not waiting for the disk. Nearly every one of those
  files is byte-for-byte the base's.
- `baseSource` parses every task of the base in one synchronous loop after `cat-file --batch`: about 0.5 s for 1,020
  tasks, during which the observer answers no ping.

A warm observer pays neither: it reuses each file by its stat identity, and the base by its commit. So this is the
first reconcile after the index is dropped (a store version change, a damaged database, `rebuild`).

Root-cause hypothesis: the reads are the cost, and Git's index already says which worktree files match a blob the
base source has parsed. Confirm by counting the calls and timing the phases on a quiet machine before fixing.

Directions, for the agent to choose from with evidence: take a clean file's blob from the worktree's Git index
(`git ls-files --stage` with its stat data, trusted as Git trusts it) and read only the files that differ; yield to
the event loop inside the base's parse loop. Keep `--fresh`'s verification: a task changing during verification is
still refused.

Tests: count file calls rather than time, as the association tests in tests/backlog-state.test.mjs do. A failure
mode: a worktree whose Git index cannot be read falls back to reading its files, and says nothing is fresh that was
not read.
