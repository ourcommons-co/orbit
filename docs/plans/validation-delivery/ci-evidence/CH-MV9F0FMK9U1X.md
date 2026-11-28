# CH-MV9F0FMK9U1X validation evidence

Configuration: manual dispatch #2, full Ubuntu and macOS PR matrix, before the macOS split.
Only CH-MV9F0FMK9U1X is implemented. All times below are UTC on 2026-10-16.

## Readiness and design

- Base and installed revision: `bde1de64687f402a9d63e6c04e402412f60c7c61`, PR #389, with
  EN-MV9FDO59O055 archived DONE. The worktree started clean at the current `origin/main`.
- Live ownership scan at 07:05:51 found this task held only by its dispatched worktree/session,
  no batch claim or batch read error, and no open PR. No conflicting worker was active.
- The installed `orbit` exposed `load run`; a side-priority Node probe exited 0.
  The capacity check returned `fit` (normal memory pressure, load 3.42 on eight cores).
  Its advisory about automatic Git maintenance was retained; no main-checkout setting was changed.
- Main run `38862621182` at the base revision passed scope, both Ubuntu shards, macOS, and `ci-ok`.
  Matrix intervals were 06:41:31–06:51:58 and 06:41:31–06:52:26 on Ubuntu,
  and 06:41:33–06:49:00 on macOS. `ci-ok` completed at 06:52:31.
- Live branch rules require `ci-ok`. No rule, runner registration, infrastructure or installed code changed.
- S1 remains satisfied by [the recorded critique and dispositions](../SOCRATES-S1.md), snapshot
  `17721129b9658df2604035a001fdb9ef29171865b2e7dc0166d22a499575a891`.
  Implementation preserves that design: PRs still test both platforms and only an identical merged-head
  tree permits the full-matrix skip. No material design change requires reopening S1.

## Implementation and decisions

Changed workflow scope and its three-path aggregate, the base-verdict reader, their behavioral tests,
and `docs/BATCH.md`. Scope passes its two computed tree IDs to a single print step; the reader stops
gathering first parents after a tree-equal run so unrelated ancestor/API failures cannot mask valid
merged-head evidence. Historical and custom matrix checks retain their previous semantics.

The rollback switch is the scope assignment `tree_equal=true`; removing that assignment restores the
matrix on non-backlog pushes without changing the required check. The next task must narrow reuse when
PRs stop testing macOS. Historical cost projections are not new measurements.

## Validation ledger

| Check | Result | Duration |
|---|---|---|
| New fixtures against the old implementation | Expected red: 12 failed, 29 passed; false matrix attribution and missing workflow path reproduced | 1.941 s |
| Both targeted files after implementation | 41 passed, 0 failed | 6.833 s |
| AC1: `node --test tests/ci-workflow.test.mjs` | 18 passed, 0 failed | 6.601 s |
| AC2: `node --test tests/base-verdict.test.mjs` | 23 passed, 0 failed | 0.389 s |
| AC3: required grep checks | Exit 0; both documentation sections also reviewed | — |
| Extracted scope, tree-equal and ci-ok scripts: `shellcheck -S warning` | Exit 0 | — |
| Independent read-only implementation review | No findings; independently reran 41 targeted tests successfully | — |

The aggregate fixture exercises all 256 combinations of the two boolean scope outputs and three job
results, plus failed/cancelled/skipped scope and malformed outputs. Scratch Git repositories exercise
unchanged-base and moved-base merges, backlog precedence, single-parent commits, PRs and merge groups.
The reader fixtures include missing/unreadable/pending/red/cancelled/lint-only merged-head evidence,
newest-run precedence, unequal trees and a green first parent that must not be reused.

The first fast scan failed because an untracked raw test failure log inside the checkout contained
absolute home paths from stack traces. Raw logs were moved outside the checkout; no assertion or scan
rule was relaxed. The corrected checks and final suite are recorded below; remote attempts are recorded in the PR body after CI completes.

Lesson: none. The safety invariant is captured in behavioral tests and the stable rules in documentation.

## Final local validation

Implementation revision: `fb1efe0a35fef4562292756fda4ca74e77be80a7`. The later closure commit only records
criterion status, task archival and this evidence; it changes no implementation or tests.

- Corrected `node --test tests/scan.test.mjs tests/review-inventory.test.mjs`: 3/3 passed, 18.292 s.
- `node ops/backlog_cli.mjs lint`: exit 0, 315 task files.
- `orbit load run --priority side -- npm test`, using the installed command: exit 0,
  **2,288 tests passed, zero failed/cancelled/skipped**. One full local attempt; no retry.
- Invocation: 07:11:53.839; slot acquisition: 07:11:54.268; completion: 07:23:02.200.
  Invocation-to-acquisition: 0.429 s, with no queue wait message. Total command wall time: **668.359 s**;
  Node's reported suite duration: **667.574 s**. Installed revision remained `bde1de6`.
- The suite ran alone in the shared slot. Read-only review/preparation overlapped the local wait;
  no other tests or implementation work ran alongside it. The two last active files were
  `program-check.test.mjs` and `program.test.mjs`; their child processes continued progressing.
- AC1–AC4 are marked and the task is archived DONE in this PR. Remote PR checks must still prove both
  Ubuntu shards and macOS before merge. Final PR and first-main-run timings belong in the PR body,
  avoiding an extra CI round solely to append a run's own result to its tested tree.

This is one implementation observation, not a savings or throughput sample sufficient to settle S2.
No successor task was started, and the installed copy was not updated by this session.
