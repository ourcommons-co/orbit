Configuration: **C3** (starts on this task's merge); installed revision **157aada4925fc9af5ba9c1f69ad964bacf9f00a1**; workflow blob **d41b1d41c63eb6244beb0c8b0fb284a80e8baa06**; local full-suite slot priority **side**.

# F2 — timing snapshot and visibility

Only the measurement inputs and output change. Selection, partition algorithm and median fallback, concurrency,
local ordering, platform placement, reuse and the shard-1 acceptance audit are unchanged. No installed-copy
update or activation checkpoint follows. The second sample belongs to runbook row #8's PR and its coordinator.

## Timing source and before figures (C2)

Source: PR #402, successful run **39014715660**, 2026-10-17,
PR head `0cee7c432fc03e5e59ce2c38a8ae0e95593e32a2`, tested merge
`dd2a3353feabdd41db47b3e14236d4cca3005ae8` (checkout log; distinct from the eventual landed merge `157aada`).
The current 105 test filenames match `157aada`. Both Ubuntu jobs' raw logs were fetched with
`gh api repos/{owner}/{repo}/actions/jobs/<id>/logs`; the run and jobs API confirm success.
All 105 `CI_TIMING` rows are successful, unique, positive, and exactly cover the current glob.
The fixture copies their millisecond values without rounding or manual edits, replacing the entire snapshot.

| Ubuntu shard / source job | Predicted s | Observed functional step s | Per-file sum s | Whole job s | Acceptance audit s |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 / 117344331903 | 327.6 | 536 | 531.8 | 603 | 4 |
| 2 / 117344331929 | 327.6 | 570 | 566.1 | 600 | — |

Shard 1 bounded `ci-ok`. Repartitioning this one sample with the unchanged algorithm predicts
548.953028628 s and 548.946289498 s. The about-17-second balancing difference is under fixed sample durations:
**it is unproven as a saving, is not guaranteed, and is not a bound**. Hosted durations and audit overhead vary.

## Reporter validation

Local Node **26.3.0**, npm **11.16.0**, macOS. Scratch packages use one passing and one assertion-failing file,
then a passing-only file. Compare the parent script (`node --test tests/*.test.mjs`) with the exact new script.
The PTY comparison uses macOS `script -q`, inherited real terminal stdin and `TERM=xterm-256color`, without
forcing colour. A child `process.stdout.isTTY` probe confirms true for PTY and false for redirected runs.

| Script | Files | Output | npm exit | Assertion detail / diff | Spec summary | Colour | CI_TIMING rows |
| --- | --- | --- | ---: | --- | --- | --- | ---: |
| Parent | pass + fail | redirected | 1 | yes | yes | no | 0 |
| Parent | pass + fail | PTY | 1 | yes | yes | yes | 0 |
| New | pass + fail | redirected | 1 | yes | yes | no | 2 |
| New | pass + fail | PTY | 1 | yes | yes | yes | 2 |
| Parent | pass only | redirected | 0 | n/a | yes | no | 0 |
| Parent | pass only | PTY | 0 | n/a | yes | yes | 0 |
| New | pass only | redirected | 0 | n/a | yes | no | 1 |
| New | pass only | PTY | 0 | n/a | yes | yes | 1 |

This reproduces the coordinator's pre-mint probe. No additional Node major was installed locally; CI's Node 22
will exercise the automated redirected scratch-package test. Both reporters write to stdout; the glob is unchanged.

## Local validation attempts

1. New shard-command and npm-script regressions against parent implementation: both failed for the expected
   missing parallelism field and old script (2 tests, 2 failures). No full suite.
2. After the minimum implementation: the same 2 tests passed. No full suite.
3. AC1 coverage check plus `node --test tests/ci-workflow.test.mjs`: exit 0, **41/41** passed.
4. AC4 workflow blob check plus `node --test tests/base-verdict.test.mjs`: exit 0, **70/70** passed.
5. Reporter harness initially attempted `script` with piped stdin; macOS rejected `tcgetattr` before a PTY test
   ran. Corrected the harness to inherit a real PTY; all eight comparisons above passed. The first redirected
   parent-failure case was repeated by that correction. The extraction script also had one initial relative-import
   typo, failing before any snapshot write; its corrected run verified and wrote all 105 rows.
6. Full suite attempt 1 through installed `orbit load run --priority side -- npm test`:
   2026-10-17 09:09:46.621–09:21:18.221 UTC, 691.600 s elapsed (runner 690.809 s), exit 1;
   **2,375 passed, 1 failed**. The only failure was the generality scan: the new evidence draft had three
   repository-owner references in URLs/API examples. Replaced those references with neutral PR/run identifiers
   and API placeholders; no implementation or test changed. All 105 timing rows were emitted, with only scan false.
7. Targeted generality scan after that documentation correction: exit 0, **2/2** passed.
8. Full suite attempt 2 on corrected documentation through the same installed side slot:
   2026-10-17 09:22:41.419–09:34:09.238 UTC, 687.819 s elapsed (runner 687.032 s), exit 0;
   **2,376/2,376 passed**, no skips, and exactly 105 successful `CI_TIMING` rows.
   This is required failure recovery, not an additional measurement suite.

No standalone shell file changed. The workflow tests' existing extracted-shell checks passed. The workflow
blob, the partition function and fallback, and the original workflow/base-verdict assertions remain intact;
only the required parallelism assertions were added to the shard-command test.

## Pull request evidence

PR #404. Implementation-run evidence was captured and inspected before publishing this record or enabling merge.

Run **39021687420**, attempt 1, head `c13ff84830a4ecc8c665ce669e612817c085742e`, pull_request, **success**.
Tested merge: `b8b018d71e5d90ce30ce5437f909c9b07db4c699`.
Sources: run/jobs API and raw logs of each executed job; step/job wall durations use API timestamps (one-second precision).

| Ubuntu shard / job | Predicted s (CI_SHARD) | Functional step s | Per-file sum s | Whole job s | Audit s | Parallelism |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 / 117364649108 | 548.953 | 623 | 618.259 | 682 | 0 | 2 |
| 2 / 117364649074 | 548.946 | 618 | 613.425 | 639 | — | 2 |

| Job / ID | Conclusion | Started UTC | Completed UTC | Whole job s | Run creation to job start s |
| --- | --- | --- | --- | ---: | ---: |
| scope / 117364604573 | success | 2026-10-17T09:35:08Z | 2026-10-17T09:35:20Z | 12 | 3 |
| test-macos / 117364649037 | success | 2026-10-17T09:35:25Z | 2026-10-17T09:43:09Z | 464 | 20 |
| test (ubuntu-latest, 2) / 117364649074 | success | 2026-10-17T09:35:23Z | 2026-10-17T09:46:02Z | 639 | 18 |
| test (ubuntu-latest, 1) / 117364649108 | success | 2026-10-17T09:35:22Z | 2026-10-17T09:46:44Z | 682 | 17 |
| reuse-verified / 117364650035 | skipped | — | — | — | — |
| backlog / 117364650179 | skipped | — | — | — | — |
| ci-ok / 117366686687 | success | 2026-10-17T09:46:47Z | 2026-10-17T09:46:51Z | 4 | 702 |

**test (ubuntu-latest, 1) bounded ci-ok** by latest dependency-job completion. macOS functional step: 428 s; 105 timing rows, 1409.63 s per-file sum.
Run creation to job start includes dependency waits; it is not a pure runner queue measurement.

Successful push returned at **2026-10-17T09:34:54.452434+00:00** (client UTC); run created **2026-10-17T09:35:05Z**; ci-ok completed **2026-10-17T09:46:51Z**.
Push-return to ci-ok: **716.548 s**; run-created to ci-ok: **706 s**.
Push request interval: 2026-10-17T09:34:51.809795+00:00–2026-10-17T09:34:54.452434+00:00. Client/server clock alignment and whole-second API timestamps limit precision.
Ci-ok-to-merge is pending until landing and will be recorded in the PR Landing evidence.

Both shards printed integer `parallelism: 2`; shard 1 emitted 53 successful timing rows and shard 2 emitted 52,
covering all 105 files once. The log predictions were exactly 548953.028628 and 548946.2894979999 ms.
The Node 22 hosted run passed the new redirected npm reporter regression. The observed functional times are
higher than both the refreshed predictions and the source run; this is **not evidence of a saving**.

Shard 1's audit reports **0 closed tasks, 0 warnings** because this task remained TODO pending hosted evidence.
Its API duration is 0 s at whole-second precision; upload took 1 s. Shard 2 skips both audit and upload.
This is not the final task-closure audit cost: the evidence/closure commit must pass a new complete PR run,
whose per-shard measurements, audit cost and final-push-to-ci-ok interval will be recorded in PR #404's
Landing evidence before merge. That run is required final-revision validation, not the coordinator's second sample.
No PR attempt was cancelled, retried or excluded before this publication.

## Landing evidence

Copied by the coordinator from PR #404's Landing evidence on 2026-10-17, unedited. The first part of that
section (implementation run 39021687420) is the "Pull request evidence" above and is not repeated; one line from
it belongs here: that run's ci-ok-to-merge interval was **1,231 s**, including evidence publication and
final-revision validation.

### Final published revision — captured before merge

Run **39022647769**, attempt 1, head `04144f584f8bc5917d342ddfab8a093b78beb961`, pull_request, **success**.
Tested merge: `7d963ba42830ee18f20a461d21c941997f53f25e`.
Sources: run/jobs API and raw logs of each executed job; step/job wall durations use API timestamps (one-second precision).

| Ubuntu shard / job | Predicted s (CI_SHARD) | Functional step s | Per-file sum s | Whole job s | Audit s | Parallelism |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 / 117367389886 | 548.953 | 671 | 666.805 | 807 | 77 | 2 |
| 2 / 117367389926 | 548.946 | 569 | 564.67 | 590 | — | 2 |

| Job / ID | Conclusion | Started UTC | Completed UTC | Whole job s | Run creation to job start s |
| --- | --- | --- | --- | ---: | ---: |
| scope / 117367356367 | success | 2026-10-17T09:50:33Z | 2026-10-17T09:50:42Z | 9 | 3 |
| test-macos / 117367389843 | success | 2026-10-17T09:50:47Z | 2026-10-17T09:57:30Z | 403 | 17 |
| test (ubuntu-latest, 1) / 117367389886 | success | 2026-10-17T09:50:44Z | 2026-10-17T10:04:11Z | 807 | 14 |
| test (ubuntu-latest, 2) / 117367389926 | success | 2026-10-17T09:50:44Z | 2026-10-17T10:00:34Z | 590 | 14 |
| backlog / 117367390852 | skipped | — | — | — | — |
| reuse-verified / 117367390871 | skipped | — | — | — | — |
| ci-ok / 117369797231 | success | 2026-10-17T10:04:13Z | 2026-10-17T10:04:16Z | 3 | 823 |

**test (ubuntu-latest, 1) bounded ci-ok** by latest dependency-job completion. macOS functional step: 371 s; 105 timing rows, 1209.023 s per-file sum.
Run creation to job start includes dependency waits; it is not a pure runner queue measurement.

Successful push returned at **2026-10-17T09:50:25.830584+00:00** (client UTC); run created **2026-10-17T09:50:30Z**; ci-ok completed **2026-10-17T10:04:16Z**.
Push-return to ci-ok: **830.17 s**; run-created to ci-ok: **826 s**.
Push request interval: 2026-10-17T09:50:23.965155+00:00–2026-10-17T09:50:25.830584+00:00. Client/server clock alignment and whole-second API timestamps limit precision.
Final published revision ci-ok-to-merge: **186 s** (10:04:16–10:07:22 UTC).

The final run audited **1 closed task, 0 warnings**, taking **77 s** on Ubuntu shard 1 (upload: 1 s). The acceptance artifact is revision-bound to tested merge `7d963ba42830ee18f20a461d21c941997f53f25e`, requests head `04144f584f8bc5917d342ddfab8a093b78beb961`, and records a clean checkout. **AC1–AC6 all exited 0**; **AC7 is covered by the suite/ci-ok dependency**, so the audit did not run an extra full suite. The task disposition is **accepted**. Node in this audit was **22.23.3**.

Both final Ubuntu shards again printed parallelism 2 and emitted 53 + 52 successful timing rows. The uneven observed 671/569 s functional times despite equal predicted totals reinforce that no saving or balancing bound is established. These two PR runs validate two published revisions of one task; neither substitutes for row #8's separate second sample. No hosted attempt was cancelled, rerun or excluded.

All required platform checks and ci-ok pass on the final published head. No executable, test, workflow or BATCH documentation changed after the passing local suite; the final publication contains the evidence record and task closure only.

### Merge and post-merge main evidence

Merged **2026-10-17T10:07:22Z** as `45eea7b106d4b25c00dc319d369561c175ec575d`, matching the verified final PR head `04144f584f8bc5917d342ddfab8a093b78beb961`.

- Final push-return to ci-ok: **830.170 s** (13m50.170s).
- Final ci-ok to merge: **186 s** (3m06s), including check-observation latency, raw-log/artifact inspection and evidence publication; no operator-response wait.
- Final push-return to merge: **1,016.170 s** (16m56.170s).
- Initial implementation push-return to merge, including both PR validation cycles and evidence publication: **1,947.548 s** (32m27.548s). This is the whole PR delivery interval; it excludes earlier local work.

Main push run **39023697790**, attempt 1, **success**, at merge `45eea7b106d4b25c00dc319d369561c175ec575d`:

| Job | ID | Result | Whole duration |
| --- | --- | --- | ---: |
| scope | 117370397133 | success | 10 s |
| reuse-verified | 117370434664 | success | 4 s |
| ci-ok | 117370453431 | success | 3 s |
| Ubuntu matrix, test-macos, backlog | 117370435722, 117370435672, 117370435789 | skipped under verified reuse | — |

Run created 10:07:24 UTC; ci-ok completed 10:07:49 UTC: **25 s** run-to-ci-ok, **27 s** merge-to-main-ci-ok. The last prerequisite to finish was `reuse-verified` at 10:07:44 UTC (22 s after merge).

The raw reuse proof printed `proven: true`, `fallback: null`, switch `enabled`, via `tree`. It names final PR run **39022647769**, executing attempt **1** for Ubuntu jobs **117367389886**, **117367389926** and macOS job **117367389843**; tested tree **77b79dc0b6b6a905a619cf38d9c950147681f13f**, equal to the merge target tree; unchanged workflow blob **d41b1d41c63eb6244beb0c8b0fb284a80e8baa06**. No fallback or platform-evidence gap was observed.

All seven criteria are marked in the archived DONE task. Both local attempts and both PR runs are retained; no extra measurement suite or installed-copy update was run. C3 is landed. The evidence file's empty **Second sample** remains for row #8's coordinator.

## Second sample

Recorded by the coordinator on 2026-10-17 from row #8's pull request, PR #405 (BF-MV83B3E803VN), under
configuration **C3** (its PR body: base `45eea7b`, workflow blob `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`).
#405 had one CI run, which is its final published revision, so this sample is that run alone. No run was added for
measurement. Sources: run and jobs API, raw logs of the three test jobs, all preserved with checksums in the
configured ideas directory, folder `rs-mva7-prelim-2026-10-17/f2-second-sample-pr405-run-39025312548/`
(`sample.mjs` and `deltas.mjs` reproduce every figure below). Durations use the API's whole-second timestamps.

Run **39025312548**, attempt 1, pull_request, head `450a72c8fadf7a8b9ba11916ef6a76383e5e8737`, **success**.

**Predicted versus observed functional step, per Ubuntu shard**

| Ubuntu shard / job | Files | Predicted s (CI_SHARD) | Functional step s | Per-file sum s | Whole job s | Parallelism |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 / 117375082757 | 53 | 548.953 | 445 | 441.582 | 516 | 2 |
| 2 / 117375082783 | 52 | 548.946 | 538 | 534.841 | 565 | 2 |

All 105 timing rows were successful. The 93 s gap between equal predictions is mostly one file: on shard 1,
`tests/program-check.test.mjs` took 174.3 s against 240.8 s in the source run (-66.5 s of shard 1's -107.4 s net);
shard 2's net difference was -14.1 s, with `tests/program.test.mjs` -11.1 s and `tests/ops-ui.test.mjs` +10.5 s.

**Jobs**

| Job / ID | Conclusion | Created UTC | Started UTC | Completed UTC | Queue s | Whole job s |
| --- | --- | --- | --- | --- | ---: | ---: |
| scope / 117375034127 | success | 2026-10-17T10:32:56Z | 2026-10-17T10:32:58Z | 2026-10-17T10:33:11Z | 2 | 13 |
| test-macos / 117375082756 | success | 2026-10-17T10:33:11Z | 2026-10-17T10:33:16Z | 2026-10-17T10:40:02Z | 5 | 406 |
| test (ubuntu-latest, 1) / 117375082757 | success | 2026-10-17T10:33:11Z | 2026-10-17T10:33:13Z | 2026-10-17T10:41:49Z | 2 | 516 |
| test (ubuntu-latest, 2) / 117375082783 | success | 2026-10-17T10:33:11Z | 2026-10-17T10:33:13Z | 2026-10-17T10:42:38Z | 2 | 565 |
| reuse-verified / 117375083936 | skipped | — | — | — | — | — |
| backlog / 117375083696 | skipped | — | — | — | — | — |
| ci-ok / 117376791324 | success | 2026-10-17T10:42:38Z | 2026-10-17T10:42:40Z | 2026-10-17T10:42:44Z | 2 | 4 |

**test (ubuntu-latest, 2) bounded ci-ok.** macOS functional step 373 s; 105 timing rows, 1223.091 s per-file sum.

**Acceptance audit (shard 1):** 16 s, `1 closed task(s) audited ... 0 warning(s)`; upload 1 s. Shard 2 skips both.

**Total PR completion:** run created 10:32:55Z, ci-ok completed 10:42:44Z: **589 s** run-created to ci-ok. #405's
body records no push time; its head commit is dated 10:32:36Z, so push to ci-ok was at most **608 s**. ci-ok to
merge (10:42:48Z, `2ac835ed1d245496867eaaa9ba6ee908c98d39d0`): **4 s**.

**Post-merge main run** 39025947676, attempt 1, success: scope 13 s, `reuse-verified` 3 s, ci-ok 4 s; Ubuntu matrix,
test-macos and backlog skipped. Run created 10:42:51Z, ci-ok completed 10:43:17Z: 26 s run-to-ci-ok, 29 s
merge-to-main-ci-ok. The proof payload was not inspected for this sample.

**Across the C3 samples so far (Ubuntu functional step, shard 1 / shard 2, s):** F2 implementation run 623 / 618;
F2 final run 671 / 569 (77 s audit on shard 1); #8 445 / 538 (16 s audit). The prediction was 549 / 549 in each.
Per-file times moved by up to 66 s for a single file between runs, and the shard that bounded ci-ok changed
(shard 1, shard 1, shard 2). Two tasks' runs do not establish a balancing effect or a saving in either direction;
the refreshed inputs and the printed parallelism (2 on every Ubuntu job, with per-file sums close to functional wall
time) are what F2 delivered. #14 (RS-MVA7HZQGJ4PK) reads these per configuration without pooling across ids.
