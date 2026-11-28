---
id: T-MVQBS29NWSAF
title: Report batch runs-root read failures instead of returning empty claims
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: [T-MVQAHVHW8QZ9]
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: When the batch runs root is a regular file, readBatchRuns and scanBatchClaims report the unexpected directory-read failure with its root identity instead of successful empty claims. A missing root remains empty. The named regression fails on the parent and passes after the fix.
    check:
      command: "grep -q 'batch claims report runs-root read failures' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: REFRESH refuses summary and explicit picks when the runs-root read fails, emits the root diagnostic and no writable piles, and leaves backlog files, refresh worktrees and publication untouched. Healthy and missing roots and launch.lock retain existing behavior.
    check:
      command: "grep -q 'REFRESH refuses unreadable batch roots' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head ci-ok passes with its run id, head SHA and result recorded in the PR body.
    check: { command: npm test, expected_exit: 0 }
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 7, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 815, cost_usd: 5.78, cycle_minutes: 41, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found during T-MVQAHVHW8QZ9's sibling review. `ops/batch_claims.mjs:44-45` catches
every readdirSync failure and returns no runs and no errors. A scratch probe with
a regular file as the runs root returned `{"claims":{},"errors":{}}`, hiding
ENOTDIR as absence. REFRESH's new error check cannot refuse errors the reader never
reports. Backlog/archive and relevant git-log searches found no duplicate.
T-MVQAHVHW8QZ9 must land first because it consumes the errors this task will expose.

## Tests that prove it

Add `batch claims report runs-root read failures` in tests/ops-backlog.test.mjs:
use a scratch file as CHAIN_RUNS_DIR for deterministic ENOTDIR across platforms,
and a nonexistent path for ENOENT. Assert the former reports its root and cause,
while the latter has no claims or errors. Extend project(t) in
tests/backlog-refresh.test.mjs with `REFRESH refuses unreadable batch roots` for
summary and --pick --yes, no piles, no changed backlog, no worktree and no gh calls.
All writes belong in temporary HOME/scratch roots. Record the parent failure first.

## Hypothesis to confirm

The blanket root-read catch conflates absence with failed enumeration. Confirm
with the named regressions, consult the routed design map, then preserve ENOENT's
empty contract while exposing other errors. Inspect all readBatchRuns and
scanBatchClaims consumers and retain launch.lock's sentinel exclusion. Do not
change program start-time admission or program reservation semantics. Related
T-MVQBS23CM2DU owns BACKLOG's handling of already-reported batch errors.

## Reproduction and root cause

Before any runtime change, commit a3ec02b2 added `T-MVQBS29NWSAF: batch claims report runs-root read failures`
(tests/ops-backlog.test.mjs) and `T-MVQBS29NWSAF: REFRESH refuses unreadable batch roots`
(tests/backlog-refresh.test.mjs), each with a regular file as the runs root. On that commit both failed:
`readBatchRuns` returned no errors (`[]` against the expected root key), REFRESH `--summary` exited 0 printing
closable and unblockable piles, and `--pick ... --yes` cut `chore/refresh-<date>` and ran T-CLOSEME00001's check
before failing somewhere unrelated.

Hypothesis confirmed: `ops/batch_claims.mjs:46`'s bare `catch` returned `{runs: [], errors: {}}` for every
`readdirSync` failure, so ENOTDIR (or EACCES) read as an absent root, and every consumer's error check had nothing
to refuse. Fix: only ENOENT stays empty; any other failure is named in `errors` under the resolved root path (an
absolute path, which no run id, a directory entry name, can equal), as `runs root unreadable: <cause>`, the
pattern `ops/program_claims.mjs:53` already uses for the programs dir. Every consumer already refuses on a reported
error: REFRESH and BACKLOG's guard (`batch holds unavailable: …`), `recordOutsideDispatch` and memory swap. The
`launch.lock` exclusion is unchanged. Program start's own direct `readdirSync` in chain/program-claims.mjs still
throws first, so start-time admission is unchanged (comment updated only).

## Agent decisions

Agent decision (2026-10-28, yolo): report the root failure in `readBatchRuns`'s existing `errors` map, keyed by the resolved root path. Why: every consumer already refuses on that map, so none can keep reading the failure as absence; it matches ops/program_claims.mjs's root handling. Alternatives: a separate `root` field on the result (rejected: each of the five callers would need to learn it, and one that did not would keep the bug); throwing from `readBatchRuns` (rejected: BACKLOG's live collector must still publish worktree facts, per T-MVQBS23CM2DU, and a throw would change every caller's contract).
Agent decision (2026-10-28, yolo): prefix the message `runs root unreadable:` and keep the consumers' `run <id>:` labels. Why: the consumers' labels stay untouched and the prefix keeps the root failure from reading as one broken run. Alternatives: relabel the root in each consumer's formatter (rejected: four formatters changed for wording only); the bare `e.message` (rejected: reads as a run named by a path).
Agent decision (2026-10-28, yolo): record found work without minting it. Why: the plan's `authorisation.mint: none` is narrower than the run's recorded yolo grant, and authorisation.md says a plan's narrower term wins. Alternatives: mint through a program mint slot (rejected: the plan withholds mint); leave the finds out (rejected: the brief keeps every discovery in `found` and the cursor).
