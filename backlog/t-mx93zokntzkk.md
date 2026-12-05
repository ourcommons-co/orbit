---
id: T-MX93ZOKNTZKK
title: Read base tasks and task history through an internal backlog symlink
type: BF
status: TODO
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
