# CH-MV9F0FMRN54S validation evidence

Manual dispatch #3, based on merged commit `97484d349611ebaaf99f730cc9d005195d7f02ec` (PR #390).
Only this task is implemented. All timestamps are UTC on 2026-10-16.

## Readiness and scope

The dispatched worktree started clean at the required base. The installed copy also contains `97484d3`
and the full-suite slot. The live batch scan returned no claims or errors; no open PR or second worktree
claimed this task. The capacity check returned fit with normal memory pressure and load 2.92 on eight cores.
Its existing git-maintenance advisory was retained; no other checkout or installed runtime was changed.
Yolo rules authorize branch publication and auto-merge. No infrastructure, ruleset or runner registration changes.

S1 remains satisfied by [the recorded critique](../SOCRATES-S1.md), snapshot
`17721129b9658df2604035a001fdb9ef29171865b2e7dc0166d22a499575a891`.
The implementation preserves the reviewed platform-evidence design and does not reopen a design gate.
Main run `38868056274` was successful on the base (created 07:34:14, ci-ok completed 07:34:33), using the
pre-split tree-equal path. Its full-platform evidence comes from PR #390's merged head `df1b74a`.

## Implementation and decisions

Changed `.github/workflows/test.yml`, `chain/base-verdict.mjs`, their two test files, `docs/BATCH.md`,
AGENTS.md and this task's backlog record. The static-safety test itself is unchanged.

- PRs run the two Ubuntu shards, with zsh and ShellCheck installed on both.
- Separate macOS runs retain the full suite, acceptance checks and isolated performance budgets on every
  non-backlog main push, including tree-equal pushes, and every merge group.
- ci-ok enforces exactly the selected path and event-specific macOS requirement.
- Platform proof requires an explicit successful macOS job. A tree-equal main run combines its successful
  macOS and ci-ok with the identical merged head's newest green Ubuntu run. Missing, cancelled or unreadable
  evidence stays unknown, running main stays pending with its bound, and failed main stays red.
- Only successful backlog lint allows a first-parent walk. Neither a Linux-only aggregate nor an ancestor
  without runs can masquerade as complete evidence. Legacy runs proving both platforms retain reuse.

Agent decision (2026-10-16, yolo): Use successful job evidence rather than a rollout timestamp to distinguish
platform coverage. Why: historical workflow reruns remain valid and Linux-only aggregates are ambiguous.
Alternatives: rollout-date detection (rejected: reruns can execute old workflows); trusting ci-ok alone
(rejected: modern PRs carry no macOS proof).

Rollback must restore the macOS job's PR eligibility and the aggregate's PR macOS requirement together.
The reversal measure and bounded base-red response are documented in BATCH.md. Historical savings estimates
are not new measurements; this task alone cannot establish the later S2 throughput decision.

## Validation ledger

- Before implementation: base-verdict regressions failed as expected (3 failed, 24 passed), reproducing
  Linux-only proof and missing-ancestor false greens. Workflow regressions failed as expected (5 failed,
  14 passed), identifying the missing separate macOS path, aggregate inputs and retained checks.
- The aggregator harness executes 3,072 event/scope/result combinations plus failed scope and malformed
  inputs. It caught an intermediate shell AND-list condition mistake; standalone assertions fixed it.
- Pure reader fixtures cover tree fallback, legacy evidence, matching trees, first-parent inheritance,
  pending bounds, failure, cancellation and missing/unreadable evidence. Injectable gh/git fixtures exercise
  the same outcomes through gather and CLI exit codes, including skipped macOS job responses.
- Extracted scope, tree-equal and ci-ok scripts passed `shellcheck -S warning` (exit 0).
- An initial documentation-link check correctly failed while this evidence file had not yet been written;
  the file now exists. Final documentation/static checks are recorded below.

Final targeted, full-suite and review results are recorded below. Remote PR and main-run timings
belong in the PR body after they complete, avoiding an extra CI run solely to record its own result.

Lesson: none. Platform trust is enforced by regression tests; stable operating rules belong in documentation.

## Final targeted validation and review

| Check | Result | Duration |
|---|---|---|
| AC1/AC2: `node --test tests/ci-workflow.test.mjs` | 19 passed, zero failures | 16.389 s |
| AC3: required grep command | Exit 0 | — |
| AC5: `node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs` | 47 passed, zero failures | 16.311 s |
| `node --test tests/operator-docs.test.mjs tests/static-safety.test.mjs` | 26 passed, zero failures/skips; zsh parsed | 2.027 s |
| `node --test tests/scan.test.mjs tests/review-inventory.test.mjs` | 3 passed, zero failures | 17.893 s |
| `node ops/backlog_cli.mjs lint` | Exit 0 | — |
| Independent read-only implementation review | No findings; reviewer reran base-verdict, 28/28 passed | — |

Base proof was also verified directly: PR #390 run `38867025786` succeeded on Ubuntu shards 1 and 2,
macOS and ci-ok. macOS completed 07:31:29 and ci-ok completed 07:33:40, before that PR merged at 07:34:11.

## First full-suite validation

Implementation revision: `bce05bdf527f3c47b483cfdfa068e9fe7e80e0f9`. The initial closure commit changed only
criterion status, task archival and this evidence. Hosted CI subsequently exposed the portability issue below.

- Installed `orbit load run --priority side -- npm test`: exit 0; **2,294 passed, zero failures,
  cancellations or skips**. One full local attempt, no retry.
- Invocation 07:52:07.870; slot acquisition 07:52:08.300; completion 08:03:23.809.
  Invocation-to-acquisition 0.430 s, no queue wait reported. Command wall time **675.937 s**;
  Node suite duration **675.150 s**. Priority was side; installed revision remained `97484d3`.
- The suite held the shared slot throughout. No other test commands were launched alongside it.
- AC1–AC5 are marked; the task is archived DONE in this PR. Post-submit macOS must still be checked
  after merge before dependent work starts, particularly while the installed reader remains pre-split.

This is one observation, not enough to settle savings, throughput or the later S2 decision.
No successor task was started and no installed-copy update was run.

## Hosted attempt 1 and required portability fix

PR #391 run `38871265822` selected the correct Ubuntu-only gate. Scope passed; backlog, tree-equal and
macOS were skipped. Shard 1 passed in 534 s. Shard 2 failed in 750 s; ci-ok failed, blocking auto-merge.
The Linux setup step succeeded on both shards (104 s and 106 s).

The only failing test was `preview ages survive a vanishing worktree` in `tests/ops-worktrees.test.mjs`.
Installing zsh activates runtime tests previously skipped on Ubuntu. `_wt_times` read file timestamps using
BSD-only `stat -f %m`; GNU stat did not return an mtime, yielding `-` for an existing index. This is a platform
compatibility failure, not a flake; no blind rerun was attempted.

A controlled test forcing external stat failure reproduced the same missing edited age on macOS (exit 1).
The necessary fix uses zsh's built-in zstat, already used by `_orbit_stale`, for the index and dirty file
mtimes. It preserves silent failures and unknown ages when files disappear. No assertion was weakened.
Changed paths additionally include `ops/agents.zsh` and `tests/ops-worktrees.test.mjs`.

- `node --test tests/ops-worktrees.test.mjs`: 31/31 passed, 33.591 s, including the controlled regression.
- `zsh -n ops/agents.zsh`: exit 0.
- Independent read-only review of the portability fix: no findings.
- A fresh full side-slot suite is required for this changed implementation; results follow below.

## Final revision validation after the portability fix

- Implementation revision `e273051f27edbcb53d6b5e14e67456f3f8c7d072`.
- `node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs tests/static-safety.test.mjs`:
  53/53 passed, 16.289 s, including shellcheck and every zsh parse.
- Installed `orbit load run --priority side -- npm test`: exit 0, **2,295 passed, zero failures,
  cancellations or skips**. Invocation 08:21:33.878; slot acquisition 08:21:34.312; completion 08:32:40.157.
  Invocation-to-acquisition 0.434 s, no queue wait. Wall **666.278 s**; Node **665.499 s**.
- Two full local runs total, each once on its implementation revision; the second was required by the
  production portability change. Both used side priority and ran without competing local tests.
- First fix-up round pushed after this validation. Hosted results and final main macOS proof are recorded
  in PR #391; the earlier failed attempt remains part of the evidence, not discarded as noise.
