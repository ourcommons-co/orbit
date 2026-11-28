---
id: T-MWGBNFVZNXAA
title: Cut a version when the full macOS suite passed in an earlier run, and recover a tip whose push run timed out
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A commit whose full macOS suite passed in an earlier scheduled or requested run, and whose newest such run skipped `test-macos-full` because scope found that earlier pass, is judged on the earlier run's `test-macos-full`: with a green push `ci-ok` the version is cut, and with a failed push `ci-ok` the reason is `its push run's ci-ok is failure`, never `the full macOS suite did not run on this commit`. A commit on which no run passed the full macOS suite still gets that reason. The test 'a later full run that skipped macOS is judged on the run that passed it' in tests/orbit-versions.test.mjs proves the three and fails on the code before the fix."
    check:
      command: "grep -q 'a later full run that skipped macOS is judged on the run that passed it' tests/orbit-versions.test.mjs && node --test tests/orbit-versions.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "When main's tip has no version, a full run passed the full macOS suite on it, and its push run's `ci-ok` failed with every unsuccessful test job `cancelled` or `timed_out` and no job `failure`, the watch requests one re-run of that push run's failed jobs and records that it did; it never requests a second for the same push run, and a push run with a job that failed its tests gets none. `report` and `orbit status` then say `no version since push run <id> on <sha> timed out in <job>` in place of silence. The tests 'a tip whose push run timed out gets one re-run of its failed jobs' and 'a push run with a failed test is never re-run' in tests/orbit-versions.test.mjs prove it against a stubbed `gh`, and the first fails on the code before the fix."
    check:
      command: "grep -q 'a tip whose push run timed out gets one re-run of its failed jobs' tests/orbit-versions.test.mjs && grep -q 'a push run with a failed test is never re-run' tests/orbit-versions.test.mjs && node --test tests/orbit-versions.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: "A full run that finishes green while its commit's push run is still going is cut once that push run passes, with nobody re-running anything: after the push run's `ci-ok` is success and the tip still has no version, the watch (which each finished main push run already ticks) makes the version step run again for that full run, once, and records that it did; it does nothing while the push run is still going, when it failed (AC2's case), when the tip moved or is tagged, or a second time for the same full run. The first cut's reason says the push run has not finished, in place of `its push run's ci-ok is unreadable`, which stays the reason for a job list that really cannot be read; `report` says which push run the version waits for. The test 'a full run that finished before its push run is cut once the push run passes' in tests/orbit-versions.test.mjs proves it against a stubbed `gh` and fails on the code before the fix, where nothing is ever requested (`fullRunNeed` answers that the full run is green on the tip)."
    check:
      command: "grep -q 'a full run that finished before its push run is cut once the push run passes' tests/orbit-versions.test.mjs && node --test tests/orbit-versions.test.mjs"
      expected_exit: 0
      timeout_s: 300
spec:
  inputs:
    - { kind: path, ref: lib/versions.mjs }
    - { kind: path, ref: ops/version.mjs }
    - { kind: path, ref: ops/full_run_watch.mjs }
    - { kind: path, ref: .github/workflows/version.yml }
    - { kind: path, ref: .github/workflows/full-run-watch.yml }
    - { kind: path, ref: tests/orbit-versions.test.mjs }
    - { kind: doc, ref: docs/OPS-MENU.md }
  outputs:
    - { kind: interface, ref: "checksFromJobs and orbit version cut: the run that passed macOS, and a push run that has not finished", ac: [AC1, AC4] }
    - { kind: interface, ref: "the full run watch and report: one re-run of a timed-out push run, one repeat of a version step that came too early", ac: [AC2, AC4] }
  effects:
    writes: ["lib/versions.mjs", "ops/version.mjs", "ops/full_run_watch.mjs", ".github/workflows/version.yml", ".github/workflows/full-run-watch.yml", "tests/orbit-versions.test.mjs", "docs/OPS-MENU.md", "backlog/t-mwgbnfvznxaa.md"]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a206d8-c06c-7212-b405-4d64b58ce74a, usage: { input: 73532, cache_read: 1447552, output: 16327 }, context_pct: 37.6 }
---

Main went a day without a version (2026-11-13 to 2026-11-14) although the full macOS suite had passed on its tip.
Two defects, both read from the runs on commit 4c62ae4c:

- **The push run timed out.** Push run 43414581611: shards 1 and 3 passed, shard 2 ran its whole 45-minute limit
  (`timeout-minutes: 45`, .github/workflows/test.yml) and ended `cancelled`, so `ci-ok` was `failure`. The same
  suite passed on the next commit, so nothing says a test was broken. `checksFromJobs` (lib/versions.mjs, about
  line 55) rightly refuses: `its push run's ci-ok is failure`. Nothing re-ran the shard and nothing told the
  operator; `report` in ops/full_run_watch.mjs speaks only when the newest full run failed (`readHold`), and here
  both full runs were green.
- **The later full run could not cut either, and gave the wrong reason.** Scheduled run 43451875938 passed
  `test-macos-full` on the commit. The next scheduled run on the same commit, 43551370185, skipped it: test.yml's
  scope step finds "run 43451875938 already passed the full macOS suite" and prints `needed=false`.
  .github/workflows/version.yml passes `ops/version.mjs cut` only the triggering run's jobs, so the judge saw
  `test-macos-full: skipped` and answered `the full macOS suite did not run on this commit`. Once the suite has
  passed in a run whose cut was refused, no later run on that commit can ever cut it, even after the push run is
  repaired by hand.

A machine moves only to a tagged version (`orbit update`), so a day without one kept two merged fixes to the
dispatch guard off the operator's machine.

## Fix

1. **Judge macOS on the run that ran it.** When the triggering run's `test-macos-full` is `skipped`, the cut reads
   the commit's other schedule and workflow_dispatch runs of test.yml (the lookup scope already makes) and judges
   the one whose `test-macos-full` succeeded, requiring that run's own `ci-ok` too. Keep `checksFromJobs` pure: the
   workflow or `ops/version.mjs` gathers, the function judges.
2. **Recover a timed-out push run once.** In the watch, when the tip is untagged, a full run passed macOS on it and
   its push run's `ci-ok` failed only through `cancelled` or `timed_out` test jobs, request
   `gh run rerun <id> --failed` once. The re-run's completion is a `push` event, which version.yml does not act on,
   so the next watch pass or slot cuts the version through fix 1.
3. **Say it.** `readHold` and `holdReport` gain the push-run case, so `orbit status` and `report` name the run, the
   commit and the job.

## Edge cases

- A run that is still going, or one cancelled by a newer push to main, is not a timeout: the tip moved, and the
  newer tip is the one to judge.
- The re-run fails again, or fails a test this time: no further re-run; the report names it.
- The earlier macOS run and the triggering run are on different commits: never mixed; evidence is by exact commit.
- GitHub cannot be read: no cut and no re-run, with the reason, as today.

## Tests

In tests/orbit-versions.test.mjs, beside the `checksFromJobs` cases (about line 72) and the watch's stubbed-`gh`
cases: the three named tests, each run once against the parent commit to see the first of each criterion fail.
Use the two runs above as the fixture shapes, with repository identity removed.

Agent decision (2026-11-14, yolo): one automatic re-run of a timed-out push run's failed jobs, from the watch. Why: a hung shard is not a test verdict, one shard costs far less than a day without a version, and the watch already requests runs under the same token. Alternatives: only report it and leave the re-run to the operator (rejected: the operator found out a day late, from a missing version); re-run from version.yml (rejected: that workflow must never fail red or spend, and it runs only after full runs).

Agent decision (2026-11-14, yolo): no `spec:` block. Why: the outputs are two workflow-side behaviours whose surfaces I could not name from templates/capabilities.yaml without guessing. Alternatives: guess the surface ids (rejected: the skill says to leave out what cannot be stated from the code); block the mint on it (rejected: the block is optional and lint only warns).

Related, not prerequisites: T-MWAJ5WWUXXIW (done: the watch and a late schedule), T-MWCSNT3KKD0H (done: a macOS-only
flake in the full run).

## The 2026-11-23 case: the full run finished first (AC4)

A third way the cut misses, next to the two above. On commit 385205c3 the push run 45083986040 started 23:34:34Z
(2026-11-22) and a requested full run 45084151780 at 23:36:20Z. The full run passed at 23:57:53Z, the version run
45086034878 came at once and printed `no version for 385205c3...: its push run's ci-ok is unreadable`, and the push run
passed at 00:03:44Z. Nothing then cut the version: version.yml acts on schedule and workflow_dispatch runs only, the
watch ticked on the push run's end and `fullRunNeed` answered that the full run was already green on the tip. It was
fixed by hand with `gh run rerun 45086034878`, whose second attempt cut 2026.11.23-1.

`checksFromJobs` reads `ci-ok is unreadable` because the push run's `ci-ok` job has no conclusion yet, which is not the
same as a job list that cannot be read. Fixes 1 and 2 do not cover it: no later full run comes (fix 1), and nothing timed
out (fix 2). tests/orbit-versions.test.mjs pins that version.yml's own condition never acts on a push event; keep that,
and act from the watch, which already has `actions: write` and ticks after each main push run.

Agent decision (2026-11-23, yolo): add the early-full-run case and a `spec:` block here rather than mint a task. Why: it is the same cut, the same files and the same watch, and `backlog.requireSpec` now refuses an open bugfix without the block (the 2026-11-14 decision above was made while it was optional; `ci-workflow` is in the catalogue). Alternatives: a task of its own (rejected: it would write the same five files as this one); leave it to the hand re-run (rejected: a version, and so every machine, waits on someone noticing a missing tag).

## Reproduction and root-cause hypothesis (2026-11-23)

Parent: `062ea75764d47ab697e05a2813f4610dc85b421c`. Before changing runtime code,
`node --test --test-name-pattern='a later full run that skipped|a tip whose push run timed|a push run with a failed test|a full run that finished before' tests/orbit-versions.test.mjs`
failed all four named tests: AC1 reported that macOS did not run instead of the failed push gate; AC2 requested no
rerun and reported no push hold; AC4 reported no waiting push run (and the watch has no version retry path).

Hypothesis: evidence and recovery are scoped to the last full run rather than the exact commit's independent
Linux and macOS runs. `ops/version.mjs:134` passes only the triggering jobs to `checksFromJobs`,
`lib/versions.mjs:55` treats an unfinished push gate as unreadable, and `ops/full_run_watch.mjs:68,94`
returns no hold for a green full run and no action once `fullRunNeed` sees it. Confirmed if gathering an earlier
same-commit macOS pass and inspecting the push gate lets those regressions pass without permitting a tag on a
red, missing or different-commit gate; refuted if those inputs already reach the judge/watch.

## Implementation and validation

The reproduction confirms the hypothesis. `ops/version.mjs` now gathers a successful full run on the exact commit
when the trigger skipped macOS, and records that evidence run in the annotated tag. `checksFromJobs` remains pure;
it distinguishes a queued/running push from unreadable jobs. The watch reads both gates, reports push holds through
`holdReport` (also used by status), and rechecks tip, tag and gates immediately before recovery. The version workflow
names its triggering full run in `run-name`, so the watch can repeat the corresponding version step after Linux passes.

Agent decision (2026-11-23, yolo): use GitHub's run_attempt as the durable one-retry record, with the serialized watch waiting for the new attempt to appear. Why: it survives ephemeral runners and includes operator retries; missing history refuses recovery. Alternatives: a local file (rejected: each hosted runner loses it); a separate cache journal (rejected: adds another state store and a write-before-request failure window).

The watch refuses retries for running, moved or tagged tips, missing attempt history, unrelated version runs,
failed tests, non-test failures, exhausted retries and unreadable GitHub evidence. The regression suite also checks
a real scratch-origin tag after the delayed push passes and earlier-run evidence in the annotation.

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when version cuts and full run watch used separate CI runs"; "Prefer exact commit regression fixtures when combining CI evidence across runs"; "Prefer pure decisions with separate evidence gathering when judging CI runs"; "Prefer bounded retries recorded durably when recovering timed out CI runs"
- none found (project map): "what broke when version cuts and full run watch used separate CI runs"
- none found (testing-and-verification): "Prefer exact commit regression fixtures when combining CI evidence across runs"
- WELC-19-SEPARATE_PURE_LOGIC_FROM_DEPENDENCIES: applied: pure checksFromJobs/pushRunState and injected GitHub readers in the version and watch wrappers.
- AAPM-S009-DELAYED_ESCALATION_STRATEGY: applied: one recovery attempt, durable GitHub attempt history, and named push holds after exhaustion.

## Found work

Sibling search covered the version judge, watch, status caller and test.yml's macOS scope lookup. The scope lookup
at `.github/workflows/test.yml` checks an earlier successful macOS job without requiring that run's ci-ok. If that
run's own gate failed, later full runs can skip without supplying usable version evidence. This distinct failed-full-gate
case is outside this task's successful-full-run inputs and the drain's required fixes; recorded here rather than minted.

Lesson: none (the invariants are regression tests and the operating behavior is documented).
