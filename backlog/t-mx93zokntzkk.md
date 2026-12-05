---
id: T-MX93ZOKNTZKK
title: Read base tasks and task history through an internal backlog symlink
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With backlog.dir a committed relative symlink to a tracked internal task folder, lane status reads the base's task ids and statuses, and the backlog CLI's task history, archive landings and status landings find the target's commits; an escaping link is still refused.
    check:
      command: "grep -rq 'history through a backlog symlink' tests && node --test tests/orbit-status.test.mjs tests/ops-tooling.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  effects:
    writes: [ops/lane_status.mjs, ops/backlog_cli.mjs, tests/orbit-status.test.mjs, tests/ops-tooling.test.mjs]
  inputs:
    - { kind: path, ref: ops/lane_status.mjs }
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: plugin/lib/paths.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_cli.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.595657, session: db65b86a-c8f0-4221-a029-6b52401a075e, usage: { input: 116, cache_creation: 113514, cache_read: 5315506, output: 31199 }, context_pct: 12.8 }
---

The sibling search for BF-MWYVSJLQ6701 found read-side Git queries that still name the configured lexical
`backlog.dir`. When that folder is a committed symlink to an internal folder, Git stores `backlog` as one symlink
entry and records every task under the target, so these queries silently see no tasks:

- `ops/lane_status.mjs:63` `baseTasks` runs `git grep ... origin/<base> -- <backlog.dir>`. A tree's symlink entry is
  not descended, so lane status reads no base tasks.
- `ops/backlog_cli.mjs:1072` `taskHistoryPaths` and `:1137` `reportHistories` build literal pathspecs from
  `relative(b.root, b.dir)` (the alias). `taskHistory` (the routing ledger's mint points) and the report histories
  find no commits.
- `ops/backlog_cli.mjs:1313` `archiveLandings` and `:1347` `statusLandings` log `-- b.rel` (the alias), so the
  landing dates are missing.

The writers were fixed in BF-MWXCPRALNLO3 (seedling landing) and BF-MWYVSJLQ6701 (REFRESH). There, each Git-facing
path is `relative(top, resolvePath(containedPath(root, path)))`. Mint confinement is BF-MWYVSJEY95ZA.
This is static source evidence: reproduce each reader on a scratch repository before fixing it. A reader that
already works is dropped from the fix, with the evidence recorded here.

## Tests that prove it

Add a named `history through a backlog symlink` regression. Use a scratch repository with a committed relative
symlink to a tracked internal task folder, with one task created, closed and archived over several commits. Run it
on the parent and record the failure. Assert that the base task ids and statuses, the task's mint points from its
first revision, and the archive and status landing dates are the same as for an equivalent plain folder. Also cover
an escaping link that is refused, not read.

## Reproduction (2026-12-05)

`node --test --test-name-pattern='history through a backlog symlink' tests/ops-tooling.test.mjs` on the parent's
readers (only `baseTasks` exported so the test can call it) fails. Through `backlog -> docs/tasks`, against the
same commits in a plain `backlog/` folder: lane status's base read is `[]` (plain: T-FIXTURE00001 DONE,
T-FIXTURE00002 TODO); the routing ledger's `points_mint` and landing PR are null (plain: 2 and #6); the actuals report
finds no mint or close commit (plain: minted 2026-11-02, closed 2026-11-04); `archiveLandings` and `statusLandings`
are empty (plain: both #6 on 2026-11-05). With an escaping link, `baseTasks` resolved with no error ("Missing
expected rejection"): it read the symlink entry as an empty folder. No reader already worked, so none is dropped.

## Cause

Hypothesis: each reader hands Git the configured lexical folder (`backlog.dir`, `b.rel`, or `relative(b.root, b.dir)`),
which Git's trees hold as one symlink blob; Git neither descends it in a tree (`git grep <rev>`, `<rev>:<path>`) nor
matches it as a prefix of the target's paths in history (`git log -- backlog`), so every query is empty. It would be
refuted if the readers stayed empty with the target's path. Confirmed: `ops/lane_status.mjs` `baseTasks` (git grep
on `project.backlog.dir`), `ops/backlog_cli.mjs` `taskHistoryPaths`/`reportHistories` (`relative(b.root, b.dir)`) and
`archiveLandings`/`statusLandings` (`b.rel`) all read the target once given
`relative(resolvePath(root), resolvePath(containedPath(root, dir)))`, the BF-MWYVSJLQ6701 rule.

Fix: `baseTasks` and a new `gitFolder(b)` in the backlog CLI name the folder by its resolved target, through
`containedPath` so an escaping link throws instead of reading nothing. The landing maps report Git's paths, so
`gitFolder` also maps them back under the configured folder, the name `readTasks` gives a task (`r.file`, which
the routing ledger looks up). With a plain folder the target and the alias are the same path and nothing changes.

Agent decision (2026-12-05, yolo): lane status resolves the link through the main checkout's filesystem, not by reading the symlink blob in the base's tree. Why: it is the rule the writers already use (BF-MWYVSJLQ6701, BF-MWXCPRALNLO3) and the main checkout tracks the base. Alternatives: read the link target from `origin/<base>:<dir>` with git cat-file (rejected: a second resolver for nested or chained links that the writers do not share); export a shared helper into plugin/lib/paths.mjs (rejected: wider change than the four readers need).

## Found work (not minted: outside this drain's initiative)

Other read-side Git queries still name the lexical folder: the lint's base diff, untracked list and prior-decision
grep (`ops/backlog_cli.mjs` around line 363-382), `ops/acceptance_evidence.mjs:368` (`-- ${b.rel}/`) and the
`backlogDir()` pathspecs in `ops/stranded_tasks.mjs`.
