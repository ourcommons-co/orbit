# Overlapping the local full suite with pull request CI

Study for RS-MVEUZHJ0KP7D, 2026-10-19. Original source revision:
`857cd254ec30057e552f26b526683d135a98f694`; refreshed after PR #429 at
`a2600108f75921dcc2542f140f3c3141010015c2`. **Recommendation: defer a briefs-only rollout.**
A draft pull request can hold the merge, but honest task closure changes the PR head after local green.
Today's CI then runs the full matrix again. The tempting maximum-of-two-times saving is a conditional upper
bound, not a saving this brief change can deliver under the present acceptance protocol.

This is a recommendation, not an execution brief. No brief, workflow, acceptance rule or release gate changes.
The [next-steps plan](../plans/validation-delivery/next-steps/PLAN.md) supplied the hypothesis; the study tests it
against the shipped sources and existing timings. No benchmark or measurement suite was run. The study's own
required validation is not part of its timing sample.

## Historical status after the affected-test rollout

The current/proposed order below is the 2026-10-19 snapshot, not today's execution brief. The operator
released EN-MV9GSKJYWB8L on 2026-10-20; the shipped [unit loop](../BATCH.md#4-the-unit-loop) now runs affected
tests locally and uses final-head PR ci-ok as suite-green evidence. Branch closure is proposed until CI
passes; the PR body carries suite evidence, without a second publication solely to update its local mark.
The study's timings and critique remain the evidence for its original overlap proposal.

## Current order

For ordinary backlog work, the order is:

```text
edit + targeted checks → wait for local slot → local full suite
→ mark criteria and close task → commit + push + PR → CI → merge
```

- `chain/briefs/BACKLOG-UNIT.md`, steps 5–6, requires the full suite after the last change, then criterion marks.
- `chain/briefs/AGENT.md`, section 3 steps 1–6, orders suite, closure, cursor, push, PR and landing. The full-suite
  result is reused for suite-green criteria; there is no second local run just to discharge the same criterion.
- `ops/task_brief.mjs` emits the same finishing obligations for manual Ops dispatch, using side priority.
- `plugin/lib/autonomy.mjs` emits yolo's instruction to queue auto-merge at once when required checks exist.
  That is safe in this order because the local result precedes the PR. `AGENTS.md` requires `ci-ok` on main;
  a program's merge authority and successor handover constraints remain additional requirements.

For Orbit the local command is `orbit load run --priority program -- npm test` in a BATCH unit, or
`orbit load run --priority side -- npm test` for a manual Ops task. A task's explicit environment requirements
still apply. `package.json` defines `npm test` over the full test-file glob. `ops/load.mjs` serialises participating
heavy commands across the user account; program requests rank before side requests, with FIFO within priority.
Side commands also use niceness 10. The slot does not serialise every unrelated process on the machine.

The closure is part of the same PR. `ops/acceptance_evidence.mjs` discovers newly archived DONE tasks from the
base-to-head diff; `.github/workflows/test.yml` runs their audit after Ubuntu shard 1's suite. A PR published
with its task still open has no closure to audit for that task.

After #429, the hosted matrix has **three Ubuntu shards and macOS**. `AGENTS.md` and `docs/BATCH.md` describe
that configuration, and `chain/base-verdict.mjs` requires all three Ubuntu executions plus macOS in its proof.
The acceptance audit still runs on Ubuntu shard 1 only. The change shortens one recorded hosted run; it does
not change the whole-PR scope classification, closure audit, merge hold or cross-head proof boundary below.

## Proposed order

**Proposed, not authorised by this study:** publish a draft PR after targeted checks, keep it draft while the
local full suite waits for the slot and runs, then release the merge only with local and hosted evidence.

```text
                              ┌→ slot wait → local full suite ─┐
edit + targeted checks → draft PR                             ├→ acceptance + merge
                              └→ PR full CI ──────────────────┘
```

This diagram omits the closure commit. Restoring it yields the safe sequence available with today's audit:

1. Commit the implementation and completed non-suite criteria, leaving the task open and suite-green unmarked.
   Push and create the PR as a draft; record local validation as pending, including while queued for the slot.
2. Run the same local full command through the same priority slot while the draft's CI runs. Freeze the tested
   files; record the local revision/tree, exact command/environment, exit, timestamps and log location.
3. On local green, mark suite-green and close the task with the existing backlog CLI. Commit those changes to
   the same branch and push. Do not assert DONE or suite-green in the first commit in anticipation of a pass.
4. Keep the PR draft until the **closing head's** CI and acceptance record have been examined. Only then apply
   the merge release in the next section. A new code, test, dependency, brief or workflow change invalidates the
   corresponding evidence and requires fresh validation; an integrated base must be assessed too.

**The closure commit defeats the simple saving.** For PR scope, `.github/workflows/test.yml` uses
`git diff --name-only "$BASE...$HEAD"`, not the diff from the previous head. A last commit touching only backlog
does not make an implementation PR backlog-only. The full matrix and closure audit run again, and an unfinished
earlier run is cancelled by the branch concurrency policy. Verified tested-tree reuse is selected for main
pushes, not a shortcut for this changed PR head. A green earlier head cannot be relabelled as the closing head.
This is not just a source inference: the [A1 record](../../backlog/archive/ch-mvemuce0j54r.md), Measured, says its
closing commit changed only backlog files and still had its own hosted run. Its whole PR also contained tests.

The current briefs already place marks and closure after the full suite. They also say a file changed after
the suite needs another run. Treating only the mandated marks/closure as administrative work is the existing
ordering tension, not a licence to exempt arbitrary documents, backlog content or base integrations. Even if
that narrow handling is retained, the extra hosted run remains. A literal additional local run only worsens
the estimate. Any future implementation must specify and test this boundary rather than silently broadening it.

Closing provisionally before local green, omitting the closure audit, merging an open task and closing it in a
second PR, or accepting an old-head run would each change an acceptance invariant. None is a briefs-only
solution. A runner-produced audit of pending closures or verified cross-head evidence reuse would need a
separate design and trust review; this study does not recommend building either without that work.

## What must still hold

| Invariant | Requirement if overlap is revisited |
|---|---|
| Suite-green | Keep the task's check command, including `npm test` and any explicit environment. Require exit 0 from the local full suite. Retain the command, tested revision/tree, time and log; CI green cannot excuse local red. Preserve earlier failures. |
| Local load | Keep the one machine-wide slot and its cleanup/ownership rules in `ops/load.mjs`. BATCH uses program priority; manual Ops uses side. Targeted tests stay outside the slot. Do not bypass a queue, claim program priority for side work, or run a second full suite concurrently. |
| Hosted gate | Keep all required checks and platform coverage on the final head. `ci-ok` is distinct from local completion; local green is not CI green. Do not change macOS placement, shards or proof rules here. |
| Acceptance audit | Keep the runner-produced, revision-bound closure audit, the non-suite criterion checks and the suite dependency on the same revision's aggregate. `docs/BATCH.md` says the audit currently gates nothing: a failing criterion is a warning and row, not a failed `ci-ok`. The agent must still resolve an actual failed AC; an empty early audit is not accepted coverage. Do not promote the audit to a gate or change its twenty-unit measurement rule here. |
| Honest completion | No suite-green mark, DONE closure, accepted unit-end, dependent successor release or worktree deletion while local validation is pending, failed, cancelled or unknown. Preserve the plan's merge authority and existing queued-handover restrictions. |
| Known flakes | Record each red with command, revision, failing test, log and known task if any. A known flake remains a failed local run. Diagnose, make an evidenced fix and revalidate, or leave the task open and route an actual blocker under existing rules. No blind retry to manufacture green, no hosted substitution, no generalisation of an older operator exception. |
| Reversal | Preserve the existing **more than 1.35 CI attempts per PR over ten accepted units** rule in EN-MV9GSKJYWB8L. If overlap is ever trialled, apply the same ceiling to return to the serial order (the local full suite is already present), recording an agent decision. Count publications as well as reruns, retain failure causes and cancellations separately; do not exclude closure publications to make the ratio pass. This is a proposed application, not a claim that overlap or its monitor already ships. |

EN-MV9GSKJYWB8L remains BLOCKED. Its operator release requires a recorded qualifying program stage with full-suite
PR `ci-ok` under five minutes, no stalled runs and preserved platform evidence. Pure reordering that keeps both
pre-merge runs and their evidence would not remove the local gate, so that removal-specific qualification would
not logically be its prerequisite. **That does not authorise reordering now:** the current yolo rule conflicts
with the hold, and the closure/audit constraint has not been solved. Replacing local proof, changing audit trust
or removing the local hold cannot be smuggled through this distinction.

## Merge hold

**Proposed control: draft until local green, final-head CI green and acceptance checks complete.** Also delay
auto-merge; draft status supplies a server-side barrier that merely remembering not to queue lacks. A ready PR
with no auto-merge is weaker because another authorised actor can merge it while CI is green and local is pending.

GitHub documents that drafts cannot merge. The CLI supports creating a draft, marking ready, disabling auto-merge
and matching the head at the merge request. These are existing commands used in a proposed order, not new Orbit
interfaces. Sources checked 2026-10-19: [draft semantics](https://docs.github.com/en/pull-requests/reference/pull-requests#draft-pull-requests),
[create](https://cli.github.com/manual/gh_pr_create), [ready](https://cli.github.com/manual/gh_pr_ready),
[merge](https://cli.github.com/manual/gh_pr_merge). The current workflow has no draft exclusion and declares
`pull_request` without a types filter; opening and synchronising a draft can run it. Merely marking ready is not
a default trigger. See [workflow events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request).

| State / event | Proposed action |
|---|---|
| First publication | `gh pr create --draft` with the ordinary base/head/title/body arguments. Confirm `isDraft` and `headRefOid` with `gh pr view`. Do not queue auto-merge. |
| Local queued or running; CI green first | Stay draft. CI finishing does not release the local hold. |
| Local green first | Record the proof, mark/close honestly, push the closing head; stay draft for its CI and audit. |
| Local red, cancellation, slot timeout or session loss | Stay draft; preserve evidence and the open task. Cancellation/unknown is not green. A restart reads durable evidence for the current revision or repeats required validation; never infer success from the PR description alone. |
| CI red | Stay draft; inspect and fix within the existing two-round CI limit. A fix or base integration requires appropriate fresh local evidence, not the previous head's green. Still blocked after the allowed rounds: leave open and route. |
| Both green and all ACs satisfied | Re-read head and draft state, confirm merge authority, then `gh pr ready <pr>` followed by `gh pr merge <pr> --auto --merge --delete-branch --match-head-commit <sha>` for the verified closing head. Without required checks, retain the existing wait for all declared checks before ordinary merge. Native merge queues retain their own merge method and branch handling. |
| Further edit or push after release | Before changing the branch, disable auto-merge with `gh pr merge <pr> --disable-auto` and restore draft with `gh pr ready <pr> --undo`; confirm the hold before pushing. Refresh evidence before another release. |

The head-match flag prevents queuing against a head that already changed; it is not a lasting local-proof check
on every future head. Draft status also can be removed by an authorised actor. This proposal assumes one owning
agent and collaborators respecting the hold. A malicious or uncoordinated writer needs stronger enforced
protection, not a claim that draft is an immutable local-results gate. Recovery must leave the draft held; a
worker must quiesce its local process before handover. An unattended unit cannot hand over an accepted result
while the suite is still running.

### Where a later change would land, and who may decide

| Surface | Required change in a future approved implementation |
|---|---|
| `chain/briefs/AGENT.md`, section 3 | Separate early draft publication from acceptance/closure/merge; retain program priority, run boundary checks, merge grants, CI failure limits and recovery. Reconcile queued handover with the local hold. |
| `chain/briefs/BACKLOG-UNIT.md`, steps 5–6 | Say exactly when the suite runs, which revision it proves, when marks may be written, and what edits invalidate evidence. |
| `ops/task_brief.mjs` | Emit the same held-draft flow for manual dispatch, retaining side priority and closure in the same PR. |
| `plugin/lib/autonomy.mjs` | Change yolo's at-once auto-merge instruction explicitly. The briefs' yolo pointer makes a local exception in only the three briefs ineffective. |
| `docs/BATCH.md`, `tests/batch-briefs.test.mjs`, `tests/ops-tooling.test.mjs`, `tests/autonomy.test.mjs`, `tests/operator-docs.test.mjs` | Document and pin the agreed sequence and its invariants; test pending/red/unknown, stale head, recovery and no early successor acceptance. |

The study and its recommendation are the agent's call under the recorded yolo decision. A compatible technical
implementation could be delegated as found work; these three briefs alone cannot deliver it. The agent cannot
unilaterally disregard the current rules while trying it. The operator retains the reserved calls on what
“validated before main” means, release of local-suite removal, evidence-trust changes and macOS placement.
The [runbook](../plans/validation-delivery/RUNBOOK.md) and next-steps plan keep those boundaries. Changing the
yolo rule in a separately scoped reviewed task is different from disobeying the rule in this session.

## Cost and saving

Use `L` for local execution, `Q` for local slot wait and `C` for hosted run-created-to-ci-ok. The last is a proxy,
not generally push-to-ci-ok. Ignore unchanged editing, publication and merge overhead for this arithmetic:

- Serial: `Q + L + C`.
- Ideal same-head overlap: `max(Q + L, C)`; potential saving `min(Q + L, C)`.
- Honest closing-head flow today: `Q + L + C2`, where `C2` is a fresh hosted run after closure, plus the resources
  spent on the preliminary run. Waiting for that run before closure instead costs `max(Q + L, C1) + C2`.
  With comparable `C2 = C`, the first has no wall-time saving; the second can be slower.

### Three-shard refresh after PR #429

The [recorded refresh](overlap-local-suite-ci-refresh.json) retains the run IDs, heads and job/step timestamps
from #429's Measured section, checked against the existing GitHub runs. It compares the last green two-shard
run with **one three-shard observation**, not a controlled causal estimate or a guarantee for later units.

| Configuration / run | Ubuntu functional s, shards 1 / 2 / 3 | Run-created to ci-ok, s | Result |
|---|---|---:|---|
| Last green two-shard / 39210119207 | 584 / 495 / — | 681 | success |
| Three-shard PR #429 / 39217699345 | 355 / 388 / 295 | 476 | success |

Both ran macOS successfully. In the three-shard run, the acceptance audit took 26 s on shard 1 and was skipped
on shards 2 and 3. The 205 s difference is 30.1% of 681 s; workload and shared-runner variation prevent treating
that as an isolated shard-count effect. The current observation is about **7.9 minutes**, not the original
roughly 12-minute CI assumption. It is still above the separate five-minute local-removal qualification gate;
one PR run also is not the qualifying program stage.

At `C = 476 s`, ideal overlap can hide at most **476 s**, even with a long slot queue. As a sensitivity example,
using #407's historical `L = 703.466 s` with `Q = 0` gives `1179.466 s` serial versus `703.466 s` ideal overlap.
Those inputs come from different units/configurations; this is arithmetic, not a measured new local/CI pair.
Honest post-suite closure still costs `Q + L + C2`: if a comparable closing run takes 476 s, the same example
still takes `1179.466 s`, plus resources consumed by the early run. **Deferral is unchanged after #429**:
shorter CI reduces the ideal saving, but does not eliminate the final-head rerun or extra publication.

### Historical two-shard examples

The two successful pairs below are historical two-shard unit records from
[validation-after-optimisation.json](validation-after-optimisation.json), `local_markdown_supplement` and
`pr_runs`: select each PR/run pair in the table and read its `run_to_ci_ok_s` field, not `pr_open_to_merge_s`.
Both local attempts have exit 0 and the named final hosted runs succeeded. Queue times are unrecorded;
the columns assume `Q = 0` for illustration, not as an observation. These are counterfactual calculations on
historical durations, not observed overlap results or a forecast for the reshaped suite.

| Unit / final hosted run | Local L, s | Hosted C, s | Serial Q=0, s | Ideal overlap Q=0, s | Upper-bound saving, s |
|---|---:|---:|---:|---:|---:|
| PR #405 / 39025312548 | 697.603 | 589 | 1286.603 | 697.603 | 589 |
| PR #407 / 39027681524 | 703.466 | 734 | 1437.466 | 734 | 703.466 |

Under those historical durations, that is about 9.8–11.7 minutes of potential overlap **only if the final-head
closure problem is solved**. Those are not estimates of today's three-shard saving. Applying the current
held-draft, later-closure sequence to the old durations leaves the serial totals at 1286.603 s and 1437.466 s,
while adding or partly wasting a preliminary hosted publication.

The historical two-shard [A1 task's Measured section](../../backlog/archive/ch-mvemuce0j54r.md) records 661.8 s local execution and
about 22 minutes queued behind two other suites. Its hosted run 39196077979 took 704 s and **failed**, so it is
not a green end-to-end sample. Pure scheduling arithmetic gives about `1320 + 661.8 + 704 = 2685.8 s` serial
versus `max(1981.8, 704) = 1981.8 s` ideal overlap: at most 704 s hidden, not all 22 minutes of queueing.
The draft remains held for the queue plus local run; a later closure still starts another hosted run.

In the ideal flow both validation executions and local load are unchanged; waiting falls, compute does not.
In the available closure flow, completed preliminary runs add one full hosted matrix; cancelled ones still
consume work. Local reds found after publication can add further fix publications and cancellations. No dollar
estimate is justified by these timings alone. The report records 25 local attempts: 16 green and 9 red across
configurations, including real change-caused failures; that is not an estimated overlap failure probability.

The report's historical latest ten accepted units used **17/10 = 1.70** publications, including closure/evidence commits,
not merely GitHub `run_attempt` reruns. The stored totals are
`closeout_supplement.quality.latest_ten_publications: 17` and `latest_ten_ratio: 1.7`; that object's
`latest_ten_prs` names the denominator. `quality.definition` follows
[delivery-baseline.md](delivery-baseline.md): non-cancelled PR publications per accepted implementation PR,
with reruns recorded separately. This historical cohort has no GitHub reruns, so publications and the shipped
unit brief's sum of non-cancelled runs' attempts coincide. In future, use that shipped attempts count and retain
the publication/rerun/cancellation breakdown and causes, rather than counting only reruns or hiding closures.

**The 1.35 reversal has not fired for overlap or local removal:** neither rollout has happened. EN-MV9GSKJYWB8L
defines a post-rollout rule; that historical mixed-configuration serial cohort is a warning, not an active overlap
trial or grounds to remove or “restore” a run that is already present. Any future trial needs its own identified
ten accepted units; if above 1.35, record the decision and return to serial order without dropping either run.
A protocol producing two completed publications per accepted unit would
give **20/10 = 2.00**, already above 1.35 without a single defect. If the preliminary run is cancelled, keep
that cancellation and its resource use visible rather than asserting two completed attempts. Either case
undermines treating early publication as a free optimisation. Do not manufacture runs to refine this estimate.

**Earlier failure feedback is a real possible benefit.** A hosted-only failure could be discovered about `Q + L`
earlier by publishing first, allowing an earlier fix or cancellation of now-obsolete local work. A1's hosted red
and the report's earlier platform defects establish that hosted failures exist; they do not measure the saving
from responding to one during an overlapping local run. Local reds can similarly invalidate CI already spent.
The extra publication therefore buys speculative feedback, not only waste. Its net benefit is unmeasured:
the records do not establish failure discovery timestamps, fix latency or saved local compute for this protocol.
That uncertainty does not support making it the default for every unit.

## Critique

The cross-provider review is saved in [overlap-local-suite.socrates-claude.md](overlap-local-suite.socrates-claude.md),
with finding-by-finding [dispositions](overlap-local-suite.dispositions.md). Codex authored the study; Claude
completed one read-only Socrates turn. It supported deferral, requested explicit metric provenance and
post-rollout semantics, identified earlier hosted-failure feedback as a benefit to weigh, and asked to retain
the evidence-reuse lead. The final text incorporates those changes; the dispositions distinguish the reviewed
draft from this revision. The reviewer did not review a built overlap implementation. The dispositions also
record the later #429 timing/configuration refresh; the original critique has not been rewritten to imply it
reviewed the three-shard revision.

The claim checks in `tests/operator-docs.test.mjs` pair this study with the named briefs, yolo rule, slot,
workflow, audit and recorded timing rows. The AC1 heading check proves structure only; the critique and PR
review assess substance. Existing `tests/operator-help.test.mjs` remains relevant validation but needs no new
operator command: this study adds none.

## Recommendation

**Defer the overlap rollout; keep the current serial order.** The merge hold is designable, and preserving both
runs would avoid the local-removal release gate in principle. However, a briefs-only change cannot simultaneously
keep truthful pre-closure acceptance, same-PR closure, revision-bound runner audit and the advertised one-run
saving. The #429 refresh keeps this recommendation: 476 s is a shorter closing-head run, not permission to
reuse the earlier head or omit its audit, and the added publication still counts against 1.35.
No implementation is authorised. Found work
[RS-MVEWYU4JVWKT](../../backlog/rs-mvewyu4jvwkt.md), “Design and critique verified PR evidence reuse across a
closure-only head change”, preserves the lead as a study, not a brief or CI change. Its deliverable must put
any changed evidence-trust or acceptance policy to the operator before implementation; the technical analysis
itself remains agent work. It must not assume that every backlog edit is harmless or that the extra publication
would disappear from the 1.35 count merely because its matrix was reused.

Reconsider only with a separately reviewed answer to the closure/evidence problem that keeps these invariants,
shows the final-head proof, handles stale evidence and failures, and accounts for every additional publication
against 1.35. Evidence-trust or acceptance-policy changes go to the operator. Continue the already selected
suite-speed work; this study neither releases EN-MV9GSKJYWB8L nor starts a trial. The rejection is specific to
today's backlog/CI protocol, not a general claim that parallel validation cannot work.
