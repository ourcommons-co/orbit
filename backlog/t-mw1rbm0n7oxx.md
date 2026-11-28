---
id: T-MW1RBM0N7OXX
title: Stop REFRESH offering a BLOCKED row whose reason waits on something other than its dependencies
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
tags: [concurrency]
points: 2
depends_on: [T-MVZSK9Q8E0YG]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A BLOCKED row whose dependencies are all DONE and whose non-empty `blocked_reason` names none of them lands in `unjudged`, not `unblockable`; a null reason, or one naming a dependency id, stays `unblockable`. tests/backlog-refresh-blocked-reason.test.mjs, which this task creates, fails on the parent commit and passes after the fix."
    check:
      command: "node --test tests/backlog-refresh-blocked-reason.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: fixture, ref: tests/backlog-refresh.test.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_refresh.mjs, ac: [AC1] }
    - { kind: path, ref: tests/backlog-refresh-blocked-reason.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/backlog_refresh.mjs, tests/backlog-refresh-blocked-reason.test.mjs, docs/OPS-MENU.md, changelog.d/t-mw1rbm0n7oxx.md]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
---

REFRESH offers a row for unblocking on dependencies alone. `piles` (ops/backlog_refresh.mjs:92) puts a BLOCKED row with every dependency DONE in `unblockable` without reading `blocked_reason`, and every row starts selected. Today's one hit is wrong: T-MVG44YQFNNVZ has its dependency done but its reason waits for a future CI run with a specific trace. Fix this now, before the schema work in T-MW1RBO3DWZX6.

Rule: an empty `blocked_reason`, or one naming at least one of the row's dependency ids, stays `unblockable`. A non-empty reason naming none of them goes to `unjudged` with a reason, listed and never picked. Err towards unjudged. Depends on T-MVZSK9Q8E0YG because it changes the same file.

Checked at 43cd7f01 (2026-11-27): `piles` is at ops/backlog_refresh.mjs line 91 and its BLOCKED branch never reads `blocked_reason`. The live case still stands: T-MVG44YQFNNVZ is BLOCKED, its one dependency is DONE, and its reason waits for a CI run. The dependency T-MVZSK9Q8E0YG is DONE (#1242), so this task is free; the edge stays as history. The new test file builds rows as tests/backlog-refresh.test.mjs does (`row()` and `ledgerOf()`). docs/OPS-MENU.md's REFRESH passage says which BLOCKED rows are offered, and changelog.d/t-mw1rbm0n7oxx.md says what the next `orbit update` changes; both are created or edited here. The check fails today because the test file does not exist. It is the plain `node --test tests/<file>.test.mjs` form on purpose: with low consequence and plain write paths, that keeps the task inside the Router's small-fix contract (`offlineSmallTask`, lib/router/characterization.mjs).

Tests that prove it: tests/backlog-refresh-blocked-reason.test.mjs calling `piles` over hand-built rows in `list --json` shape: the CI-run wait above; a null reason; a reason naming the dependency; a dependency not yet DONE.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): Do not choose among automating REFRESH's piles. "The fact that its piling up says to me its not being run frequently enough, or maybe its not the right solution at all. The answer may well be that there is a better way to accomplish what REFRESH does." Examine git + PR as currently structured; "Speed vs reliability may not be mutually exclusive." Considered: both piles opt-in, unblock only, notify only.
