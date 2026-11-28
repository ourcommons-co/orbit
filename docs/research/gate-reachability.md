# Is the five-minute PR gate reachable?

Study for RS-MVEMUCQO4FEG, 2026-10-20, on the configuration after EN-MVEUZHA0NGL4 (#431), CH-MVEUZHEKMQSH (#429) and
the timing refresh CH-MVF6ODMFXRV3 (#438, partition `post-F-timings-39255978401`). Data:
[gate-reachability.json](gate-reachability.json), collected from the GitHub Actions API and the jobs' `CI_TIMING` rows.

**Answer: not in the current configuration, in either macOS placement.** In three ordinary pull request runs `ci-ok`
came 427 to 444 s after the run was created on first attempts (427 s was red; #440's flaky retry brought its green
`ci-ok` to 897 s), and macOS finished last every time, by 24 to 92 s. With macOS off the pull request path, the
slowest Ubuntu shard would still bound `ci-ok` at about 350 to 406 s. By estimate only, a fourth Ubuntu shard with
macOS moved after merge might reach it at the better end; A3 alone cannot, and A4's effect is unknown until measured.
After a cross-model review (After review, below), the recommendation on the gate's wording changed: CI is now faster
than the local full suite, so the study recommends qualifying the release gate EN-MV9GSKJYWB8L on what its goal
depends on rather than holding it on five minutes (Decisions for the operator).

The runs are #440 (39268647848), #441 (39272705714) and #442 (39275670375): the first three ordinary full-suite pull
request runs after all three changes landed. None was run to measure. #438's own run (39263466039) used the same
partition before it landed and is cited only as context. In the JSON, `pr` is null on every run, attempt 2 of #440
repeats attempt 1's jobs under new ids, and skipped jobs carry negative `whole_s`; none of that reaches the tables.

## After review (2026-10-20)

A read-only critique on a different model ([gate-reachability.critique-fable.md](gate-reachability.critique-fable.md),
dispositions in [gate-reachability.dispositions.md](gate-reachability.dispositions.md)) confirmed the headline on a
larger sample and corrected the rest. Verified before acting:

- **Seven ordinary runs, not three.** Every first-attempt ordinary run on this partition since #440, through
  39334954226, reached `ci-ok` in 410 to 656 s. macOS bounded six of the seven; Ubuntu shard 1 bounded the seventh
  (39334954226: shard 1 ended 22:33:08, macOS 22:32:56). All seven are in the data file:

  | Run | PR | First attempt, run created to `ci-ok` (s) | Last test job | Lead (s) |
  |---|---|---|---|---|
  | 39268647848 | #440 | 427 (red; 897 with its retry) | macOS | 45 over Ubuntu 2 |
  | 39272705714 | #441 | 444 | macOS | 92 over Ubuntu 3 |
  | 39275670375 | #442 | 430 | macOS | 24 over Ubuntu 1 |
  | 39280507122 | #443 | 656 (stalled) | macOS | 71 over Ubuntu 1 |
  | 39287904042 | #444 | 417 | macOS | 13 over Ubuntu 1 |
  | 39290696206 | #445 | 453 | macOS | 41 over Ubuntu 1 |
  | 39334954226 | #446 | 410 | Ubuntu 1 | 12 over macOS |
- **Shard 1 is the designed Ubuntu bound.** It alone runs the named scan, adopt, propagation, acceptance and budget
  steps (`if: matrix.shard == 1`), 57 to 124 s outside its functional step against 20 to 31 s on shards 2 and 3,
  while the partition gives it an equal functional share. Its functional selection also ran tests/scan.test.mjs and
  tests/propagation.test.mjs a second time (#441), and macOS runs scan, adopt and propagation twice.
- **A4 is an assumption, not a projection,** and its precondition holds for a different reason than the task gave:
  the two hosted flakes so far came under serial execution, while A4 would put two process-heavy files on 2 vCPUs.
- **Flakes cost more than any lever:** 2 flaky reds in the 10 ordinary runs on this partition through #448 (0 in the
  15 before it, by the reviewer's count), about 1.9 minutes per PR expected, so the flake fixes come first. The eight
  runs since #440 (#441 to #448) passed first time, so A4's ten-run counter stands at 8.
- **A stall happened.** #443's run (39280507122): scope's last step ended 15:46:42 and the job closed 15:50:29, so
  every test job started 227 s late and `ci-ok` came at 656 s. A stall here means a job created more than 60 s after
  its needs completed, or `ci-ok` over 1.5 times the median: one in the ten ordinary runs through #448.
- **The local suite now outruns nothing.** Tonight's local full suites took 532 to 555 s at side priority; ordinary
  `ci-ok` took 410 to 453 s. CI already reports a failure sooner than the local run, which is the premise
  EN-MV9GSKJYWB8L gave for keeping the local run while the hosted gate was ten minutes.

Minted from it: CH-MVFUHYDFAKQ8 (run scan, adopt and propagation once per job), CH-MVFUHYHNNFCR (weight shard 1's
overhead in the partition), CH-MVFUHYQ30XDT (split tests/program.test.mjs), CH-MVFUHYUBL1CI (print macOS's
parallelism) and RS-MVFUHYLZKKV2 (measure A4 on one unmerged run; owned by the operator, since it is a run made to
measure).

## Measured floor

Seconds; one observation each, on shared hosted runners. "Functional" is the job's functional-suite step; "whole" is
the job from start to end. Ubuntu runs at `parallelism` 2 (printed by each shard's `CI_SHARD` line).

| Run (PR), attempt | Ubuntu 1 functional / whole | Ubuntu 2 | Ubuntu 3 | macOS functional / whole | Run created to `ci-ok` |
|---|---|---|---|---|---|
| 39268647848 (#440), 1 | 271 / 331 (red, flaky) | 331 / 354 | 216 / 254 | 352 / 396 | 427 (red) |
| 39268647848 (#440), 2 | 325 / 443 (re-run) | | | | 897 with the retry |
| 39272705714 (#441), 1 | 263 / 326 | 276 / 305 | 303 / 328 | 377 / 418 | 444 |
| 39275670375 (#442), 1 | 315 / 380 | 325 / 348 | 302 / 327 | 357 / 402 | 430 |

Longest files per job (seconds, from `CI_TIMING`; the leaders are stable across the runs, the fourth and fifth places vary):

| Job | Longest files |
|---|---|
| Ubuntu 1 | ops-ui 73.6–84.1, ops-tooling 35.6–46.1, ci-workflow 24.2–31.3, ops-load 22.8–27.1 |
| Ubuntu 2 | program 90.7–113.5, ops-tokens 48.1–48.4, backlog-cli 22.4–27.9, program-check 18.1–24.7 |
| Ubuntu 3 | chain-isolation 49.4–66.5, run 41.9–57.4, design-map 27.6–40.5, ops-brainstorm 14.8–23.2 |
| macOS | program 142.4–156.4, ops-ui 107.1–110.3, ops-tooling 73.7–79.2, chain-isolation 65.2–69.4, run 67.4–76.5 |

- **Ubuntu runs one file at a time.** Each shard's per-file sum equals its functional step within 2 to 4 s
  (268 against 271, 328 against 331, 299 against 302), which confirms the reading the task asked to check: Node's
  default concurrency on the 2-vCPU runner is one file.
- **macOS overlaps files.** Its per-file sum is 1,189 to 1,266 s against a functional step of 352 to 377 s. The
  per-file times include contention, so the ratio (about 3.4) is not a core count.
- **Overheads.** Test jobs start 17 to 23 s after the run is created (scope takes 11 to 14 s). Ubuntu jobs spend 23 to
  65 s outside the functional step (118 s on the re-run), but not evenly: shards 2 and 3 spend 23 to 38 s (npm ci and
  the apt install), and shard 1 alone runs the scan, adopt, propagation, acceptance and budget steps, 60 to 65 s here
  and up to 124 s later (After review). macOS spends 41 to 45 s. `ci-ok` ends 6 to 8 s after the last test job on first attempts (9 s after #440's re-run).
- **The predicted balance did not hold.** The refresh predicted 284.7 s per Ubuntu shard; the shards measured 216 to
  331 s, with the heaviest shard changing between runs. The same shard's functional step varied by 52 to 87 s
  between runs (shard 3: 216 against 303 s). Within one run the shards differed by up to 115 s (#440), and shard 2's
  variation is mostly one file, program.test (90.7 to 113.5 s), so both runner speed and the partition matter.

## What bounds ci-ok

| Run | Last test job to finish | Lead over the next | Without macOS, `ci-ok` would end near |
|---|---|---|---|
| 39268647848, attempt 1 | macOS (ended 419 s) | 45 s over Ubuntu 2 | 380 s |
| 39272705714 | macOS (437 s) | 92 s over Ubuntu 3 | 351 s |
| 39275670375 | macOS (424 s) | 24 s over Ubuntu 1 | 406 s |

macOS bounds `ci-ok` on each of these three runs, and on six of the seven ordinary runs on this partition (After
review). Its whole job (396 to 418 s) exceeds five minutes by itself. Removing it from the
pull request path would leave the slowest Ubuntu shard in charge, at about 350 to 406 s.

For `ci-ok` at or under 300 s, the last test job must end by about 293 s after the run is created, so it may take
about 273 s from its own start. That means a functional step of about 210 to 250 s on Ubuntu (given 23 to 65 s of
other steps) and about 230 s on macOS. Today Ubuntu shards take 216 to 331 s and macOS 352 to 377 s.

**A flaky retry costs more than any option below saves.** #440's single flaky retry turned 427 s into 897 s. Of the
four ordinary runs on this partition, counting #438's own, two needed one retry each (BF-MVFC51PRDC2J,
BF-MVFD49CS3MT6); of the three after #438 landed, one did.

## Projections

Estimates, labelled as such: arithmetic on the runs above, with their spread, not measurements.

- **A3, narrow `tests/chain-isolation.test.mjs`'s duplicated isolation coverage.** Upper bound: the whole file.
  - Ubuntu: 49.4 to 66.5 s on shard 3. The three runs' serial totals were 810, 834 and 931 s; without the file and
    perfectly rebalanced, that is about 254 to 288 s per shard (estimate). That is still above the 210 to 250 s
    target.
  - macOS: 65.2 to 69.4 s of per-file time. At macOS's observed per-file-to-wall ratio of about 3.4, that is about
    20 s of functional time (estimate). That leaves macOS near 332 to 357 s.
  - It cannot bring the bounding job under the gate on either platform.
- **A4, `--test-concurrency=2` on the 2-vCPU Ubuntu shards.**
  - Upper bound: functional time halves, to 108 to 166 s.
  - A 1.3 to 1.6 times speedup on two cores would give about 135 to 255 s, but that factor is assumed, not derived
    from these runs, so A4's effect is unknown until measured (RS-MVFUHYLZKKV2). Measured since: 1.50 to 1.71 over
    the three shards (A4 measured, below).
  - It does not touch macOS, which runs concurrently already.
  - The task forbids minting it until hosted CI has gone ten ordinary full runs without a flaky red, and two of the
    eight runs on this partition needed a retry. The rule stays right for a different reason than the task gave: the
    hosted flakes so far came under serial execution, and A4 would put two process-heavy files on 2 vCPUs.
- **A fourth Ubuntu shard,** for comparison only: the measured serial totals (810 to 931 s) over four perfectly
  balanced shards are about 203 to 233 s functional, and about 226 to 298 s whole per job with 23 to 65 s of other
  steps. With macOS off the pull request path, `ci-ok` would be about 250 to 330 s (estimate; start 17 to 23 s, lag 6
  to 8 s), so under five minutes only at the better end, and only if balance held, which it did not this time. Shard 3's
  functional step is bimodal on the same files (205 to 216 against 300 to 305 s), a runner-speed term these ranges
  do not model. With macOS on it, nothing changes. It costs one more runner per run.
- **macOS.** No option here moves it under 230 s functional. Only its placement, a larger macOS runner (E), or
  shortening its longest files (program 142 to 156 s, ops-ui 107 to 110 s) can.

No A3 or A4 option was minted. A3 cannot reach the gate, and A4's precondition (ten ordinary runs without a flaky
red) is not met. The review's zero-risk levers were minted instead (After review).

## A4 measured

RS-MVFUHYLZKKV2, 2026-10-20: one run made to measure, approved by the operator with the manager's plan for steps 6
and 7. Draft #485 added `--test-concurrency=2` to the Ubuntu functional step's `node --test` (tests/helpers/ci-shard.mjs,
which only the Ubuntu step runs) and dropped this study's `test-concurrency` claim check on that branch only. It ran
once, with CI idle and outside any program, and was closed unmerged; the CI evidence collector excludes its branch.
The run is 39433878931 (head ed649bc), on the partition CH-MVGKI0G4ST0U refreshed (#482). It is compared with the two
ordinary runs on the same partition: #482's final head (39429333411) and #483 (39431934408).

| Job | Functional s, ordinary | Functional s, A4 | Speedup | Whole s, ordinary | Whole s, A4 |
|---|---|---|---|---|---|
| Ubuntu shard 1 | 278, 216 | 143 | 1.51 to 1.94 | 378, 276 | 212 |
| Ubuntu shard 2 | 362, 326 | 174 | 1.87 to 2.08 | 388, 347 | 204 |
| Ubuntu shard 3 | 286, 266 | 223 | 1.19 to 1.28 | 310, 286 | 248 |
| Ubuntu, three shards summed | 926, 808 | 540 | 1.50 to 1.71 | | |
| macOS (unchanged) | 297, 309 | 333 | | 304, 318 | 343 |

- **Nothing failed only under concurrency.** Each shard ran the same tests with the same skips as #483's run (771,
  984 and 830 tests; 3, 16 and 0 skipped; 0 failed), and every file's `CI_TIMING` row reports success. One run cannot
  show the flake rate under concurrency; the hosted flakes so far (BF-MVFC51PRDC2J, BF-MVFD49CS3MT6) came under
  serial execution.
- **The 2-vCPU runner is CPU-bound for the process-heavy files, not for the rest.** Every shard printed
  `parallelism: 2`, so Node's default ran one file at a time. Under two at a time, shard 2's per-file seconds summed
  the same as #483's (319 against 323 s: its files wait rather than compute, and the wall time halved), while shard 3's
  rose from 264 to 440 s (tests/program.test.mjs 48 to 95 s, tests/run.test.mjs 45 to 84 s) and shard 1's from 214 to
  283 s. Two process-heavy files sharing two cores each run about 1.7 to 1.9 times slower, which is where shard 3's
  small gain comes from. The partition balances serial seconds, so under concurrency shard 3 ends last; balanced on
  concurrent seconds the three shards would take about 180 s functional each (540 s over three, an estimate).
- **The measured factor replaces the assumed 1.3 to 1.6:** 1.50 to 1.71 over the three shards' functional time, 1.19
  to 2.08 per shard. The slowest Ubuntu job fell from 347 to 388 s whole to 248 s.
- **macOS now bounds `ci-ok` by a wide margin.** The run was created 13:50:22Z; the Ubuntu shards ended at 220, 228 and
  265 s, macOS at 362 s and `ci-ok` at 369 s, the same as the ordinary runs' 368 and 413 s. A4 alone does not move
  `ci-ok` while macOS runs on pull requests.
- **Whether A4 could reach the gate.** The restated gate (EN-MV9GSKJYWB8L's decision line: p50 at most 8 minutes, p90
  at most 12) is met without it. For the five-minute target, A4 makes Ubuntu fit: without macOS on the pull request
  path, this run's `ci-ok` would have ended near 272 s (265 s plus the observed 7 s lag), one observation. With macOS
  on it, five minutes also needs macOS's whole job under about 273 s, against 304 to 343 s now; that is decision 1
  (placement) or a macOS lever (E-macOS, or shortening tests/program.test.mjs and tests/ops-ui.test.mjs there).
- **For decision 2 (E):** E-Ubuntu was the alternative to A4 if the 2-vCPU runner proved CPU-bound. It is, for some
  files, but after A4 Ubuntu has about 100 s of headroom under macOS, so a 4-vCPU Ubuntu runner would not move
  `ci-ok`. A fourth Ubuntu shard is in the same position.

A4's ten-run precondition now reads as met on the collector's evidence: no flaky red in the ten ordinary runs before
program 2026-10-20-2 or in its seven (report-ci-levers.md). Nothing is minted for A4 here; the ten-run rule governs
minting it, and it saves no `ci-ok` time while macOS bounds the run.

## Publications by cause

| PR | Publications | Causes |
|---|---|---|
| #440 | 1 run, 2 attempts | one flaky retry (BF-MVFD49CS3MT6) |
| #441 | 1 | none |
| #442 | 1 | none |
| #438 (context) | 2 runs, the second with 2 attempts | one evidence correction (task record), one flaky retry (BF-MVFC51PRDC2J) |

No hosted fix round, main integration or provenance rejection occurred in these PRs. Since #440, a change to a task file that a suite test names runs the matrix rather
than counting as backlog-only.

## Main-side reuse failed on four merges on 2026-10-19

Main's push after a merge should reuse the PR's verified run (`reuse-verified`, about 30 s) instead of running the
matrix. After the three shards landed it did for #436 (run 39257049600), #437 (39262593071) and #442 (39276932326),
among others, but not for #433 (39247864961), #438 (39266214910), #440 (39271137764) or #441 (39274031680). Each of
those ran the full matrix, about 7 minutes, and each scope log prints the same reason:
`{"proven":false,"reason":"proof exceeds transport limit","fallback":"matrix"}` (#435's run was not read: the API
returned errors). The scope step drops a proof above 110,000 bytes, because Linux limits one environment string to
128 KiB, and the proof embeds the raw facts it judged (`raw: f`: runs, every attempt's jobs and steps, artifact
pages). Which part pushes it over was not measured: #441 had one run and one attempt and still failed, while #437
and #442 had the same three-shard shape and passed. BF-MVFEMGJCLAEA is to find that out first.

Update (2026-10-20, BF-MVFEMGJCLAEA): measured on #441's merge, the proof was valid and 110,535 bytes, 109,258 of
them raw facts (the GitHub run object five times, about 12.9 KB each, and job steps 25.9 KB). The limit now applies
only to the compact proof that travels (1,312 bytes for that merge), and the raw facts are printed in the scope
job's log.

That costs main seven minutes of matrix that changes nothing, and a following unit's green-base gate waits on it.
It is also the first evidence for readiness item 5 (verified reuse with main moving): reuse fails before main
moving is even tested. Minted as found work, BF-MVFEMGJCLAEA.

## Decisions for the operator

Each has a recommendation. None is decided here.

1. **macOS placement.** **Recommendation: keep macOS on pull requests for now.**
   - Moving it after merge saves 24 to 92 s per run, but leaves `ci-ok` at about 350 to 406 s, still above five
     minutes.
   - It also brings back the next unit's wait on main's macOS run (about 7.5 to 8 minutes before #400), unless the
     next unit's base gate accepts Linux green with macOS pending. It does not today: the green-base reader requires
     `test-macos` among `REQUIRED_JOBS` (chain/base-verdict.mjs), so a base with macOS pending reads pending.
     Accepting it would change that reader, which is a trust decision of its own.
   - Main-side reuse now works (#444's and #445's main runs took 31 and 30 s), so moving macOS after merge would turn
     that 30 s run into about seven minutes on every merge, as long as `REQUIRED_JOBS` demands `test-macos`.
   - Revisit only if the base gate is to accept Linux green with macOS pending, and even then shard 1 can bound.
2. **Larger hosted runners (E).** **Recommendation: no purchase yet.**
   - Decide after two measurements: E-Ubuntu (4 vCPU) is the alternative to A4 if RS-MVFUHYLZKKV2 shows the 2-vCPU
     runner CPU-bound; E-macOS only if CH-MVFUHYUBL1CI's printed core count and concurrency show macOS is not
     simply concurrency-limited (CPU saturation itself would need a further measurement) and macOS on pull requests
     under five minutes is insisted on.
3. **The gate's wording.** **Recommendation (changed after review): keep five minutes as the compound path's target,
   but qualify EN-MV9GSKJYWB8L on what its goal depends on.**
   - (a) First-attempt `ci-ok` p50 under the local full suite's time, at most 8 minutes over ten ordinary runs: met
     on the seven so far (410 to 453 s in six of seven; 656 s in the stalled one).
   - (b) At most one flaky red in ten consecutive ordinary runs: not met yet. The last ten (#438, #440 to #448) hold
     two, #438's and #440's; one more clean run leaves one in the window, which meets it, and two more leave none.
   - (c) No stall over 60 s on a dependency edge in those ten runs: not met (one, #443's).
   - (d) Linux and macOS evidence before merge: met.
   - The 1.35 attempts-per-PR reversal rule stays the quality guard.
   - Why: holding the gate on five minutes keeps the local full suite (9 to 15 minutes, the largest term in a
     change's wall time) in every change's path for a CI difference of about two minutes, reachable only by moving
     macOS, which decision 1 advises against. The restated gate makes the flake fixes and the stall definition the
     critical path, which they already are.
   - The earlier recommendation (keep the wording and stay not ready) remains the alternative. The operator set the
     number on 2026-10-15, so this is the operator's call.
   - **Decided 2026-10-20** with the operator's approval of the manager's plan for steps 6 and 7, with two changes from
     the design review: (a) adds p90 at most 12 minutes, and (c) becomes "every run reaches a `ci-ok` verdict within 20
     minutes, each dependency-edge delay over 60 s recorded and classified", because at the observed 1-in-8 GitHub-side
     rate ten stall-free runs in a row happen about 26 % of the time whatever the work does. The wording of record is
     EN-MV9GSKJYWB8L's decision line; the release itself stays the operator's.
4. **Option B (affected tests on the pull request, full suite in a merge queue).** **Recommendation: stays
   deferred.** A merge queue is not enabled, and the measured floor gives no new reason for it.

## Measurement tooling

The data file was collected with two scratch scripts, kept beside this study so the figures can be regenerated:
[gate-reachability.collect.mjs](gate-reachability.collect.mjs) (per job and attempt: functional and whole seconds,
`CI_TIMING` rows, run created to `ci-ok`; `node docs/research/gate-reachability.collect.mjs <out.json> <run id>...`)
and [gate-reachability.timeline.mjs](gate-reachability.timeline.mjs) (each job's start and end after run creation,
the last finisher and its lead). Both read the Actions API through `gh` and take the repository from
`GITHUB_REPOSITORY` or `gh repo view`. The tested collector
[`tests/helpers/ci-evidence.mjs`](../../tests/helpers/ci-evidence.mjs) now prints the restated gate's ten most
recent ordinary PR runs: `node tests/helpers/ci-evidence.mjs --last 10` (add `--json`, `--repo owner/name` or
repeat `--exclude '<measurement branch glob>'`). It gives first-attempt verdict p50/p90, last finisher and lead,
attempts, flaky reds, platform evidence and dependency-edge delays, plus job-close delays: the recorded fixture
from 39280507122 proves scope's 227 s close stall, which its dependency edge misses. It also fetches each selected
PR's complete publication history outside the ten-run window. Those histories support the 1.35 rule's separate
ten-accepted-unit cohort; the raw selected-PR ratio does not apply that rule. Definitions and caveats are beside
the suite timing advisory in [BATCH.md](../BATCH.md).

## Repository claim checks

Each claim above about the workflow or runner, paired with the check that finds it. The snapshot-source check
reads the revision introduced by #438: this study's measurements describe that historical partition, while later
timing refreshes replace the live snapshot. T-MW4MLJPKIKXI has since moved macOS off pull requests, so the two placement
checks read today's placement.

```sh
grep -n 'Buffer.byteLength(out) <= 110000' chain/base-verdict.mjs                                  # the proof transport limit
grep -n 'raw: f' chain/base-verdict.mjs                                                              # the proof embeds its raw facts
grep -n "export const REQUIRED_JOBS = .*'test-macos'" chain/base-verdict.mjs                      # the base gate requires macOS
grep -q "scan for project-specific names and secrets" .github/workflows/test.yml && grep -c 'if: matrix.shard == 1' .github/workflows/test.yml  # shard 1 alone runs the named steps
node --test --test-name-pattern='suite steps cover every file' tests/ci-workflow.test.mjs          # Ubuntu named steps plus the filtered functional shards cover the glob exactly once
grep -qF -- '--test-reporter-destination=stdout tests/*.test.mjs' .github/workflows/test.yml && node --test --test-name-pattern='suite steps cover every file' tests/ci-workflow.test.mjs  # macOS runs the whole glob once, with no named acceptance steps
grep -n 'needs: \[scope, backlog, prescreen, test, test-macos-subset, test-macos-full\]' .github/workflows/test.yml   # ci-ok waits on macOS
grep -n "MACOS_ON_PR: 'false'" .github/workflows/test.yml                                          # macOS off pull requests
grep -n 'vars.CI_MACOS_RUNNER' .github/workflows/test.yml                                          # the macOS runner
grep -n 'name: Ubuntu functional shard' .github/workflows/test.yml                                  # the functional step measured
grep -n 'name: macOS functional suite' .github/workflows/test.yml                                   # its macOS counterpart
grep -nF 'parallelism: availableParallelism()' tests/helpers/ci-shard.mjs                          # the printed parallelism
! grep -n 'test-concurrency' .github/workflows/test.yml package.json tests/helpers/ci-shard.mjs     # Node's default concurrency
git show 42d0c515d4776c1d5e2ea79e8486ea1bf39b365e:tests/fixtures/ci-timings.json | grep -o '"run_id": 39255978401'  # the study's historical refreshed partition (#438)
```
