# October 2026 Actions cost investigation

[Documentation index](../README.md)

Investigated 2026-10-31 against `ce50561d`. The final Phase 0 preparation combines the runner switch from
`1895610d` with the runtime bounds and retained evidence from `1298b520`; it **does not adopt the latter's
main-only macOS rollback**. Per-PR macOS and exact-tree/platform evidence stay intact. A qualified owned Mac
could remove hosted macOS charges, but activation is pending and Linux alone remains about **$1,035 gross/month**
at the late-October pace. The old **$2,645/month** rollback projection is an unacceptable end state, not an
approved budget. This is preparation, not a claim that costs have already fallen.

The [JSON snapshot](actions-cost-2026-10.json) is preserved byte-for-byte from `1298b520`, including its historical
`cost_model.*recommended*` field names. Those fields describe the superseded rollback scenario, **not the final
recommendation**. The revised calculations below use the snapshot's measured minutes. No billing, runner,
repository-variable, workflow-enablement or production setting is changed.

## What the bill and runs say

The organization usage API reports these October Actions totals (USD, snapshot on October 31):

| Repository / SKU | Runner minutes | Gross | Net after included usage |
|---|---:|---:|---:|
| Orbit / macOS 3-core | 11,964 | $741.77 | $603.45 |
| Orbit / Linux | 38,875 | $233.25 | $204.44 |
| Comparison repository / Linux | 54,661 | $327.97 | $195.10 |
| All Actions | | $1,302.99 including storage | **$1,002.98** |

Orbit accounts for **80.5%** of net spend; its macOS accounts for **60.2%** of the account total.
Storage net spend is zero. Actual SKU rates are $0.062/macOS minute and $0.006/Linux minute, about 10.3:1.
The operator reports a $100 budget and 50,000 included minutes exhausted around October 14. The usage response
confirms the first paid Actions entries on October 14; it does not expose the budget's creation date, scope,
stop setting or alert delivery. Those remain unverified because the token lacks billing-administration scope.
The bill alone cannot establish why a nominal $100 budget permitted $1,003: alert-only, late-created or wrongly
scoped budgets require the owner's settings/history inspection. A stopped job's annotation on run `41059505628`
confirms billing/payment restriction, but does not distinguish those causes.

The complete October inventory is **2,957 runs: 2,401 test and 556 PR-body lint**, with 1,937 `pull_request` and
1,020 `push` events. There are **zero scheduled or merge-group runs**. The original 100-run listing was capped:
October 29–30 actually contains **690 runs**, comprising 252 test PRs, 139 test pushes and 299 PR-body checks.
The body workflow runs only on `edited` and does not republish the suite. Its 294 executed jobs cost an estimated
**$1.76**, 0.6% of the two-day cost; five never started.

| UTC date/span | Test runs/day | Orbit net spend/day |
|---|---:|---:|
| October 21–28 | 106.1 average (849 total) | $43.40 average |
| October 29 | 213 | $147.69 |
| October 30, before the account halt | 178 | $132.59 |

There was **no workflow edit on October 29**. The latest workflow changes were October 25 UTC: adding PR-record
lint (`4aec31cd`), installing ripgrep (`4e350ef5`) and ordering isolated performance checks before the suite
(`54d1fcaa`). Earlier, `0281a2d6` moved macOS onto PRs on October 17 and `e3530e18` introduced three Linux shards
on October 19. The sharp increase is more executions of a growing suite, deteriorating main reuse, and one hang.
The 252 PR test runs span **137 branches**, at most eight runs on any one branch. That distribution does not
support a dominant runaway agent-push loop; branch names alone do not establish the number of active agents.

## Job minutes, reuse and duplication

[Retained evidence](actions-cost-2026-10.json) contains all jobs and attempts for the 690 recent runs, plus a
fixed 96-run comparison sample: 12 test runs per UTC day on October 21–28, selected by ascending SHA-256 of the
run ID. Durations below include all executed attempts, including failures and cancellations. The comparison
sample is stratified equally by day, not weighted to each day's run volume.

**Billing limitation:** all 487 queried `/actions/runs/<id>/timing` responses return zero `total_ms` for every OS,
even for successful full runs. These are not usable billable-minute measurements. Per-job estimates use the jobs
API's `completed_at - started_at`, exclude jobs without executed steps, and round each job up to one minute as
[GitHub specifies](https://docs.github.com/en/billing/reference/actions-runner-pricing). Invoice SKU quantities
above are actual billed usage; per-job allocations below are estimates. Queue time is excluded.

| Job | Executions, October 29–30 | Median / p90 wall minutes | Rounded minute estimate | Estimated cost |
|---|---:|---:|---:|---:|
| macOS full suite | 253 | 11.87 / 13.33 | 3,439 | $213.22 |
| Linux shard 1 | 253 | 13.20 / 16.73 | 3,473 | $20.84 |
| Linux shard 2 | 253 | 15.27 / 16.73 | 3,817 | $22.90 |
| Linux shard 3 | 253 | 11.42 / 13.75 | 2,998 | $17.99 |
| scope | 389 | 0.22 / 0.28 | 389 | $2.33 |
| backlog | 32 | 2.83 / 3.00 | 95 | $0.57 |
| reuse-verified | 45 | 0.05 / 0.07 | 45 | $0.27 |
| ci-ok | 388 | 0.05 / 0.07 | 388 | $2.33 |
| PR-body lint | 294 | 0.17 / 0.20 | 294 | $1.76 |

Total: **11,499 Linux + 3,439 macOS rounded minutes, $282.21**, versus $280.29 in the daily billing records
for those two days, a 0.7% difference. Run-created cohorts, cross-midnight jobs and runner billing boundaries
are not identical to invoice-day accounting; do not describe this estimate as an exact per-run invoice.
Among 71 successful full main runs, the median summed Linux-shard minutes are 42 and macOS minutes 12:
about **$1.01** with two one-minute control jobs, before included usage. This is Orbit's cost, not the comparison
repository's separately reported ~$3/PR.

Latest-attempt paths, inferred from executed jobs and checked against all 139 main scope logs:

| Event | Full matrix | Backlog | Verified reuse | Scope failed/unstarted | Total |
|---|---:|---:|---:|---:|---:|
| pull_request | 170 | 18 | 0 | 64 | 252 |
| push | 80 | 14 | 45 | 0 | 139 |

The intended short-circuits fire on **77/391 test runs (19.7%)**; 59 of the 64 failed/unstarted scope paths
failed PR-record lint, and five did not execute classification. Failed scope is not a saving mechanism.
Main reuse is **45/139 (32.4%)**, or 45/125 non-backlog pushes (36%). In the earlier sample it was
22/33 pushes (66.7%). Of the 80 recent main fallbacks, **78 explicitly report a tested-tree mismatch outside
the permitted backlog exception**; two are not merge pushes. Fourteen backlog paths also retain the initial
“not a merge push” placeholder proof, so that string alone is not a fallback count. High merge throughput
makes tested PR trees stale; this is the safety check doing its job, not permission/API failure.

Duplication and wasted work:

- October has **26 SHAs with both push and PR test runs**, all on October 5–6 (53 runs). This historical
  duplication predates the main-only push filter (`927eb0ba`); **none occur in the recent window**. Removing
  today's main trigger would discard required platform evidence.
- **52 PR head SHAs have two distinct test run IDs**. Every first run failed in scope, before the matrix;
  those first runs cost only **$0.624** together. These republications are not 52 duplicate full suites.
- Four recent runs have repeat attempts (three attempt-2, one attempt-5), seven extra attempts in total.
  Executed jobs from non-first attempts cost **$3.24**. October overall has 33 rerun run IDs and 38 extra attempts.
- **15 PR runs were cancelled**, consistent with superseding pushes; estimated cost $9.82. Cancellation cause
  is not exposed in the job snapshot, so this is an upper bound on superseded-run cost, not proof for all 15.
- The one cancelled main run, **`40952369257`, macOS job `123723661559`**, ran 360.5 minutes, contributing
  361 rounded macOS minutes ($22.38). It had no job timeout below the six-hour default. A 30-minute limit would
  bound that replay to $1.86, saving about **$20.52**. The underlying stuck test is not diagnosed by this audit.

Suite growth is measurable in first-parent main snapshots:

| UTC day end | Top-level test files | Literal top-level `test(` calls (not runtime cases) |
|---|---:|---:|
| October 17 | 105 | 1,726 |
| October 21 | 118 | 2,016 |
| October 25 | 148 | 2,681 |
| October 28 | 175 | 3,022 |
| October 29 | 192 | 3,328 |
| October 30 | 197 | 3,448 |

The earlier 96-run sample's macOS median/p90 is **7.74/10.10 min**, versus **11.87/13.33** recently;
Linux shard medians rose from **8.68/10.42/7.93** to **13.20/15.27/11.42**. Historical research measured a
6.3-minute macOS median on October 13–24 ([test reliability](test-reliability.md#ci-runner-minutes-on-red-and-re-run-attempts)).
Runtime counts corroborate the source inventory: successful macOS runs `39696559052` (October 21),
`40788420754` (October 28) and `41051608001` (October 30) report **2,827 → 4,899 → 5,666 tests**, with functional
steps of **6.16 → 10.88 → 13.81 minutes**. All three report five execution units and four test workers. Their image
versions differ, so this is not a controlled image-performance experiment; there is no observed concurrency reduction.

## Does macOS earn its keep?

Yes as a platform check; the evidence does not establish that every PR revision needs it. Of 253 executed
recent macOS jobs, 212 succeeded, 30 failed and 11 were cancelled. **Eight failed attempts had all three Ubuntu
shards green: three PRs and five main pushes.** Failure logs show:

| Runs (job IDs retained in JSON) | macOS-only failure |
|---|---|
| `40825865649`, `40827546520`, `40827947151` (PR); `40829163780`, `40848438563` (main) | REFRESH signal/descendant fixture: `child started` assertion in `refresh-check-timeout.test.mjs` |
| `40800541611` (main) | Installer elapsed-frame timing assertion in `install.test.mjs` |
| `41035761218` (main) | Seedling hangup returned `landing` instead of `declined` |
| `41046697328` (main) | Acceptance timeout's owned child still writing |

The first six are timing/readiness assertions; the last two concern behavior and need defect-versus-fixture
triage. “Only macOS failed” does not itself prove an OS-specific product defect. Earlier retained history
includes macOS `pgrep` errors on non-UTF-8 process arguments and teardown `EPERM` behavior
([test reliability](test-reliability.md)); Linux cannot validate the BSD process tools. Native AppleScript compile
checks in `tests/agent-deck.test.mjs` explicitly skip off Darwin, and the confinement implementation differs
between macOS Seatbelt and Linux Bubblewrap. Linux zsh parsing is useful but cannot replace these checks.

Main-only catches these issues **after merge**, temporarily leaving main red and blocking dependent work through
the green-base gate. Nightly catches them up to a day later, with multiple merged changes to bisect. A label-only
policy can miss them indefinitely when the label is omitted. The preserved main and merge-group checks retain
full platform evidence; backlog inheritance and the exact-tree proof judge remain unchanged.

## Revised options and cost model

All amounts are USD. The projections replay October 29–30 **15 times for 30 days**, at $0.006/Linux minute and
$0.062/macOS minute; these are gross stress scenarios, not the invoice or a forecast. October 30 was curtailed
by the halt. Preserve measured reuse and volume unless the scenario explicitly changes them. Included usage
is shared across the account and must be deducted once, only when actually available. Hardware, electricity,
maintenance, taxes, other repositories and Entire agents are additional.
[Current GitHub prices](https://docs.github.com/en/billing/reference/actions-runner-pricing).

| Scenario | Gross/month | Assumptions / status |
|---|---:|---|
| Observed placement, no caps | $4,233.18 | 11,499 Linux + 3,439 Mac rounded minutes per two days |
| **Prepared default: per-PR Mac + caps, variable unset** | **$3,925.35** | Mac becomes 3,108 minutes by replacing the 361-minute hang with 30; no other saving assumed |
| Qualified owned Mac, same placement | **$1,034.91 + owned-Mac costs** | All Mac work leaves hosted billing; all 11,499 Linux minutes remain; 73.6% lower hosted spend than capped default |
| Owned Mac with 10% hosted Mac fallback by minutes | $1,323.95 + owned-Mac costs | $1,034.91 + 0.10 × $2,890.44; fallback is manual and needs paid capacity |
| Owned Mac, hypothetically 25% less Linux runtime | $776.18 + owned costs | Sensitivity only; no such measured saving yet |
| Owned Mac, hypothetically 50% less Linux runtime | $517.46 + owned costs | Sensitivity only; validation coverage must stay complete |
| Owned Mac and owned Linux suite workers, hosted control/backlog jobs retained | $108.99 + both fleets' costs | Removes 10,288 of 11,499 Linux minutes; **unimplemented and unqualified** |
| Main-only Mac rollback + caps (superseded) | $2,645.25 | 13,344 Linux + 1,553 Mac minutes; lost PR platform proof adds 45 full main runs; not selected |

The owned-Mac saving is `3,108 × 15 × $0.062 = $2,890.44`; remaining Linux is
`11,499 × 15 × $0.006 = $1,034.91`. Moving Linux suites would leave `1,211 × 15 × $0.006 = $108.99`,
but this is a cash-cost floor before machine costs, not a purchase recommendation. A $100 cash target is not
met even by that gross control-job scenario without shared allowance or further optimization. Agree the target
and available allowance with the operator; do not reinterpret these scenarios as spending authorization.

For comparison, merely substituting another hosted Linux service at the same $0.006/minute cannot reduce
compute cost without a measured runtime improvement. Reducing shards does not divide total work by three.
Caches may save dependency/setup work but are not evidence that a code tree passed. The small PR-body workflow
cost only $1.76 in two days: optimizing its unchanged-body path is deferred behind suite runtime and safe reuse.

## Owned-runner capacity and operational gate

The 253 executed Mac jobs consumed 55.20 wall hours in the two-day window. Capping each at 30 minutes yields
**49.70 wall hours** (51.8 rounded billing hours). One same-speed slot at 100% uptime supplies only 48 hours:
104% utilization before clean-image provisioning, bursts or outages. At a proposed maximum 70% utilization,
one slot needs at least `49.70 / (48 × 0.70) = 1.48×` end-to-end speedup even if always available. At only 12 hours
availability per day it needs 2.96×. Two independent same-speed slots would average 52% each; sharing one CPU
pool does not establish that throughput. Do not activate based on core count alone.

Qualification must record whole-job p50/p95, burst queue waits, rebuild time, peak RAM/disk, actual test
concurrency, image/architecture, failure/cancellation cleanup and hosted-equivalent results. Linux suites alone
consume 171.5 rounded runner-hours per two days, requiring at least 3.6 same-speed slots at 100% utilization
before overhead; remote Linux capacity needs its own plan. Current job timings are not machine benchmarks.

Use [BATCH's runner procedure](../BATCH.md#ci-concurrency-budget) for isolation and fallback. A private repo is not
a sandbox. `--ephemeral` unregisters after a job; a controller must rebuild the actual environment, prevent
exposure of credentials, home directories and networks, ship logs outside it, and re-register a replacement. Keep main/PR runner
trust boundaries and cache isolation explicit. GitHub's
[ephemeral runner guidance](https://docs.github.com/en/actions/reference/runners/self-hosted-runners#ephemeral-runners-for-autoscaling)
and [security guidance](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)
are the reference. No availability or safe capacity on an owned machine has been demonstrated here.

An offline label has no automatic hosted failover. The 30-minute job bound starts with execution, not while
queued; GitHub can queue for 24 hours. The hosted aggregate waits, and the base gate must remain pending.
The operator handles existing queued runs separately after restoring the hosted label. No standing admin token
or runner-status probe is added to untrusted PR jobs. Hosted fallback cannot bypass the current billing halt.

## Avoiding repeated validation without accepting a different tree

The 78 mismatches are not failures to fix by weakening the judge. Keep the existing tested merge commit/tree,
run/attempt, complete platform-job and artifact checks; ambiguity, red, expired or unavailable proof must run
the full path or remain pending. A green PR head SHA alone does not identify its tested synthetic merge tree.

Ranked follow-up proposals (not implemented):

1. **Reduce avoidable churn and measure it.** Complete local scoped checks and the PR record before publication;
   push only changed code, cancel superseded PR work, and distinguish small scope republications from full-suite
   duplicates. Preserve main's non-cancelling evidence chain. Baseline cost per landed change and useful job-minute
   counts, not raw workflow count.
2. **Benchmark and optimize actual suite hotspots.** Use retained timings to target repeated fixture setup,
   process readiness and the observed hang; keep native Mac coverage. Accept improvements only with whole-gate
   runtime and flake-rate evidence. No blanket doc skip: tests read repository docs/backlog fixtures.
3. **Test the intended landing tree once.** A queue/serialized landing design could validate its actual combined
   tree, then reuse that exact tree on push. Refreshing a stale PR against main can instead create another full
   run, so model net executions before changing policy. Queue enablement and any aggregate/proof changes need a
   separate authorized implementation. Multi-PR groups are new trees and need their own validation.
4. **Extend proof coverage only with a versioned contract.** Bind source tree, workflow/test dependencies,
   platform/image class, relevant external inputs, provenance, run attempts and freshness. Exact tree equality
   is necessary but cannot certify changed external services or environment. Never copy status from a different
   tree, accept missing Mac jobs or broaden the backlog exception into arbitrary source equivalence.

## Phase 0 status and owner actions

Read-only refresh on October 31: `test` and PR-body workflows are `active`; latest test run `41059421568`
(head `434adbea358cf17660fba854f2d953435c95d6b7`) has failed unstarted `scope` and `ci-ok` jobs. Scope check
`124075110928` reports a payment/spending-limit restriction. Enabled workflows do not prove billing capacity.
The annotation does not distinguish a failed payment from budget exhaustion; the operator reported the latter.
Hosted suite-green remains **pending**. No new workflow was dispatched to probe the account.

Prepared: variable default, platform preflight, 30/10/5-minute limits, tests, retained billing/run evidence,
capacity/fallback procedure and unchanged validation policy. Still operationally pending:

- Owner inspects the actual budget scope, stop setting, creation date, shared allowance and alert delivery;
  authorizes any billing/workflow change and a bounded validation window. This document sets no budget.
- Obtain successful final-head `ci-ok` evidence before any merge. Opening the PR is required to request that
  check; do not wait for it before publication or bypass it while halted.
- Owner selects dedicated capacity/isolation and approves runner registration/variable changes only after
  qualification. Keep per-PR Mac while comparing runner classes. Linux cost reduction remains separate work.
- After deployment, sample seven days and reconcile the next invoice: hosted and owned costs, successful merges,
  retries, cancellations, reuse eligibility, p95 queue delay and defect/flake rate. At least 50% lower cost per
  landed change is a proposed success gate, not yet measured; an acceptable absolute spend ceiling also needs
  owner agreement. Do not begin Entire pilots before this preparation is reviewed.

## Reproduction and local validation

The evidence JSON retains run IDs, SHAs, event/attempt metadata, per-job seconds and rounded minutes, daily
billing rows with the comparison repository anonymized, main proof reasons and historical test counts.
The source organization/repository can be read from this checkout's remote; no account identifier is embedded.
Fetch with `gh run list` for a quick view, but use paginated REST for the full inventory:

```sh
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
owner=${repo%/*}
gh api "organizations/$owner/settings/billing/usage?year=2026&month=10"
# Repeat for 01..10, 11..20, 21..24, 25..28, 29..31; each range has fewer than 1,000 runs.
gh api --paginate --slurp "repos/$repo/actions/runs?per_page=100&created=2026-10-29..2026-10-31"
# Substitute a retained run ID, and a retained job ID for the logs endpoint.
gh api "repos/$repo/actions/runs/40952369257/timing"
gh api --paginate --slurp "repos/$repo/actions/runs/40952369257/jobs?filter=all&per_page=100"
```

Local validation is recorded in the PR body after the final change: `orbit test affected`, its listed test
files, explicit platform-evidence/generality checks, actionlint and strict YAML parsing. Hosted suite-green
remains **pending** until the final head's required `ci-ok` succeeds; record its run ID, SHA and result in that
body without an evidence-only commit. `ci-ok` remains one non-matrix `always()` job with the same dependencies
and no workflow paths filter. Existing truth-table tests exercise both `MACOS_ON_PR` settings and reject failed,
cancelled or unexpectedly skipped dependencies. The new preflight test rejects a non-Mac custom runner.
A scheduler/account halt can prevent any job starting; `always()` cannot override billing enforcement.
