# Main push re-testing: reuse a full Linux tree, keep the pre-screen backstop

[Documentation index](../README.md)

Decision for T-MWQ5YKXK3JBU, 2026-11-24. **Choose class-3 full-Ubuntu tree reuse; keep the full push matrix for
class 4.** Implementation is **implemented** (2026-11-26), in [BF-MWTVSZRV9P0Q](../../backlog/bf-mwtvszrv9p0q.md),
minted with this record. The decision itself changed no workflow, script or setting; that task changed only
`chain/base-verdict.mjs`.

## Evidence

Read [Orbit CI reduction](orbit-ci-reduction.md) first. Its earlier replay of 35 red runs found 21 flakes,
8 interactions, 1 macOS defect, 3 environment failures and 2 cancellations. The reduced required check missed
4 of 9 real/interaction red runs; its floor catches counted only when run on the current landing base. Those
are different dates and denominators from this decision. They caution against treating a green pre-screen as
a full-suite verdict, even though a merge's own change caused none of that earlier replay's failing tests.

[Main push re-test measurement](ci-push-retest.md) supplies this decision's fixed window, 2026-11-13 through
2026-11-19: 124 pushes and 7,498 billed Linux minutes. Class 3 used 954 minutes for 13 trees already green on
all three Ubuntu shards; class 4 used 4,104 for 55 trees green only on the pre-screen. Together, 5,058 minutes
cost $30.35 at the study's $0.006/Linux-minute rate. Class 2's 2,115 minutes are out of scope: its merge trees
were never tested. Tree equality matters; a branch head's green run alone proves no merge tree.

The [decision evidence](ci-push-skip-decision.json) adds read-only job-list measurements for all 68 class-3/4
pushes, all 55 effective PR scope selections, and failing-file identities from shard job logs. A successful
retried push remains successful in the final-red count; all executed matrix attempts remain in minutes.
The four final shard-red runs are below. Every listed failing file was absent from its PR selection.

| Push run | Green PR / effective scope job | Failing shard job(s) | Failing files and logged signal | Snapshot file minutes |
|---|---|---|---|---:|
| 44248058471 | 44246630713 / 134607034683 | 134611837717 | `router-managed-child.test.mjs`: cleanup hook `ENOTEMPTY` | 0.010 |
| 44183450319 | 44095409171 / 134386084091 | 134393783539 | `plan-select.test.mjs`: launch list has an extra `c` | 0.135 |
| 43848545064 | 43846726473 / 133228816277 | 133235012022; 133235012088 | `ops-worktrees.test.mjs`: publisher wait exit 255; `backlog-refresh-reasons.test.mjs` and `backlog-refresh.test.mjs`: observer unavailable | 0.707; 0.225; 0.979 |
| 43783808451 | 43781194227 / 133018539212 | 133026905065 | `plan-select.test.mjs`: launch list has an extra `c` | 0.135 |

File paths in this table are under `tests/`. Minutes come from `tests/fixtures/ci-timings.json`, not the failed
execution's elapsed time. The router signal is consistent with a teardown race; the two selector failures have
the same extra-launch signature. **Root cause and true-defect versus flake counts are unmeasured:** logs identify
the failures but this study did not reproduce them or trace a repairing commit. Do not call all four real bugs,
or discard all four as flakes. They are four observed red signals outside PR selection, 4/55 (7.3%).

The fifth final-red class-4 push, 44089331648, had green shards and a failed `ci-ok` job with no steps. Its job
134075949083 log returns HTTP 404; its cause is unmeasured. It is not a fifth shard catch. PR 44095409171's
unsuccessful first scope attempt, job 134081116458, also returns HTTP 404; its successful second scope attempt
134386084091 supplies the 23-file selection. No effective selection or final failing-shard log is missing.

### Cost and wall-clock method

The existing matrix jobs account for **927 of class 3's 954 billed minutes**, and **3,992 of class 4's 4,104**.
These are removable job minutes, not promises that an entire push run disappears: scope, proof gathering and
`ci-ok` stay. The metadata remainder is 27 and 112 minutes respectively. Billed minutes round each executed
job up to a minute, across attempts, as in the original measurement.

For reduced class-4 options let U be the suite at the pushed commit, P the effective PR scope's `tests=[...]`,
and d(F) the sum of known snapshot milliseconds for files in F, divided by 60,000. Sum over the 55 runs:

- Complement-only removes P: **481.6 serial test minutes** with known timings.
- Sampling below removes U minus its sample: **2,438.3 serial test minutes** with known timings.
- A proportional projection, sum(matrix billed minutes × d(removed) / d(U)), gives **about 518** and
  **2,594 billed minutes** respectively. This assumes the known timings represent the removed share of each
  run, including retries, and setup/parallel scheduling scale with that share. It is an estimate, not a bill.

The snapshot is Linux run 43003215548, dated 2026-11-11. Across these trees 32 distinct files have no timing;
the evidence lists them per run. Their minutes are **unmeasured**, excluded from d, not measured as zero.
Actual reduced-run billing and wall-clock savings are unmeasured because those runs did not occur. Setup,
shard balance, test concurrency, changed runtimes and whether a retry still occurs limit the projection.

From push creation to the last executed job's completion, including queue/setup and retries, class 3's median
was **28.0 minutes** (23.5–35.8); class 4's was **26.6 minutes** (20.4–49.7). The green-base gate preserves
newest-main red precedence and waits while that run's matrix is executing before considering proof. Class-3
reuse can remove the matrix wait; the push's `ci-ok` still needs a completed successful reuse path. Its future
gate latency is unmeasured. Complement-only
still runs most files; sampling may shorten the wait but trades away detection. Runner minutes are not
wall-clock minutes and these medians cannot simply be subtracted from every landing.

## Options

All changes in this section were **proposed** at the decision, not current behavior then; only the chosen class-3
row has since been implemented (BF-MWTVSZRV9P0Q, 2026-11-26). Savings are relative to the measured week;
class-4 rows do not include the independent 927-minute class-3 saving. "Missed" means a failing file is omitted,
assuming its observed failure recurs; changing scheduling can change whether a nondeterministic failure appears.

| Option | Weekly Linux minutes saved / value at study rate | Final shard-red pushes missed | Full-suite backstop that stays |
|---|---|---|---|
| Keep both classes' full push matrix | 0 / $0 | 0 of 4 class-4; 0 class-3 reds existed | Full Linux on each unproven main push; full macOS schedule/request |
| Class 3: accept three successful Ubuntu shards on the identical tree when the tip workflow places no macOS on PRs or landings | 927 removable billed job minutes / $5.56; 954 is the whole-run ceiling | 0 observed; all 13 pushes green | The PR already ran full Linux on this tree; unproven main pushes still run full Linux; full macOS schedule/request |
| Class 4: run only U minus P, with verified identical-tree PR selection | About 518 projected billed minutes / $3.11; 481.6 known serial test minutes removed; actual billing unmeasured | 0 of 4 by file inclusion | Full Linux coverage split between PR and complementary push, plus full Linux on other unproven pushes; full macOS schedule/request |
| Class 4: rerun P plus a deterministic quarter of U minus P | About 2,594 projected billed minutes / $15.56; 2,438.3 known serial test minutes removed; actual billing unmeasured | 1 of 4: 44248058471 | Full Linux only on other unproven pushes, land pushes and merge groups when used; full macOS schedule/request; no guaranteed later full Linux check of each sampled tree |
| Class 4: skip the entire matrix after a green pre-screen | 3,992 removable billed job minutes / $23.95; 4,104 whole-run ceiling | All 4 | Other unproven Linux pushes and inactive land/merge-group paths; full macOS schedule/request; no complete Linux evidence for these trees |

For the sample, include a remaining file iff the unsigned integer SHA256 of its repository-relative path modulo
4 is zero; P is always rerun. This makes the replay deterministic, rather than claiming a random draw caught a
failure. It omits `router-managed-child.test.mjs`, but includes `plan-select.test.mjs` in both selector-red runs.
In 43848545064 it omits `ops-worktrees.test.mjs` and `backlog-refresh-reasons.test.mjs`, but still includes the
red `backlog-refresh.test.mjs`; that push remains a catch. Thus it loses one red push and three failing-file
signals. A fresh random quarter would have a different, unmeasured miss count.

Complement-only is the credible future reduction: every file still runs on the same tree at least once.
It requires trustworthy executed-file evidence tied to the effective PR attempt, not merely regenerating a
selector or trusting an unbound list. Today's tested-tree proof demands whole jobs, not complementary lists.
It also stops rerunning the floor on Linux at landing. For approximately $3/week projected saving, adding and
maintaining that proof protocol is not justified here. The sample's larger cut loses an observed signal and
has no active periodic Linux replacement. Adding a scheduled full Linux suite would be another proposed change
with unmeasured cost and delay; full macOS cannot stand in for Linux-specific behavior.

## Decision

**Reduce class 3 to verified reuse; keep class 4's full three-shard push matrix.** Do not skip a push workflow
entirely. Keep scope and `ci-ok`, the disabled-reuse opt-out, execution/attempt validation, artifact identity,
merge-tree reconstruction and workflow-blob equality. Missing or ambiguous evidence must fall open to the
full matrix. Require an explicit no-macOS placement on both PRs and landings for the proposed class-3 relaxation;
unknown placement and workflows that require macOS retain their platform evidence requirement.

The implementation task is **BF-MWTVSZRV9P0Q**, *Reuse full Ubuntu pull-request tree evidence when the workflow
places no macOS on PRs or landings*. It includes the shared green-base reader and scope proof, regression and
negative tests, dating these current-code claims, and an adopter changelog with `ci.reuse: false` as the opt-out.
No workflow, script or setting changes in this decision pull request. Class 2 and unreadable evidence retain
the full push matrix. No sampling or complementary-run implementation task is chosen.

The full-suite **backstop stays on Linux for every unproven main push**, including every class-4 landing, and
on `land/**` pushes and merge groups when their unproven trees need it. Full macOS stays on the schedule and
on request, with the version gate requiring full macOS evidence. In the measured week **no land/** pushes and
**no merge groups ran**: landing authority was agents and there was no merge queue. The scheduled full-suite
job that actually ran was **`test-macos-full`, macOS only**. Scheduled Linux coverage was zero; the main push
matrix was the active full-Linux backstop. The decision does not depend on unused paths becoming active.

The chosen saving is 927 removable Linux job minutes, $5.56/week at this window's cadence, around 12.4% of all
push Linux minutes. It removes redundant full-tree execution without accepting the class-4 coverage gap.
The rejected full class-4 skip would save another $23.95/week of matrix time while losing four observed catches.
This is a one-week decision, not a claim that identical trees can never fail on a later execution. Reassess
complementary selection if its proof can be implemented cheaply and measured with a real Linux backstop.

## Current code and reproduction

These are code claims, pinned beside the ci-push-retest check in `tests/operator-docs.test.mjs`. The first is
historical, as the code stood at the decision (2026-11-24); BF-MWTVSZRV9P0Q changed it on 2026-11-26:

- Until 2026-11-26, `REQUIRED_JOBS` included the three Ubuntu shards and `test-macos`, and the tree branch of
  `judgeProof` called `settledExecutions(r, f, REQUIRED_JOBS)`, so it refused full-Ubuntu-only PR evidence with
  `test-macos: missing execution`. `REQUIRED_JOBS` is unchanged; the tree branch now passes it only when
  `treeMacosRequired(f)`, and otherwise the three Ubuntu shards alone. That is false only where the judged tip's
  workflow reads `MACOS_ON_PR` and `MACOS_ON_LANDING` both `'false'`; a missing, unreadable or malformed flag
  keeps `test-macos` required.
- The exact-commit path reads `macosRequired(f)` and chooses `MAIN_MACOS_JOBS` only when macOS is required.
- `MACOS_ON_PR` and `MACOS_ON_LANDING` are both `'false'`; `test-macos-subset` has a false condition. PRs and
  landing trees therefore run no macOS subset today.
- The `test` job's condition admits `push`, `merge_group`, and a `pull_request` whose selection falls open,
  excluding backlog-only and proven trees. It excludes `schedule` and `workflow_dispatch`; `test-macos-full`
  admits those events. A green pre-screen cannot currently substitute for the push matrix.

Reads used (substitute the repository and ids from the evidence; no write API is involved):

```bash
gh api --paginate --slurp "repos/{owner}/{repo}/actions/runs/{run}/jobs?filter=all&per_page=100"
gh api --allow-escape-sequences "repos/{owner}/{repo}/actions/jobs/{job}/logs"
git ls-tree --name-only '{push-sha}:tests'
```

For each class-4 row in `ci-push-retest.json`, choose its green PR run on the tree, read the effective successful
scope job's `tests=[...]` list, and compare the failed shard's `CI_TIMING` entries with `success:false` and its
`not ok` locations. Read each file's `duration_ms` in the timing fixture and divide by 60,000. For each matrix
job with steps, round (completed_at minus started_at)/60 seconds upward and sum all attempts. The JSON preserves
job timestamps, selections, failures, unknown timings and per-run projection inputs so totals can be checked
without another API read. It contains extracted evidence, not a reproduction that reruns failed tests.
