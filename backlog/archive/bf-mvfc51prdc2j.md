---
id: BF-MVFC51PRDC2J
title: "ops-backlog 'view writes nothing' failed once on hosted Ubuntu: the fixture tree digest changed"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The cause is found and named before any fix: which path under the fixture tree changed, and what changed it. The assertion first reports the changed paths (added, removed, content or mtime changed) instead of two digests, so a future failure names them. If the change is a read-only git operation refreshing the index (racily clean entries), or another test's leftover process touching the temp tree, a deterministic regression reproduces it (red before) and the fix removes the write or the leak; widening what the digest ignores is acceptable only for a path the view provably does not write and with the reason recorded. The test still proves the view writes nothing."
    check:
      command: node --test tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 9, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 609, cycle_minutes: 20, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while landing CH-MVF6ODMFXRV3 (PR #438). Hosted run **39263466039**, attempt 1, Ubuntu shard 3 (job
118097556871, the first run on the refreshed partition, tested merge with main at 0beb97b): `tests/ops-backlog.test.mjs:1144`,
"view writes nothing: the data path calls only read-only backlog queries and leaves the fixture tree unchanged",
failed at its last digest assertion ("the fixture tree is unchanged (files, contents and mtimes)": c491fd28... against
ac1219f1...). Every earlier assertion in the test passed, including that only read-only CLI queries ran. A re-run of
the failed job (attempt 2) passed. Locally (macOS) the test passed 20/20 alone and in three full suites the same
evening; no recorded suite shows it failing before.

`treeDigest` (tests/ops-backlog.test.mjs, about line 1074) hashes every file under the fixture's main checkout,
`.git/` included, with mtimes. The view's own `git status` calls use `--no-optional-locks` (ops/agents.zsh), so a
status refresh of `.git/index` is not the obvious cause; other git reads on the path, or a process from an earlier
test file on the same shard, are candidates. The refresh moved this file to shard 3 beside different neighbours.

## Tests that prove it

- The digest assertion reports changed paths, not only digests.
- A regression for the confirmed cause, red before and green after.

## Progress (2026-10-19, not closed)

The diagnostic half of AC1 is in this branch's pull request: `treeState`/`treeChanges` replace `treeDigest`, so the
assertion lists each added, removed or changed path (mtime and content hash) instead of two digests, and a file
that vanishes mid-walk (a transient lock) is recorded rather than failing the walk. A self-test covers the helper.

Ruled out so far, not yet the cause:
- The view writes only to its cache directory: every write in ops/backlog_view.mjs targets `--cache` or the count
  file, and its only child is the stubbed backlog CLI, which logs outside the fixture tree.
- Git leaving background changes in `.git` after setup returns (detached auto-maintenance, git 2.47+): a scratch
  reproduction of the fixture's commands found no change in 10 rounds on macOS (git 2.50.1). Not tried on Linux
  (git 2.55.0 on the runner): no local container runtime was running.

Next: wait for the next hosted failure, which will now name the path, or reproduce on Linux. The fix and AC1 stay
open until the cause is named.

## Unit 9 investigation (2026-10-23)

Hypothesis before implementation: a fixture setup commit or fetch starts Git 2.55's detached automatic
maintenance, and the first snapshot includes its transient `.git/objects/maintenance.lock`; maintenance
then removes the lock while the read-only view runs. Git 2.55's `builtin/gc.c:maintenance_run_tasks` takes
that lock before detaching and checking background-task thresholds. Confirmation requires a Linux
reproduction naming the changed path and tracing its writer; a clean trace or a different changed path
refutes this hypothesis. The original failed job's checkout log confirms Git 2.55.0.

Confirmed on Linux arm64 with Node 22.23.3 and Git 2.55.0 built from its release tarball: the unchanged named
test fails at the tree assertion with `.git/objects/maintenance.lock: removed`. A diagnostic LD_PRELOAD
interposer delayed only removal of `/objects/maintenance.lock` by 500 ms to hold the scheduler window open;
it did not create or edit the lock. strace showed setup's `git maintenance run --auto --quiet --detach`
creating the lock, the first snapshot reading it, and the detached maintenance child removing it. In the
recorded trace those events were 05:29:50.177, 05:29:50.658 and 05:29:50.687 UTC. This is a controlled
reproduction of the reported failure; the original digest-only log cannot identify its historical path.
An unmodified fixture/live-scan loop passed 100/100 on the same Linux Git build, and the full file passed
58/58 on macOS Git 2.50.1. The scheduling delay is diagnostic only; it will not become a runtime dependency.

The deterministic regression traces real Git processes during fixture setup and rejects an automatic
maintenance launch, so it catches the source of the race without depending on host speed. The intended fix
is to disable automatic maintenance before any fixture commit or fetch, matching `tests/helpers/project.mjs`.
The tree assertion will continue to include every file under `.git`, with contents and mtimes.

Validation after the fix:
- The Trace2 regression fails before the fix with four real automatic-maintenance launches; it passes after.
- The unchanged `view writes nothing` assertion also passes on Linux Git 2.55.0 under the same 500 ms
  delayed-unlink interposer and strace. The fixed trace contains no maintenance child or maintenance lock.
- `env -u ORBIT_MAIN node --test tests/ops-backlog.test.mjs tests/backlog-lint.test.mjs tests/scan.test.mjs`:
  62/62 pass on macOS. Linux's full ops-backlog file: 56 pass, three existing fzf-dependent skips.
- `node ops/backlog_cli.mjs lint` passes. No local full suite was run; suite-green remains conditional on
  the final pull request head's CI.
- Sibling search found the same prevention already in `tests/helpers/project.mjs` (commit 1e7073e) and
  `tests/ops-memory-view.test.mjs`. This unit changes only this fixture; no production reader is changed
  and no snapshot path is excluded.
