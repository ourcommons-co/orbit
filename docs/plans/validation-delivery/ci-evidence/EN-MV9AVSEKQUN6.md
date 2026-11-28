# EN-MV9AVSEKQUN6 implementation and validation evidence

Manual dispatch #4; base `82291d9105afe6b2c8428c163c81e627e0c1fe0c` (PR #391).
Only this task is implemented. Times below are UTC on 2026-10-16.

## Readiness and design

At 10:58, the live task was TODO, its predecessor DONE, the shared main batch scan
returned no claims or errors, no implementation PR was open, and only the dispatched
worktree named this task. HEAD and fetched origin/main both contained #391.
Main run `38875867314`
completed successfully: `test-macos` 08:46:08–08:53:21, `ci-ok` 08:53:26.
Merged head run `38874460593`
proved both Ubuntu shards and ci-ok; macOS was skipped there. The installed reader's
verdict was not used as complete proof. Capacity was fit (normal memory, load 2.66/8 cores).
Yolo rules authorize publication and auto-merge; no installed update or next dispatch.

S1 remains satisfied by [the recorded critique](../SOCRATES-S1.md), snapshot
`17721129b9658df2604035a001fdb9ef29171865b2e7dc0166d22a499575a891`.
This implementation preserves that design and the predecessor's platform trust rules.

## Implementation plan

Use the existing pure judge and injectable gather runner; no workflow changes.
The specification is the task's AC1–AC3 and [the work package](PLAN.md).

- [x] Add failing pure, gather and scratch-repository CLI regression cases in
  `tests/base-verdict.test.mjs`: backlog diff, current-tip lint, all platform outcomes,
  legacy complete-matrix reuse, and lint-only ancestor traversal.
- [x] In `chain/base-verdict.mjs`, gather NUL-delimited paths with renames disabled.
  Only nonempty backlog-only diffs qualify. Lint a disposable clone at the pinned tip
  using the reader's trusted backlog CLI, with inherited ORBIT/Git environment removed.
  Keep lint result revision-bound. Never lint the caller's dirty working tree.
- [x] Reuse complete merged-head evidence, or combine successful Linux head evidence
  with successful macOS in the current commit's completed successful main run.
  Preserve newest-run failures and unreadability, bounded first-parent traversal,
  and existing exact-tree semantics. Include evidence run IDs and diff path count.
- [x] Document `tree-backlog` in `docs/BATCH.md` and the module comment; run targeted
  checks, mark AC1/AC2, independently review the change, then run the final suite
  through installed `orbit load run --priority side -- npm test`.
- [ ] Record measurements, mark AC3 and close the task, commit explicit paths,
  publish and auto-merge under existing yolo authority; observe required main macOS.

Review focus: unreadable/empty diff, renames out of backlog, dirty local files versus
the pinned tip, failed lint, and unresolved macOS through multiple lint-only ancestors.
Modern Linux-only PRs cannot erase the mandatory macOS wait. Historical complete
matrix evidence remains reusable. No new infrastructure or platform exemptions.

## Measurements

Readiness/setup started around 10:57. Fresh-worktree dependency setup (`npm ci`)
succeeded in 0.59 s after initial read-only Node commands reported missing `yaml`.
No implementation or test retry is represented by that setup failure.
Implementation, test timings and CI results will be recorded below.

Lesson: none.

At 11:04, targeted tests passed 48/48 in 8.073 s. Controlled pre-change failures:
4 pure reuse assertions (37/41 passed), 4 collection/CLI assertions (41/45 passed),
and the missing-tip/missing-PR no-CI regression (47/48 passed). Fixture construction
needed two corrections: include its configured backlog CLI file and use base `main`.
No production assertions were relaxed. AC1 and AC2 were marked after their checks.
The first scan caught repository-specific URLs in this evidence file; they were
replaced with run IDs, retaining the links in the PR handoff instead.

Independent read-only review returned no blocking findings; the reviewer separately
ran all 48 targeted tests successfully. Full-suite and hosted outcomes remain to be
verified. Fast checks and backlog lint passed after the URL correction. AC2's exact
grep command passed. No material design changes or new found-work tasks were needed.

## Final implementation validation

Implementation revision: `3ca754a829bfc9c5d05e53ccea5c521554928e5b`.
Installed slot revision: `82291d9105afe6b2c8428c163c81e627e0c1fe0c`.
Both attempts used installed `orbit load run --priority side -- npm test`, ordinary
file concurrency and unchanged code/environment. No local tests overlapped either suite.

| Attempt | Invoked | Slot acquired | Completed | Wall seconds | Node seconds | Result |
|---|---|---|---|---:|---:|---|
| 1 | 11:06:15.577 | 11:06:16.017 | 11:16:49.309 | 633.732 | 632.962 | 2314/2315; one probe timing failure |
| 2 | 11:17:37.664 | 11:17:38.094 | 11:29:02.971 | 685.308 | 684.539 | 2315/2315; exit 0 |

Invocation-to-slot time was 0.440 s and 0.430 s; neither reported queue waiting.
No cancellations or skips. There was one unchanged full-suite retry, no fixture fix.
The failed assertion was `tests/ops-program-watch.test.mjs:877`: probe CLI 123.322 ms
minus bare Node 66.051 ms = 57.271 ms, above the unchanged 50 ms bound. This is the
already-tracked T-MV9BHCOQA6VR area. Its isolated case passed 1/1 in 2.386 s after the
first suite ended; it also passed in the second full concurrent suite. This establishes
intermittence, not a root cause or a fix. The existing task remains open; no duplicate
found-work task was minted and no unrelated runtime/test code changed.

AC1: 48/48 targeted tests, exit 0. AC2: the specified grep command, exit 0.
AC3: second final-implementation full suite, exit 0. Independent review had no blocking
findings. The closure commit changes only criterion status, task archival and this
measurement record; it does not change the tested implementation or tests.

All criterion marks and task closure travel in this PR. Hosted run timings, publication,
merge revision and required post-submit macOS evidence will be recorded in the PR
handoff so recording results does not itself trigger another implementation CI run.
This one manual task is not a qualification program or proof of the later S2 release gate.
No human intervention wait occurred after dispatch. No installed update or next dispatch.
