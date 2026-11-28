# Validation after optimisation — measurement snapshot

**Status: final report for RS-MVA7HZQGJ4PK; release qualification remains insufficient.**
The original snapshot ends 2026-10-18 06:40 UTC, after PR #413's first hosted run.
A separate closeout supplement follows #413 through its 23:23:32 UTC merge. Main source
revision is `a47d8f5`; at that cutoff #413 was draft with local AC2 unmet. No post-change qualification
program stage has run. This report preserves those limits rather than treating hosted
success as local acceptance. The companion [JSON](validation-after-optimisation.json)
contains PR/run/job/step records, per-file timings, cohort membership, calculations,
local-attempt references and source hashes. The [outside-report comparison](validation-after-optimisation-options-comparison.md)
scores the independent review before any options are selected.

## Sources and method

The primary observation window is landed C3, **2026-10-17 10:07:22 through
2026-10-18 06:40 UTC**, after dependencies and installed coordination. The wider
retrospective inventory covers 2026-10-16 00:00 through the same cutoff for baseline
and transition comparisons.
API collection at 11:30 UTC returned 81 runs: 47 pull-request, 34 push, **zero
merge-group**. All returned runs were created by 06:26:43. Selected delivery PRs
are #389–#413, including documentation, failures, WONTFIX, exception and unmerged
work, not just successes. Raw API responses and 37 job logs are retained with
SHA-256 manifests in the configured ideas directory, `validation-closeout-2026-10-18/sources/`.
The JSON's `source_manifest` identifies each file; API job IDs are durable lookup
keys. No capacity benchmark or extra full suite was run to manufacture observations.

Definitions follow [delivery-baseline.md:35](delivery-baseline.md): a CI
attempt is a non-cancelled pull-request publication, including a fix-up or closure
push; GitHub's `run_attempt` is a separate rerun counter. API seconds are not
subsecond measurements. `run_to_ci_ok_s` starts at Actions run creation, **not push**.
Push-to-check time is reported only where the worker recorded the push. Job queue
is job-created to job-started; run-created to a dependent job's start also includes
workflow dependency time and must not be labelled runner queue. Parallel shard
seconds are not added to critical-path wall time. Percentiles use nearest rank.

Configuration changes are retained explicitly:

- #389–#393 are transitional configurations, each measured separately.
- C0: installed suite slot and original evidence scheme after checkpoint B.
- C1: needrestart suspension (#397); #399's fixture repair is a separate change.
- C2: verified tested-tree proof and required PR macOS (#400), activated at C.
- C3 candidate: #404's two publications; landed C3 starts after its merge. Sharding
  inputs/reporting changed, not the algorithm, concurrency or platform placement.

Fixture revisions continue changing inside C3. This is a configuration-labelled
observational series, not a same-revision causal experiment. One early fixture
repair record also called itself C2; here C2 always denotes #400's workflow change,
and that repair remains identified by #399/its revision.

## Observed delivery

Across selected PRs there are 31 successful full-suite publications, range
546–826 seconds, median **721**, nearest-rank p90 **792**. Zero met 300 seconds.
This mixed-configuration description is not a before/after effect estimate.

After C3 landed, 12 full-suite publications from #405–#413 range **589–780 s**,
median **729**, p90 **766**. They include the open evidence PR #406, investigated
#408, exception #412 and unaccepted #413. The accepted implementation subset is
four PRs (#405, #407, #409, #411), six publications, median **739 s**; four accepted
units cannot establish the ten-unit quality measure. The fast backlog-only run
39081906497 (#410, 57 s) is retained separately and excluded from full-suite speed.

| PR / run | Ubuntu functional s, shard 1 / 2 | macOS functional s | audit s, shard 1 | run-created → ci-ok s |
|---|---:|---:|---:|---:|
| #402 / 39014715660, C2 | 536 / 570 | 382 | 4 | 622 |
| #404 / 39022647769, C3 candidate final | 671 / 569 | 371 | 77 | 826 |
| #405 / 39025312548 | 445 / 538 | 373 | 16 | 589 |
| #407 / 39027681524 | 605 / 659 | 410 | 50 | 734 |
| #409 / 39031089836 | 696 / 658 | 472 | 1 | 780 |
| #411 / 39100992661 | 678 / 627 | 416 | 6 | 766 |
| #412 / 39097977740, exception/open task | 667 / 666 | 392 | 1 | 749 |
| #413 / 39104053210, draft/unaccepted | 674 / 679 | 409 | 0 | 756 |

#404's recorded final push-to-ci-ok was **830.170 s**, versus 826 s from run creation;
its ci-ok-to-merge was 186 s, including evidence inspection/publication. The second
sample record for #405 is preserved by PR #406; its 589 s is run-to-check, not the
previously relayed 593 s. Do not derive a precise push time from a commit timestamp.

The 36 executed test jobs in landed C3 queued **1–5 s**, median 2 s. That supports
no runner-count shortage in this window. It says nothing conclusive about whether
faster individual processors could help CPU-heavy tests.

## What changed and what remains expensive

**Setup improvement is observed.** F1's install step fell from 104–106 s to 13–15 s
(91–92 s per shard), with the suspension message and confinement coverage preserved
(PR #397, runs 38999794396/39000664983, repository CI evidence). Since shards overlap,
that is roughly one setup interval off a PR's critical path, not two intervals.

**Post-merge duplication is removed on observed matching trees.** Eleven main runs
from #400 onward used `reuse-verified`; merge-to-main-ci-ok is **25–34 s**, median
29 s. #400 run 39009350500 took 33 s; #411 run 39101818965 took 29 s. Earlier #391–#393
waited about 7.5–8 minutes for post-merge macOS. PR-side macOS now supplies the proof
before merge; this is evidence of removing that serial wait, not a controlled estimate
of total delivery improvement. Backlog-only #410's 54 s main run is distinct.

**Execution remains dominant.** Ubuntu per-file sums in final #405/#407/#409/#411/#413
are 976.4/1256.1/1344.3/1295.7/1344.1 s. Program and program-check contribute
38.5–40.6% in these runs. Their 453.4/1097.9 s share in #402 was 41.3%. The final
#411 files take 306.3 and 219.2 s; the former alone exceeds five minutes.
All selected Ubuntu logs print parallelism 2, and file sums closely track functional
wall time. The runner command adds no explicit concurrency flag
([ci-shard.mjs:43](../../tests/helpers/ci-shard.mjs)).

The outside review's proposed mechanism is plausible and partly verified in code:
CLI `init` invokes the program dry run before `initProgram`
([program.mjs:621](../../chain/program.mjs)), whereas the exported function
checks and initializes directly ([program.mjs:143](../../chain/program.mjs)).
Its 13 s/59-process microbenchmark and allocation of roughly 400 s to dry runs are
**outside evidence**, not independently reproduced #14 measurements. Per-file totals
do not prove that allocation or the proposed A1 savings. Likewise, the nested runner
executes three files and checks the protected repository remains unchanged
([chain-isolation.test.mjs:14](../../tests/chain-isolation.test.mjs)); reducing it
needs equivalent isolation assertions, not merely a shorter run.

**Acceptance audit can bound the gate.** In #404 final, shard 1 took 807 s including
77 s audit; shard 2 took 590 s. The audit therefore added its interval to the critical
path in that observation. In #405, the 16 s audit fit behind the slower second shard.
#407's 50 s audit also matters: shard 1 ended 33 s after shard 2. Record this overlap,
not a universal 77 s tax. The audit deliberately executes criterion commands in
addition to suite coverage; it does not rerun `npm test`
([acceptance_evidence.mjs:14](../../ops/acceptance_evidence.mjs)).

## Quality, acceptance and local contention

Fifteen accepted implementation PRs (#389–#393, #395, #397, #399, #400, #402, #404,
#405, #407, #409, #411) required **22 publications / 15 = 1.467 attempts per PR**.
The latest ten accepted PRs, listed in JSON, required **15 / 10 = 1.50**, exceeding
1.35. Both cohorts span configuration changes. Landed C3 alone has **6 / 4 = 1.50**,
which is underfilled for the ten-unit measure. Every selected GitHub run has
`run_attempt: 1`; zero GitHub reruns does not mean zero repeated validation.

The two hosted reds on #389 and #391 were platform defects repaired by changed code;
#397's post-merge macOS race was repaired separately in #399. Evidence/closure
publications added green runs to #397/#400/#404. #411 had three publications while
local blockers were investigated and main was integrated. #412's three publications
include an unauthorized closure later reversed, not three accepted units.

#10 was already addressed and closed WONTFIX through #410; count no new implementation.
#412 merged under its explicitly limited exception, with T-MV72Z1BV9W7Q still open.
#411's later green local log on `d2f3ef4` contains that repair and can support a separate
verified closure; no automatic closure is claimed here. #413 remains unmerged:
2392/2393 locally, retained holder record, despite green hosted coverage. The earlier
pgrep exit-3 failure remains unexplained. These outcomes are not discarded as noise.

Local examples: #405 697.603 s, #407 703.466 s, #409 699.892 s; #411 failed at
712.975/703.809 s and passed after integration at 758.183 s; #412 failed at
843.804/809.741 s; #413 failed at 750.921 s. Full attempts and command/environment
settings remain in the referenced repository JSONL/Markdown and PR records. Local
hosted differences include Node version, tool availability and existing platform
skips. Successful hosted coverage cannot replace an expressly local acceptance gate.

The slot serialized recorded full suites; #413's outer slot had no queued competitor
and released normally. Its fixture's holder failure is separate. The maximum sampled
process count was 739 at 06:15:34.152 UTC (load 57.472); maximum sampled load was
61.565 at 06:16:34.252 (661 processes). Later ancestry captures show both suite and
external activity, but identify neither peak contributors nor the failed fixture.
One suite slot does not serialize all process-heavy work; these observations do not
establish the failure's cause.

A subsequent bounded investigation is outside the fixed measurement window. Fixture
teardown had deleted the original inner holder and events, so historical ownership
remains unknown. Injecting an owned child between the final group snapshots reproduced
the symptom on both parent and PR code; ordinary delayed removal did not. The original
fixture spawns no such child. This establishes a possible mechanism, not historical
attribution or independence from the probe change. No runtime repair or AC2 pass follows.
Source: the worker's `T-MV9BHCOQA6VR-holder-investigation.md`, sections "What is known",
"Source constraints and controlled comparison" and "What the host contention evidence
establishes", preserved with hashes under `validation-closeout-2026-10-18/diagnostics/`.

Post-window update (19 October local date): one authorised diagnostic full suite on
`b9df9b751c08a936896990fe249dad0f6f9a5d69` passed 2393/2393, zero skips or cancellations,
in 716.079 s wall (715.303 s Node), 18 October 22:34:19–22:46:15 UTC. It used ordinary
concurrency and the installed side slot, with no stressor or preload. The only added
executable change captures evidence after the original holder assertion fails; normal
assertion and teardown remain intact. Controlled failure and evidence-write failure
checks verified capture without masking the assertion. The holder case passed and
produced no capture, leaving the historical cause and possible indirect contribution
from the probe change unresolved. The outer slot acquired and released normally.

After reviewing the task wording, exact diff, ledger and full log, the coordinator
accepted this as the literal local whole-suite criterion for the probe task, alongside
its independent controlled AC1 regression. This is not evidence of a holder repair,
independence, or the broader release gate. The prior failed suite and separate holder
task remain. Final-revision hosted validation and normal merge subsequently passed. This
local diagnostic suite is not another hosted publication or accepted unit. The
closeout supplement counts #413 once as an accepted task and all three of its hosted
publications; the original fixed-window cohort remains unchanged. Source: the worker's `T-MV9BHCOQA6VR-diagnostic-suite.jsonl`, attempt 25;
durable log SHA-256 `59d1740f086d9ee20ace70fe4a59376c0d0d5b6d651aaa959e33793739c4b56a`.

The closing publication on `96f2e3e` passed all required jobs in run `39174030707`,
but its proof was rejected with `merge-tree mismatch`. The artifact recorded base
`a47d8f5`, while tested merge `5d8ac56e6f7ec08670a13c3a3782cf96f2fad29a` actually has
first parent `681059a` and tree `bb90f70f8e56c99aff0ad810c3e7923cd669731e`.
Reconstructing from the recorded base gives `5925c990db393863b75d7a1a4782399d7c511a98`;
reconstructing from the actual first parent gives the tested tree. The workflow's
record step reads base from the PR event, separately from the checked-out tree.
The intervening main change is only F2's evidence document (#406). Normal integration
resolved the mismatch without any executable delta from the local-tested revision.
Fresh run `39175329428` passed all platforms and verified proof before normal merge
`ab6aa90bf532d6c092b5f6bda15319f9dfdbe99f` at 23:23:32 UTC. No proof bypass, runtime
repair or additional local full suite was used for that documentation-only integration.
Main run `39176322191` then passed via verified reuse in 30 seconds, without new
platform executions; the installed verdict was green on the final PR proof.
This is a new
post-window fail-closed provenance observation, not a change to the window's zero
fallback result or an additional accepted unit. Sources: run `39174030707`, the
fetched merge object and its two local `git merge-tree --write-tree` reconstructions.

The closeout supplement counts all three #413 publications, including the rejected
proof; no earlier failure disappears. The selected C3 series now has 14 full-suite
publications (median 729 s, p90 766 s, range 589–780 s). Five accepted C3 implementation
units account for nine publications; this remains too few for the ten-unit measure.
Across configurations, sixteen accepted implementation units used 25 publications.
The latest ten are #397, #399, #400, #402, #404, #405, #407, #409, #411 and #413:
**17/10 = 1.70**, versus 1.50 at the earlier cutoff. #414's own report CI is not an
implementation observation. The new #413 publications took 750 and 716 seconds from
run creation to ci-ok; the final recorded push-to-ci-ok was 723.778 seconds and
ci-ok-to-merge 115 seconds. Source: JSON `closeout_supplement`, raw job/run records
`39174030707` and `39175329428`, and #413's final publication/merge timestamps.

In the original window, ten final post-audit task closures are visible in the inspected
logs plus the initial #393 audit (eleven in total, below twenty). The closeout adds
#413 as one further audited closure, not two units for its two closing-publication
audit records; the total remains below twenty. A logged record is not a new independent
unit or proof of the twenty-unit release threshold. Empty audit outputs on #408/#412/
#413's first publication and missing audit paths on reuse/backlog pushes do not count as accepted coverage.

## Throughput and baseline limits

The completed preceding program report records 15/15 accepted units, one PR attempt
each, 22 h 12 min elapsed and 10 h 6 min in stage-boundary holds
([program report](../../batches/2026-10-15-1/REPORT.md)). That is about 0.676 units per
elapsed hour, not an attended coding rate; its 15-unit result predates these changes.
The [baseline record](../plans/validation-delivery/BASELINE-current-program.json)
is refreshed from that landed report and retains its earlier 14/15 snapshot. Its
fifteen PRs are independently joined to run/job records in the companion JSON: one
successful publication each, run-to-ci-ok 547–733 s, median **663 s**, p90 **729 s**
(runs 38681499266 through 38837003111, full IDs in `baseline_PR_runs`).
The corresponding landed-C3 median is 729 s, **66 s / 10.0% higher**. This does not
show an execution-speed improvement; changed tasks, test counts and fixtures prevent
attributing the difference to a single change. Both windows have zero sub-five-minute
full-suite PRs.
Two accepted program units routed unfinished research, another denominator difference.

The PR-window calendar rate is **15 / 47.645 h = 0.315 accepted units/h** across
configurations (first PR creation 16 October 06:09:41 to final accepted merge
18 October 05:48:24). Landed C3 is **4 / 19.259 h = 0.208 units/h**
(17 October 10:32:52 to that merge). These exclude work before the first PR and
include breaks and overlapping side work; they are not attended rates or comparable
to the program’s stage-start denominator.

This manual window lacks consistent dispatch, claim and operator-response timestamps.
Known overnight breaks remain breaks; other gaps remain unattributed. PR creation
is not a substitute for dispatch. The four accepted landed-C3 units span #405 PR
creation to #411 merge, but overlapping #10/#12 work, investigations, side tasks and
breaks prevent a like-for-like accepted-work-per-attended-hour comparison. JSON keeps
PR creation/merge times for reproducible calendar spans; merge-to-next-work and
causal allocation of inter-task idle time remain unknown. No claim of reduced end-to-end
unit time or program throughput follows from faster setup or reuse alone.

## Decision

**Insufficient-evidence for release/qualification; sufficient diagnosis to propose a
bounded next investigation, not to buy capacity.** The bottleneck observed is test
execution and repeated validation, with occasional audit work on the critical path,
not runner queueing. Zero full-suite PRs met five minutes. The 1.35 attempts measure
is exceeded in the latest ten accepted mixed-configuration units (1.70 at closeout;
1.50 at the original cutoff); homogeneous C3 has only five accepted units. No complete post-change program stage, no-stall
qualification or twenty-unit audit observation exists. EN-MV9GSKJYWB8L remains blocked;
self-hosting remains deferred. No VM or larger-runner purchase is selected.

The operator approved closing this measurement and #15's documentation first on
19 October. Final Socrates S2 is complete; finish the tasks' own validation, then select bounded
follow-ups from the combined evidence. The operator owns that selection; the
coordinator prepares separately scoped work and the qualification plan after it.
Existing task BF-MV99IN272TUE must be addressed before an unattended program.
Qualification is deferred, not passed: run it
only after selected improvements, the program reporting blocker and a reviewed finite
launch plan are addressed. Do not substitute a dry run for a real qualification stage or silently choose
program caps for this uncapped manual effort. An insufficient result does not authorize
removing local suites, narrowing coverage or changing macOS placement.

Separately, the comparison recommends operator consideration of A1 before scheduling
experiments, with preserved CLI refusal coverage and measured file/critical-path results;
D before a future unattended program if its boundary blocker remains. These are proposed
next steps, **not minted tasks or execution authority**. A cross-provider Socrates critique of the combined view is recorded with
[dispositions](../plans/validation-delivery/validation-decision/SOCRATES-S2-DISPOSITIONS.md).
It supports the provisional insufficient-evidence conclusion; it does not waive the
missing qualification or task acceptance checks. Final S2 accepted the insufficient-evidence decision subject to recorded corrections
and the tasks’ own validation. Its findings, scope limits and dispositions are preserved;
it does not certify release qualification.

## Remaining evidence and closeout

- Qualification is deferred by the operator's 19 October decision: no real post-change stage has run. Its speed, no-stall and platform gate remains required before the conditional release.
- Missing dispatch/claim, operator-response and merge-to-next-work observations remain unknown; the report explains their effect on throughput comparisons rather than inventing values.
- The homogeneous ten-unit and twenty-unit audit samples remain incomplete. The observed mixed latest-ten measure fails 1.35.
- Final S2 reviewed the combined view and approved deferral; it supplies no missing measurements and waives no task validation.
- #14's required local suite/CI and #15's own documentation and validation are closeout obligations, recorded in their task evidence. No runtime/capacity option is started by this report.
