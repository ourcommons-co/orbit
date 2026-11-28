---
id: T-MWQ5YKXK3JBU
title: Decide whether main push runs proven by a green pull request tree can be skipped or reduced
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/ci-push-skip-decision.md has an Options section that weighs, for class 3 of docs/research/ci-push-retest.md, letting the tree path accept a pull request run's three Ubuntu shards without test-macos when the tip's workflow places no macOS on pull requests or landings, and, for class 4, at least two reduced push runs (for example only the files the pre-screen did not select, or a sample) against keeping the full matrix; each option with the minutes it saves from the measured week, the red push runs it would have missed (4 of the 55 class-4 runs caught a red shard) and the backstop that stays. Its substance is reviewed in the pull request; the check proves the structure."
    check:
      command: "f=docs/research/ci-push-skip-decision.md; test -f $f && grep -q '^## Options' $f && grep -q '^## Decision' $f && grep -q 'ci-push-retest.md' $f && grep -q 'test-macos' $f && grep -q 'backstop' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the Decision section says whether such a push run is skipped, reduced or kept, names the full-suite backstop that stays and says which of those backstops actually ran in the measured week (the note found no land/** or merge-group runs, and the scheduled run is the full suite on macOS only), and names the implementation task minted in this pull request if any change is chosen. This task changes no workflow, script or setting."
    check:
      command: "grep -q '^## Decision' docs/research/ci-push-skip-decision.md && grep -q 'land/' docs/research/ci-push-skip-decision.md && grep -q 'merge group' docs/research/ci-push-skip-decision.md && git diff --quiet origin/main...HEAD -- .github/ chain/ ops/"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a20aae-3634-7180-acb1-0f80e8df329b, usage: { input: 89964, cache_read: 1920256, output: 17199 }, context_pct: 24 }
---

docs/research/ci-push-retest.md (CH-MWQ2Y13VI04Z) measured the 124 push runs of `test.yml` on `main` from
2026-11-13 to 2026-11-19. Classes 3 and 4 were 5,058 of 7,498 push-run Linux minutes (67.5%), above the quarter
that warrants this decision:

- **Class 3, 13 runs, 954 minutes.** A green pull request run had passed all three Ubuntu shards on the very tree the
  push tested, and the proof refused with `test-macos: missing execution`: `judgeProof` asks the tree path for every
  job in `REQUIRED_JOBS` (`chain/base-verdict.mjs`), and Orbit's pull requests run no macOS. The exact-commit path
  already reads `MACOS_ON_LANDING` through `macosRequired` and `MAIN_MACOS_JOBS`; the tree path does not. No class-3
  push run failed.
- **Class 4, 55 runs, 4,104 minutes.** The only green pull request run passed on the pre-screen, which selected a
  median 23 of about 343 test files. The push matrix is the backstop for the rest, and 4 of these 55 caught a red
  shard.

Decide whether such a push run can be skipped or reduced, and which backstop stays. The task text proposed the full
suite on `land/**` pushes, merge groups and the schedule; in the measured week there were no `land/**` or merge-group
runs (`landing.authority` is `agents`, no merge queue is enabled), and the schedule runs the full suite on macOS
only (`test-macos-full`), not on Linux. Weigh the minutes (about $30 a week at $0.006 per Linux minute) against the
reds the matrix caught and the push run's wall-clock, which the green-base gate waits on. Class 2 (main moved before
the merge, 2,115 minutes) is out of scope: its merge tree was never tested. Read docs/research/orbit-ci-reduction.md
first; its replay of red runs on `main` against the pre-screen is the prior evidence for class 4.

Whether to act is Orbit's call: the decision record recommends and records the choice; any workflow change is a
separate implementation task minted in this pull request.

The agent decides and records it; nothing here waits on the operator. Take the reds and the pre-screen's file lists from
docs/research/ci-push-retest.json's run ids and those runs' job logs (`gh api`, read-only), and a file's minutes from
tests/fixtures/ci-timings.json; where a log is gone or a figure cannot be had, write that it is unmeasured and why.

Agent decision (2026-11-23, yolo): AC2 compares with the merge base (`origin/main...HEAD`). Why: the two-dot form fails as soon as main moves under the branch, whatever this task changed. Alternatives: keep two dots and merge main first (rejected: fails again on the next landing); drop the check (rejected: it proves no workflow or script changed).

## Tests that prove it

- A grep for each claim the decision makes about the code (`REQUIRED_JOBS`, `MACOS_ON_LANDING`, the `test` job's
  condition), paired with a grep of the code, in tests/operator-docs.test.mjs beside the ci-push-retest test.
- docs/README.md indexes the decision record.

## Outcome

Decision recorded in [ci-push-skip-decision.md](../docs/research/ci-push-skip-decision.md), with extracted job-log
and timing evidence in its JSON companion. Choose full-Ubuntu identical-tree reuse for class 3; keep the full
Linux push matrix for class 4, class 2 and unreadable evidence. Separate implementation: BF-MWTVSZRV9P0Q.
No runtime, workflow or setting changes in this task. Closure is proposed conditional on final-head CI.

Agent decision (2026-11-24, yolo): reduce class 3 to verified full-Ubuntu tree reuse and keep class 4's full push matrix. Why: class 3 duplicates 927 billed matrix minutes on already-tested identical trees, while class 4's matrix caught four final shard-red runs outside PR selection and has no scheduled Linux replacement. Alternatives: keep both matrices (rejected: retains duplicate full-tree work and a 28-minute median push wait); run only the pre-screen complement (rejected: about 518 projected billed minutes saved does not justify a new executed-file proof protocol); sample or skip class 4 (rejected: loses observed red signals without an active complete Linux backstop).
