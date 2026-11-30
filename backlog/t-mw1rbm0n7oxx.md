---
id: T-MW1RBM0N7OXX
title: Stop REFRESH offering a BLOCKED row whose reason waits on something other than its dependencies
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
tags: [concurrency]
points: 2
depends_on: [T-MVZSK9Q8E0YG]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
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

## Root-cause hypothesis

Reproduced on the parent commit (2d9fe96) before any fix:
`node --test tests/backlog-refresh-blocked-reason.test.mjs` failed R1 and R2 — a BLOCKED row with a DONE
dependency and a reason naming no dependency came back in `unblockable` (actual `[{ id: 'T-MVG44YQFNNVZ', title: ... }]`,
expected `[]`; R2 the same for T-OTHERWAIT001). R3 (null, empty, or dependency-naming reason) and R4 (a dependency not
yet DONE) already passed, as they pin unchanged behaviour.

Hypothesis: `piles` (ops/backlog_refresh.mjs, the BLOCKED branch) decides a row is unblockable from dependency edges
alone and never reads `blocked_reason`, so a row whose reason waits on something else (a CI run, a decision) is still
offered. Confirming evidence: hand-built rows with every dependency DONE and a reason naming none of them land in
`unblockable`, and no read of `blocked_reason` existed in the function. Refuted if a row with a dependency-naming
reason landed anywhere but `unblockable`.

## Cause

Confirmed: the BLOCKED branch judged only `depends_on`. The fix reads `blocked_reason` for a row it would otherwise
offer: a non-empty reason naming none of its dependency ids (matched as a whole id, not a longer id's prefix) adds
`REASON.waitsElsewhere` and the row lands in `unjudged`, listed and never picked; an empty reason, or one naming a
dependency, stays `unblockable`. A row already unjudged for a dependency it cannot find keeps its dependency reason
alone. Fixture rows in tests/backlog-refresh.test.mjs now name their dependency, so they still exercise `unblockable`
and the summary reason rather than the new one. The regression stays in
tests/backlog-refresh-blocked-reason.test.mjs.

## Agent decisions

Agent decision (2026-12-01, yolo): match a reason's dependency ids as whole ids (letters, digits and dashes bound them), not by raw substring. Why: the rule errs towards unjudged, and a longer id that merely contains a dependency id as a prefix should not count as naming it. Alternatives: plain `reason.includes(id)` (rejected: a prefix match would wrongly keep a row unblockable); treat every non-empty reason as unjudged (rejected: the task keeps a reason naming its dependency unblockable, and that is a genuine dependency wait).

Agent decision (2026-12-01, yolo): judge the reason only when every dependency is found, leaving a row that is unjudged for a missing dependency with that reason alone. Why: the row is already unjudged and never picked, and the dependency reason is the more specific one. Alternatives: always append both reasons (rejected: rewrites the existing unjudged reason list for a row nothing selects); check the reason first and drop the dependency reason (rejected: loses the evidence of which dependency cannot be found).

Agent decision (2026-12-01, yolo): align the two fixture rows in tests/backlog-refresh.test.mjs by naming their dependency, instead of expecting the new reason there. Why: those tests pin `unblockable` and the summary reason, and the new file owns the reason cases. Alternatives: assert the added reason in those two tests (rejected: duplicates the new file's coverage and blurs each test's purpose); delete the rows (rejected: loses the archived-DONE dependency coverage).

## Handover (2026-12-01, run d91e)

The fix is complete in the worktree but unlanded: this session's sandbox cannot write the worktree's git directory
(`~/orbit-dev/.git/worktrees/feat-t-mw1rbm0n7oxx-stop-refresh-offering-a-blocked-row-whos`: `git add`
fails EPERM on `index.lock`) or reach the network, so no commit, push or pull request was possible. The changes sit
uncommitted in that worktree:

- ops/backlog_refresh.mjs (AC1): `piles` reads `blocked_reason` for a BLOCKED row whose dependencies are all found.
- tests/backlog-refresh-blocked-reason.test.mjs (AC1, new): R1 the CI-run wait, R2 a reason naming another task,
  R3 null/empty/dependency-naming reasons, R4 a dependency not yet DONE. Fails on the parent commit (R1, R2),
  passes after the fix.
- tests/backlog-refresh.test.mjs: two fixture reasons now name their dependency.
- docs/OPS-MENU.md: the REFRESH passage and the pinned-behaviour bullet.
- changelog.d/t-mw1rbm0n7oxx.md (new): the next `orbit update` note.
- This task file: the cause above and AC1 marked done.

To land it from an ordinary shell in that worktree (the route line drops the operator hand-off; keep it if the
operator wants to review first):

```sh
node ops/backlog_cli.mjs route T-MW1RBM0N7OXX --undo
node ops/backlog_cli.mjs done T-MW1RBM0N7OXX
git add -A && git commit -m "Stop REFRESH offering a BLOCKED row whose reason waits elsewhere (T-MW1RBM0N7OXX)"
git push -u origin feat/t-mw1rbm0n7oxx-stop-refresh-offering-a-blocked-row-whos
gh pr create --fill && gh pr merge <n> --auto --merge --delete-branch
```

Name the final head's `ci-ok` run in the pull request body (AC2), with the Agent decisions above and a
`## CI attempts` section for every run. Locally, AC1's check passes
(`node --test tests/backlog-refresh-blocked-reason.test.mjs`, 4/4), as do the pure backlog-refresh unit tests and
tests/static-safety.test.mjs, tests/review-inventory.test.mjs, tests/operator-docs.test.mjs,
tests/env-isolation.test.mjs and tests/no-clock-coordination.test.mjs. The command-level REFRESH tests cannot run
in this sandbox (zsh here-document and `/tmp` writes are refused, `ps` is EPERM); they fail identically with and
without the fix here, and CI runs them.
