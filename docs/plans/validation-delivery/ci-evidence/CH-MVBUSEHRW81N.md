Configuration C2 — installed revision `78c2e88ae06343ac31c11fd915fb961c291e4cd7`; workflow blob `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`.

# CH-MVBUSEHRW81N: tested-tree reuse and macOS PR trial

C2 starts at this task's merge and runs through qualification; S2 reviews it and
RS-MVA7HZQGJ4PK reports it. This is a trial observation, with no saving claimed.
C0/C1 and the pre-split observations stay separate comparison windows. Activation
checkpoint C is mandatory before any dependent dispatch, including #7 implementation.
This worker neither updates installed Orbit nor dispatches another task.

The installed revision at task start was `dd4179d953b4d3547756fb59e568a28a112696a8`.
A read at 2026-10-17 05:39 UTC found the externally advanced revision above. Both
contain the identical old reader blob `1a5d86359e034687924d2b74201e8ab84f74420e`.
The comparison below uses a scratch archive of the current installed revision.

## Implementation and local validation

- Safeguards commit `1b508f1`; placement commit `0281a2d`. Revert only the
  placement commit for performance rollback; the tested-tree and execution safeguards stay.
- Unsafe reuse rollback is distinct: halt dependent dispatch, stop programs at the
  next boundary, land `ci.reuse: false`, fix with a regression, install at an idle
  boundary, then re-enable in a second commit. The disabling revision validates fully.
- Parent `78c2e88` with the new tests: 94 expected failures (29 passes).
- Targeted base/workflow checks: 110 passed; safeguards plus config checks: 124 passed.
  The aggregate harness covers both macOS event conditions; extracted scripts pass
  ShellCheck at warning severity. Scan, review-inventory and operator-docs: 23 passed.
- Independent read-only review completed. Run-state races, newer-run selection,
  configured-base compatibility, config schema, JSON flushing and proof transport
  limits were resolved and pinned with regressions.
- The first installed side-slot suite on the pre-annotation implementation had
  2372 passes and one static-safety failure: seven calls to the local argument-array
  runner required same-line safety-allow annotations. All six focused static-safety
  checks passed after the comments. No execution behavior changed.
- Final implementation `0281a2d`: `orbit load run --priority side -- npm test` exited 0; **2373/2373 passed**, no skips, **669.346 s**.
- Closing changes contain only this evidence, criteria and the task archive. Their
  scan, review-inventory, operator-docs and backlog lint results are recorded below.

The observed rerun 38704568701 fixtures preserve all execution fields and other
response bytes. The operator approved replacing only repository identity in URL
fields with example/project to satisfy the generality scan. Original and redacted
SHA-256 hashes are in tests/fixtures/base-verdict/README.md.

## First PR observation

Run `39007608400`, event `pull_request`, head `0281a2d6c5f4d9770370684100b049bae1b574d4`, attempt
`1`, status `completed/success`. Run created
`2026-10-17T05:48:31Z`, started `2026-10-17T05:48:31Z`, updated `2026-10-17T06:00:11Z`.
The run and all job/attempt/artifact responses were read before closure. Retrieve
with `gh run view 39007608400` and the Actions run/jobs/attempts endpoints.

| Job | Job id | Created UTC | Started UTC | Completed UTC | Queue seconds | Execution seconds | Conclusion |
|---|---|---|---|---|---|---|---|
| scope | 117323169412 | 2026-10-17T05:48:32Z | 2026-10-17T05:48:34Z | 2026-10-17T05:48:45Z | 2 | 11 | success |
| test (ubuntu-latest, 1) | 117323208172 | 2026-10-17T05:48:45Z | 2026-10-17T05:48:47Z | 2026-10-17T05:56:59Z | 2 | 492 | success |
| test-macos | 117323208183 | 2026-10-17T05:48:45Z | 2026-10-17T05:48:50Z | 2026-10-17T05:56:51Z | 5 | 481 | success |
| test (ubuntu-latest, 2) | 117323208205 | 2026-10-17T05:48:45Z | 2026-10-17T05:48:47Z | 2026-10-17T06:00:06Z | 2 | 679 | success |
| backlog | 117323208862 | 2026-10-17T05:48:46Z | 2026-10-17T05:48:46Z | 2026-10-17T05:48:45Z | — | — | skipped |
| reuse-verified | 117323209261 | 2026-10-17T05:48:46Z | 2026-10-17T05:48:46Z | 2026-10-17T05:48:45Z | — | — | skipped |
| ci-ok | 117325119313 | 2026-10-17T06:00:06Z | 2026-10-17T06:00:08Z | 2026-10-17T06:00:11Z | 2 | 3 | success |

The last required predecessor to ci-ok was **test (ubuntu-latest, 2)**, completed
`2026-10-17T06:00:06Z`. Queue time is started minus created; a missing API field
is reported as unavailable, never replaced by a fabricated timestamp. macOS uses
one of the account's five concurrent macOS job slots; this record does not infer
account-wide occupancy from a job's queue time.

Tested-tree artifact contents (downloaded, unexpired):

```json
{
  "schema": "tested-tree/1",
  "run_id": 39007608400,
  "writer_attempt": 1,
  "head_sha": "0281a2d6c5f4d9770370684100b049bae1b574d4",
  "base_sha": "78c2e88ae06343ac31c11fd915fb961c291e4cd7",
  "merge_sha": "51eee4f1f7c6fd820001212b44e4714e3eb7a164",
  "tested_tree": "b5246ddbd44ee80d6ddc59beef4e645e6f86ea6f",
  "workflow_blob": "d41b1d41c63eb6244beb0c8b0fb284a80e8baa06"
}
```

## Worktree proof and installed-reader observation

While the hosted run was still pending, a live proof read returned proven=false,
reason "newest PR run is not completed success", fallback=matrix, switch=enabled.
This was observed against the same expected tree, not inferred from a fixture.

After completion, the worktree judge was run against an unreferenced synthetic two-parent merge
commit `be1408f3ea0867c6f9eccab8d84740959ce1ab66`, using the current main base and this PR head.
It checks the expected merge tree directly. Result: **proven**.
Reason: run 39007608400; test (ubuntu-latest, 1) executing attempt 1 jobs 117323208172; test (ubuntu-latest, 2) executing attempt 1 jobs 117323208205; test-macos executing attempt 1 jobs 117323208183; tested tree b5246ddbd44ee80d6ddc59beef4e645e6f86ea6f; workflow blob d41b1d41c63eb6244beb0c8b0fb284a80e8baa06; ci.reuse enabled.
The proof JSON includes the raw run lists, attempt/job pages, final run read and
artifact metadata relied on; the durable hosted audit is printed by reuse-verified
when it runs after merge. All required executing attempts in this observation are
recorded in the reason above. No pending or failed execution is treated as success.

The following are observations from both pure judges over explicitly constructed
main-run shapes populated with this actual PR run/artifact/job proof. They are not
claims that these hypothetical main runs executed. The old judge was imported from
a disposable archive of the installed revision; installed files were never edited.

| Main-run shape | Installed old reader | New reader |
|---|---|---|
| main queued without proof | green via tree | pending via run |
| main completed legacy tree-equal without proof | green via tree | unknown via run |
| main queued | green via tree | green via tree |
| main running fallback | green via tree | pending via run |
| main completed reuse-verified | green via tree | green via tree |
| main completed full matrix | green via run | green via run |
| main failed | red via run | red via run |
| main cancelled | green via tree | unknown via run |

## Trial measurement and post-merge handoff

| Field | Observation / owner |
|---|---|
| First push to ci-ok | 705.229 s from push-command completion (2026-10-17T05:48:25.771Z) to ci-ok (2026-10-17T06:00:11Z); command started 2026-10-17T05:48:17.614Z |
| First macOS PR failures / cause / recovery | None; successful first attempt, 481 s execution (8.017 runner minutes) |
| Second PR run / artifact / attempts | Run 39008470260, attempt 1, success on closing head `8bbc4d6`; artifact `tested-tree/1` names that run and head, base `78c2e88`, merge `aa0d4f5`, tested tree `f0c9749`, workflow blob `d41b1d4`; all three test jobs executed in attempt 1 |
| Final push to ci-ok | 791.319 s from push-command completion (2026-10-17T06:03:00.681Z) to ci-ok (2026-10-17T06:16:12Z); Ubuntu shard 1, including its acceptance audit of about 80 s, bounded ci-ok |
| ci-ok to merge | 64 s (ci-ok 06:16:12Z, merge 06:17:16Z), including the required evidence inspection |
| Merge to trustworthy new-reader green | green via tree observed by 2026-10-17T06:17:38.895Z, 22.895 s after merge (a sampled upper bound); main ci-ok completed 33 s after merge |
| Main scope proof line / reuse-verified or full fallback | `backlog-only: false; proven: true; ci.reuse: true` at 2026-10-17T06:17:32.9813102Z (raw scope log); reuse-verified succeeded, tests skipped, no fallback |
| Effective actions: read grant | scope's Set up job log reports Actions: read and Contents: read; no widening |
| New and old readers on actual merged tip | new reader green via tree on run 39008470260's proof; old reader's scratch copy at 78c2e88 green via tree on head-tree equality (the older rule) |
| Main jobs' queues, macOS singled out | scope, reuse-verified and ci-ok queued 2, 1 and 2 s; no main macOS execution or queue |
| Fallback reason, including ambiguity / permissions | none: no fallback, ambiguous-provenance rejection or permission failure |
| macOS minutes per merge | 943 s = 15.717 runner minutes (PR runs 481 s and 462 s; main 0); billed minutes not queried |
| C0/C1 and pre-split span comparisons | RS-MVA7HZQGJ4PK; separate configuration windows, no pooled rate or saving assumed |

The post-merge values above come from PR #400's Landing evidence, copied in full
under "Post-merge Landing evidence" below at activation checkpoint C together with
the checkpoint's own verification. RS-MVA7HZQGJ4PK carries them into S2.

A green tip without successful macOS on its recorded tested tree, or an accepted
proof its record cannot substantiate, is the immediate safety trigger; follow the
ordered disabling procedure above. Performance disappointment is reviewed at S2
and can revert the placement commit independently.

Closing checks: scan, review-inventory and operator-docs passed (23/23); backlog
lint passed (319 task files). These checks are repeated on the archive revision
before committing it. The full implementation suite result above is reused.
Found work: none. Lesson: none.

## Post-merge Landing evidence

Copied from PR #400's Landing evidence at activation checkpoint C (2026-10-17).
Two changes from the PR text: scope's decision-line timestamp is the raw log's
`06:17:32.9813102Z` (the PR body had `06:17:32.9813057Z`), and the main run is
named by its id rather than its repository URL.

Merged **2026-10-17T06:17:16Z**, merge commit `259eef17feef4f87d023fc9771d19f306c737d35`; configuration **C2** starts here. Main run **39009350500**, attempt 1, completed **success**.

Scope's actual decision line at **2026-10-17T06:17:32.9813102Z**:

```text
backlog-only: false; proven: true; ci.reuse: true
```

**reuse-verified executed successfully; Ubuntu and macOS tests were skipped.** No fallback occurred. Scope's Set up job log explicitly reports **Actions: read** and **Contents: read**, so the requested grant took effect; no permissions widening or permissions routing was needed.

The proof printed by scope and the one-step reuse-verified job are identical and parseable. The raw reuse job log contains the complete 99013-byte JSON (including raw run/attempt/job/artifact responses); re-running the pure judge on those logged facts returns **proven**. Target `259eef17feef4f87d023fc9771d19f306c737d35`, tested tree `f0c9749d69696815928bc6a654cbf529a67ebc72`, workflow blob `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`, switch enabled. Execution proof: run 39008470260; test (ubuntu-latest, 1) executing attempt 1 jobs 117325738754; test (ubuntu-latest, 2) executing attempt 1 jobs 117325738793; test-macos executing attempt 1 jobs 117325738744; tested tree f0c9749d69696815928bc6a654cbf529a67ebc72; workflow blob d41b1d41c63eb6244beb0c8b0fb284a80e8baa06; ci.reuse enabled. Canonical compact-JSON SHA-256: `9b927a8d019998f27b48865c7f7381447722aa0e098f8d6506527efa899641eb`.

Audit retrieval: `gh api repos/{owner}/{repo}/actions/jobs/117328301511/logs` (scope) and `gh api repos/{owner}/{repo}/actions/jobs/117328355327/logs` (reuse). The formatted `gh run view --log` output omitted these long JSON lines in this observation; the raw log endpoints contain the full payload, successfully parsed and rejudged above.

| Job | Id | Created UTC | Started UTC | Completed UTC | Queue s | Execution s | Conclusion |
|---|---|---|---|---|---|---|---|
| scope | 117328301511 | 2026-10-17T06:17:19Z | 2026-10-17T06:17:21Z | 2026-10-17T06:17:36Z | 2 | 15 | success |
| reuse-verified | 117328355327 | 2026-10-17T06:17:37Z | 2026-10-17T06:17:38Z | 2026-10-17T06:17:42Z | 1 | 4 | success |
| test-macos | 117328356330 | 2026-10-17T06:17:37Z | 2026-10-17T06:17:37Z | 2026-10-17T06:17:37Z | — | — | skipped |
| test (${{ matrix.os }}, ${{ matrix.shard }}) | 117328356411 | 2026-10-17T06:17:37Z | 2026-10-17T06:17:37Z | 2026-10-17T06:17:37Z | — | — | skipped |
| backlog | 117328356457 | 2026-10-17T06:17:37Z | 2026-10-17T06:17:37Z | 2026-10-17T06:17:37Z | — | — | skipped |
| ci-ok | 117328372954 | 2026-10-17T06:17:42Z | 2026-10-17T06:17:44Z | 2026-10-17T06:17:49Z | 2 | 5 | success |

Actual merged-tip reader observations:
- **New reader:** green via tree, observed by `2026-10-17T06:17:38.895Z` (exit 0), naming PR run 39008470260, the three executing attempt-1 jobs, recorded tested tree, workflow blob and enabled switch. Rechecked after main completed at `2026-10-17T06:19:02.336Z`: green via tree.
- **Installed old reader's scratch copy at 78c2e88:** green via tree, sampled `2026-10-17T06:17:55.048Z` (exit 0). Its observed detail: “run 39009350500 on 259eef1 carries no matrix evidence, but its tree is the one run 39008470260 tested green on the merged pull request head”. This remains the older head-tree rule, not the new guarantee. The installed checkout is still 78c2e88; this worker did not update it.

C2 landing measurements:
- Final push to ci-ok: **791.319 s**, from the recorded push-command completion; ci-ok completed `2026-10-17T06:16:12Z`.
- ci-ok to merge: **64 s** (includes the required evidence inspection).
- Merge to trustworthy new-reader verdict: green observed by **22.895 s** after merge; this is a sampled upper bound, not a claim about the earliest possible poll. Main ci-ok completed **33 s** after merge.
- Main scope/reuse/ci-ok queue times: **2/1/2 s**; execution **15/4/5 s**. No main macOS execution or queue.
- macOS execution across this merge's two PR runs: **943 s = 15.717 runner minutes**; main 0. Billed minutes were not queried. No macOS failures, recovery, main fallback, ambiguous-provenance rejection or permission failure in these two observations.
- Ubuntu shard 2 bounded the first PR; Ubuntu shard 1 (including acceptance audit) bounded the second; reuse-verified bounded main ci-ok. Separate C0/C1/pre-split comparison and qualification-stage reporting belong to RS-MVA7HZQGJ4PK. **No saving or rate is inferred.**

No safety trigger was observed; the logged proof substantiates macOS on the exact reused tree.

## Activation checkpoint C verification

Verified 2026-10-17 by the coordinator, read-only, after the operator updated the
installed copy; no task was dispatched and nothing in the installed copy was edited.

- **Installed revision:** the installed copy is at `259eef1` (the PR #400 merge),
  equal to `origin/main`, clean, with no local commits. The Claude plugin is
  installed from `259eef17feef` (gitCommitSha `259eef1`), refreshed
  2026-10-17T07:02:16Z.
- **Installed `tests/base-verdict.test.mjs`:** 70 of 70 passed, none skipped; the
  installed checkout stayed clean. The required negative fixtures pass: switch off,
  unreadable or malformed, and `ci.reuse: false` or a misspelled key; a newer failed,
  running or newly appearing PR run; missing, expired, ambiguous, other-run,
  other-head and other-schema artifacts, merge-tree mismatch or moved base, workflow
  blob mismatch; carried-over listings in partial and full reruns, the observed
  re-run 38704568701 and a main rerun between reads; ambiguous provenance (missing
  or unparsable timestamps, identical timestamps with conflicting conclusions,
  overlapping executions).
- **Installed `orbit chain base-verdict --json` on `main`:** exit 0, green via tree
  on `259eef1` with `proven: true` and no fallback, naming run 39008470260, executing
  attempt 1 for test (ubuntu-latest, 1) job 117325738754, test (ubuntu-latest, 2)
  job 117325738793 and test-macos job 117325738744, all success; tested tree
  `f0c9749d69696815928bc6a654cbf529a67ebc72`, which is `259eef1`'s own tree;
  workflow blob `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`; switch enabled
  (`.orbit/config.json` at `259eef1` sets no `ci` key, so reuse is on by default).
- **First post-6b main run:** run 39009350500 on `259eef1`, attempt 1, success;
  scope and reuse-verified succeeded, test and test-macos skipped, ci-ok succeeded;
  scope's raw log line is quoted above. Its selected proof, PR run 39008470260 on
  `8bbc4d6`, carries successful Ubuntu and macOS executions on the recorded tested
  tree.

No safety trigger. Checkpoint C passed; #7 may proceed.
