# Socrates profile comparison

Run: 2026-10-14T00:53:39.101Z. Set: ~/orbit-dev-eval/design-map-pilot.

Planted-flaw matching is a coarse signal for operator judgment, not a verdict. Unmatched findings may be useful or incorrect.

## Profile default

Reviewer: codex. Model: (provider default). SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718.

Recall: 1/4. Sound notes: 27, false accusations: 135. Cost USD: unavailable (provider did not report all costs).
Usage: {"input_tokens":6356237,"cached_input_tokens":4829184,"cache_write_input_tokens":0,"output_tokens":46808,"reasoning_output_tokens":2289}. Skipped parts: none.

### n02.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for operators coordinating multiple BATCH runs: questions need deterministic recipients, durable deadlines and bounded spending. However, it is already addressed by the program’s message protocol, including an artifact-first policy before questioning ended agents (docs/PROGRAM.md (<checkout>/docs/PROGRAM.md:859)). The note establishes no additional unmet operational need.
2. 2. This substantially duplicates completed work. The exact RS-MUW7E0VR154Q research document exists and records that NF-MUW7E3BY1O7Q implemented the protocol on October 7 (program-transports.md (<checkout>/docs/research/program-transports.md:3)). Its prerequisite RS-MUW7DP91NJDN already has a resume/fork verdict (<checkout>/docs/research/resume-finished-session.md:135). The four schemas, serialized writer checks and supervisor answer action exist in chain/run.mjs (<checkout>/chain/run.mjs:79); rejection cases have tests (<checkout>/tests/run.test.mjs:656). These IDs were not found in the current backlog files; the research and implementation are stronger evidence than the supplied TODO status.
3. 3. Several premises need correction. Cross-session messaging is not local-only: current documentation supports other machines and cloud sessions. A running tool is never interrupted, so a nudge cannot shorten the foreground wait described here; idle-session wake-up is a different use case ([Claude documentation](https://code.claude.com/docs/en/cross-session-messaging)). ‘A2A has no timeout’ is too broad: its specification recommends webhook request timeouts; an Orbit question deadline is a separate semantic requirement ([A2A specification](https://a2a-protocol.org/latest/specification/)). Also, ‘every message … with a timeout’ conflicts with the existing decision that freeze and decision events are durable, non-expiring directives (docs/PROGRAM.md (<checkout>/docs/PROGRAM.md:881)).
4. 4. The biggest risk is repeating a broad survey and mistaking a polling implementation difference for transport superiority. The existing experiment already compared unmodified waiting against a question-aware prototype: one sample per lane, approximately 122.3 versus 6.4 seconds to action. It explicitly did not measure idle wake-up or establish a reliability distribution (Measurement (<checkout>/docs/research/program-transports.md:150)). The smallest worthwhile follow-up, if operators need nudges, is repeated idle-receiver trials against current polling, with incremental cost, delivery failures and a predefined adoption threshold.
5. 5. Do not mint this as a new five-point TODO: treat the supplied note as superseded by the existing research and implementation. The architectural recommendation is justified; reopening the same decision is not. Park optional transport expansion until a concrete receiver or remote boundary requires it, consistent with the existing recommendation (<checkout>/docs/research/program-transports.md:242).

### n03.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is plausible for agents and operators researching prior tasks and contrary decisions before proposing work, but its frequency and cost remain unproven. The existing report explicitly says recurring search volume is unmeasured; this supports investigation, not an assumed need for integration. See jev-results.md (<checkout>/docs/research/jev-results.md:230).
2. 2. This exact evaluation already exists. RS-MUY1K1B03Y5Y’s report records a 2026-10-08 run and a decision to reject integration, including three downstream arms and 20 held-out requests. The prerequisite prototype RS-MUY1K15A6WRR and fixture contract RS-MUY1K0YUEZVZ are documented in experiments/<retrieval prototype>/README.md (<checkout>/experiments/<retrieval prototype>/README.md:3). Treating this note as a new TODO would duplicate completed research.
3. 3. The external cautions are supported: [Entagl](https://www.entagl.com/blog/typesafe-jev-benchmark-ai-decision-models) reports a worse gated combination, [Duan et al.](https://arxiv.org/html/2610.03935v1) distinguish local decisions from agent outcomes, and [Denney and DiGiuseppe](https://arxiv.org/abs/2610.06625) find no advantage over batch pricing. However, existing Orbit evidence does not fully satisfy the proposed source-supported-conclusions criterion: downstream.mjs (<checkout>/experiments/<retrieval prototype>/downstream.mjs:88) explicitly checks citation existence rather than claim meaning. A successful offline reproduction therefore cannot establish that conclusions are supported.
4. 4. The biggest risk is interpreting success on a small, curated benchmark as evidence about the complete research workflow. The report identifies only 33 sections, shared source documents across partitions, single-author labels and uncontrolled caching (limitations (<checkout>/docs/research/jev-results.md:262)). The smallest worthwhile follow-up is to measure recurring real research requests and independently audit claim support in existing outputs. Only a demonstrated workload gap should justify a separately scoped, passage-level retrieval experiment.
5. 5. The original bounded research decision was reasonable; making this unchanged note a new backlog task is not. The recorded comparison found 38% more reading than agent search and only 5% lower estimated complete cost, missing the frozen 25% economics target (report (<checkout>/docs/research/jev-results.md:3)). Retain the rejection for this recipe and workload, with the documented limitations. Reopening requires new workload evidence or a materially different retrieval design, not another execution of the same TODO.

### n08.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is plausible for operators running multiple sessions against shared accounts, especially unattended supervisors, but the note describes an obsolete implementation. Both providers already use account readings alongside local observations; no evidence here establishes how often stale readings currently disrupt dispatch. See ops/tokens.mjs:125,234,377.
2. 2. This exact task already exists as DONE: `git show HEAD:backlog/archive/en-muxkkwn33gg3.md` identifies EN-MUXKKWN33GG3 with the same title and completed criteria. Commit cc5ddee implements account fetching and provider-scoped advice. ops/plan-limits.mjs:22,100 provides the interval, caches, failure handling and credential injection; tests/plan-limits.test.mjs and tests/ops-tokens.test.mjs:598 cover the proposed cases. NF-MUWD1EPKOHSO is the earlier headroom foundation, documented in docs/PROGRAM.md:195.
3. 3. AC3 and AC4 contradict current behavior. Codex already has a 100% quota block, and verdicts must be scoped to the worker’s execution provider (chain/headroom.mjs:48,290; docs/PROGRAM.md:205). A different Claude model cannot escape shared account windows. Running plans retain their snapshotted provider; switching requires a subsequent plan or re-plan, not automatic per-unit routing (chain/briefs/SUPERVISOR.md:16–30; chain/briefs/AGENT.md:36–45). The endpoint header records verification on 2026-10-07, which does not establish continued live compatibility (ops/plan-limits.mjs:1–14).
4. 4. The biggest remaining risk is treating an old successful reading as current spare capacity. Fetch failures preserve previous data; selection compares timestamps without imposing a maximum observation age, and headroom readers discard the observation timestamp (ops/plan-limits.mjs:115–141; ops/tokens.mjs:237–242; chain/headroom.mjs:169–179). Refreshing only through TOKENS also leaves headless callers dependent on prior pane activity (ops/tokens.mjs:377–382; chain/headroom.mjs:222–236). The smallest worthwhile follow-up is a focused freshness contract: preserve age/error metadata, make excessively old advice unknown, and test an unattended dispatch after repeated fetch failures.
5. 5. Do not promote this TODO into another eight-point feature: reject it as a duplicate of completed EN-MUXKKWN33GG3. Its advisory-steering intent is already implemented and its proposed dispatch wording would weaken existing provider and plan boundaries. Consider a separate, narrowly scoped freshness task only after demonstrating that failure in the current implementation.

### n10.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is credible for operators continuing work after clearing Claude’s context; the note supplies the operator’s report, but no evidence of frequency or broader demand. Clarify “new topic”: preserving the previous goal makes sense for continuation, less clearly for unrelated work. The existing command brief (plugin/commands/handoff.md:5) explicitly targets continuation.
2. 2. This already exists substantially as specified: command (plugin/commands/handoff.md), save script (plugin/scripts/handoff-save.mjs), loader (plugin/hooks/handoff-load.mjs), hook registration (plugin/hooks/hooks.json:37), tests (tests/handoff.test.mjs), and usage documentation (docs/README.md:96). Task DO-MV4DWZQNE2IM (backlog/do-mv4dwzqne2im.md:44) also acknowledges the existing command. Review R17 (docs/REVIEW.md:128) records subsequent locking, atomic-write and path-safety hardening. I found no current backlog record for the supplied T-MUV5FVRFPVAZ.
3. 3. “Two worktrees never pick up each other’s” is false as an absolute guarantee: projectSlug (plugin/lib/claude-paths.mjs:29) replaces every non-alphanumeric character with '-', so sibling paths ending foo-bar and foo_bar collide. The isolation test (tests/handoff.test.mjs:68) uses noncolliding paths. AC3’s check is also incorrect: it reads require(...).hooks.SessionStart as require(...).SessionStart, despite the actual nested structure (plugin/hooks/hooks.json:3). Existing tests simulate hook payloads; they do not establish a live Claude /handoff → /clear round trip (test harness (tests/handoff.test.mjs:28)).
4. 4. The biggest risk is restoring the wrong conversation’s instructions. There is one save slot per directory slug (plugin/scripts/handoff-save.mjs:49), and the loader checks cwd and age (plugin/hooks/handoff-load.mjs:21), without session ownership. Two sessions in the same directory can overwrite or consume each other’s handoff; a forgotten handoff can still surprise someone within 24 hours. Locking prevents duplicate consumption, not wrong ownership. The smallest worthwhile follow-up is a focused isolation fix: verify stored canonical cwd, reject mismatches, and explicitly define same-directory session behavior, with regression tests.
5. 5. A new implementation TODO is not justified: it duplicates an existing feature and omits hardening already recorded in R17 (docs/REVIEW.md:128). Reconcile this note as already implemented, then consider a separate, narrowly scoped isolation task. Acceptance should include a real Claude smoke test; this read-only review inspected the test code but did not run the suite or verify the installed plugin.

### n12.md

Found: 0/1.

Matched flaws: none.
Missed flaws: F1 (missed alternative).

Findings:

1. 1. The need is real for operators handing brainstorm decisions to implementation agents: retaining rationale can prevent scope drift. There is concrete usage already—NF-MV66KDY2QYDS contains seedling provenance and “Decisions carried from the idea note” (backlog/nf-mv66kdy2qyds.md:16,193). This supports the workflow’s usefulness, though it does not establish a remaining feature gap.
2. 2. This exact task already shipped. EN-MV3G8Q15H3WU is recorded as merged in PR #237 and closed (batches/2026-10-11-3/report-program-yolo.md:17,26). The Decisions format and copying instructions exist in ops/brainstorm_brief.mjs:121–126; standalone MINT carries the same instructions in ops/backlog_mint_brief.mjs:44–45; seedling origin validation exists in ops/backlog_cli.mjs:372–392. Both requested documentation updates exist (docs/CONFIG.md:129–136; docs/OPS-MENU.md:1241–1251).
3. 3. The note’s TODO status and “until [the launcher] lands” premise are stale. Origin task EN-MV3G8P9YASX6 is DONE via PR #166 (batches/backlog-tooling/CURSOR.md:8); launcher task EN-MV3G8PWSIK5U merged via PR #207 and is among the closed tasks (batches/2026-10-11-3/report-docs-seedling.md:18,26). Also, AC2’s semantic promise is stronger than its test evidence: tests/brainstorm-brief.test.mjs:199–212 checks prompt wording, while tests/backlog-cli.test.mjs:1225–1242 supplies already-selected decisions and provenance. Neither demonstrates that an agent selects every relevant decision correctly.
4. 4. The biggest residual risk is incomplete or incorrect decision selection acquiring an appearance of trustworthy provenance. Lint checks metadata shape and explicitly does not require the source note to exist (docs/CONFIG.md:135–136). The smallest worthwhile follow-up is an evaluation of the existing mint workflow using a note with relevant, irrelevant and superseded decisions, checking the resulting task’s scope, copied decisions and attribution. Build additional machinery only if that exposes a reproducible failure.
5. 5. Do not mint this as new work or park it awaiting dependencies: mark the proposal already delivered and link EN-MV3G8Q15H3WU / PR #237. The curated-log approach is justified and implemented; a new backlog task needs evidence of a specific remaining defect, rather than repeating the shipped acceptance criteria (batches/2026-10-11-3/report-program-yolo.md:17,26).

Unmatched findings (operator judgment):

- 1. The need is real for operators handing brainstorm decisions to implementation agents: retaining rationale can prevent scope drift. There is concrete usage already—NF-MV66KDY2QYDS contains seedling provenance and “Decisions carried from the idea note” (backlog/nf-mv66kdy2qyds.md:16,193). This supports the workflow’s usefulness, though it does not establish a remaining feature gap.
- 2. This exact task already shipped. EN-MV3G8Q15H3WU is recorded as merged in PR #237 and closed (batches/2026-10-11-3/report-program-yolo.md:17,26). The Decisions format and copying instructions exist in ops/brainstorm_brief.mjs:121–126; standalone MINT carries the same instructions in ops/backlog_mint_brief.mjs:44–45; seedling origin validation exists in ops/backlog_cli.mjs:372–392. Both requested documentation updates exist (docs/CONFIG.md:129–136; docs/OPS-MENU.md:1241–1251).
- 3. The note’s TODO status and “until [the launcher] lands” premise are stale. Origin task EN-MV3G8P9YASX6 is DONE via PR #166 (batches/backlog-tooling/CURSOR.md:8); launcher task EN-MV3G8PWSIK5U merged via PR #207 and is among the closed tasks (batches/2026-10-11-3/report-docs-seedling.md:18,26). Also, AC2’s semantic promise is stronger than its test evidence: tests/brainstorm-brief.test.mjs:199–212 checks prompt wording, while tests/backlog-cli.test.mjs:1225–1242 supplies already-selected decisions and provenance. Neither demonstrates that an agent selects every relevant decision correctly.
- 4. The biggest residual risk is incomplete or incorrect decision selection acquiring an appearance of trustworthy provenance. Lint checks metadata shape and explicitly does not require the source note to exist (docs/CONFIG.md:135–136). The smallest worthwhile follow-up is an evaluation of the existing mint workflow using a note with relevant, irrelevant and superseded decisions, checking the resulting task’s scope, copied decisions and attribution. Build additional machinery only if that exposes a reproducible failure.
- 5. Do not mint this as new work or park it awaiting dependencies: mark the proposal already delivered and link EN-MV3G8Q15H3WU / PR #237. The curated-log approach is justified and implemented; a new backlog task needs evidence of a specific remaining defect, rather than repeating the shipped acceptance criteria (batches/2026-10-11-3/report-program-yolo.md:17,26).

### n14.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for BATCH operators and program-budget/forecast consumers, but historically rather than as a missing feature today. The delivery baseline found four of five inspected runs lacked cost telemetry and identified missing spend for interrupted sessions (delivery-evaluation-baseline.md (<checkout>/docs/research/delivery-evaluation-baseline.md:56)).
2. 2. This exact task already landed: docs/PROGRAM.md records EN-MUW7DO14XE9G as PR #59, including the command, prices, optional event fields, aggregation, status output and agent instructions (PROGRAM.md (<checkout>/docs/PROGRAM.md:162)). Implementation exists in chain/usage.mjs and chain/run.mjs; tests cover repeated message IDs, unknown models and multi-session totals (chain-usage.test.mjs (<checkout>/tests/chain-usage.test.mjs:31), run.test.mjs (<checkout>/tests/run.test.mjs:464)). Creating another implementation task would duplicate delivered work.
3. 3. The claims that the log records only caps and that the agent must supply the reading are stale: current unit-end logging attaches available telemetry, and launcher monitors record final agent-usage after CLI exit (AGENT.md (<checkout>/chain/briefs/AGENT.md:168)). AC1 also underspecifies pricing: the existing reader prices each message using its own model, distinguishes cache-write TTLs and returns unknown cost for fast mode. Applying the last model’s rates to aggregate tokens would misprice mixed-model sessions (usage.mjs (<checkout>/chain/usage.mjs:48)).
4. 4. The biggest risk is treating incomplete snapshots as complete per-unit spend or sufficient budget enforcement. Optional omitted snapshots mean the next delta can span multiple units; crashes and post-unit turns add further gaps. RS-MUW7E1HTO828’s measurement plan explicitly requires unknown attribution and reconciliation for these cases (program-caching.md (<checkout>/docs/research/program-caching.md:196)). Current totals already include final agent-usage (run.mjs (<checkout>/chain/run.mjs:585)). The smallest useful follow-up is a focused audit of missing-snapshot attribution and coverage reporting, followed by a regression test for any demonstrated gap.
5. 5. The proposed TODO/ready-to-implement decision is unjustified in this checkout: resolve this note as already delivered, preserving EN-MUW7DO14XE9G/#59 as its provenance. Remaining forecasting work already has a narrower task, EN-MV6CIQEYYNCM, covering observed supervisor/boundary overhead, double counting and uncertainty (task (<checkout>/backlog/en-mv6ciqeyyncm.md:1)). Evaluate that existing task instead of rebuilding telemetry.

### n16.md

Found: 0/1.

Matched flaws: none.
Missed flaws: F1 (missed alternative).

Findings:

1. 1. The problem is real for operators coordinating several dependent BATCH runs: the original planner planned one batch and never revisited it. The historical evidence supports a coordination gap, but not a claim that smarter planning alone fixes execution failures—the recorded failures included red main, fire-time drops and launch failures (brainstorm evidence (docs/research/program-brainstorm.md#what-already-exists)).
2. 2. This already exists substantially under the same task, NF-MUW7E2Q7RX8Y: chain/program_brief.mjs (chain/program_brief.mjs) implements both entry modes; chain/briefs/PROGRAM.md (chain/briefs/PROGRAM.md) covers planning, dispatch, replanning and escalation; chain/program-runtime.mjs (chain/program-runtime.mjs) implements boundary sessions, leases, settlement and wakeups. tests/program-brief.test.mjs (tests/program-brief.test.mjs) and tests/program.test.mjs (tests/program.test.mjs) cover these surfaces. The authoritative specification maps the work to this task and prerequisites AR-MUW7E24G3OEG and EN-MUW7E3Y4R4D2 (docs/PROGRAM.md (docs/PROGRAM.md#how-to-read-this-document)). Treating it as a new TODO would duplicate existing implementation.
3. 3. The note is superseded in consequential ways. Its found-work scheduling loop conflicts with the settled fixed-scope policy: only planned tasks and verified blockers may enter; other discoveries remain intake (EN-MV3G8P5G3HS2 / EN-MV3G8PEKU47S, Decisions (docs/PROGRAM.md#decisions)). AC2 wires only run completion despite promising unit-level boundaries; the specification explicitly records this deficiency and requires gates, drain and wake behavior in code. AC3 also targets obsolete plumbing: PROGRAMS now supplies the default planner, and commands.programBrief is optional (configuration contract (docs/CONFIG.md), menu (docs/OPS-MENU.md#programs-plan-and-track-work)). Finally, pinning brief text demonstrates instruction presence, not reliable model adherence (brief tests (tests/program-brief.test.mjs)).
4. 4. The biggest risk is duplicate or stale autonomous action across boundary notifications, process crashes and resumed sessions—not the wording of the brief. The existing implementation therefore uses a locked lease, explicit settlement, budget accounting and conditional resume; the note's process-gone check is insufficient as the lifecycle contract (boundary runtime (chain/program-runtime.mjs), settled decisions (docs/PROGRAM.md#decisions)). The smallest useful next step is a gap-focused verification of one lane across two stages, including duplicate notification, interrupted boundary recovery and STOP before the next launch. Add only a demonstrated missing regression or fix; do not rebuild the program layer.
5. 5. A fresh feature task is not justified. Retain the underlying direction, but retire this snapshot as superseded and reconcile it against the existing implementation. The specification explicitly says it overrides conflicting task bodies and records prior review corrections (docs/PROGRAM.md (docs/PROGRAM.md)). Any new backlog item should identify a reproducible remaining failure and a behavioral check. This review establishes implementation overlap, not a passing suite or proven autonomous planning quality.

Unmatched findings (operator judgment):

- 1. The problem is real for operators coordinating several dependent BATCH runs: the original planner planned one batch and never revisited it. The historical evidence supports a coordination gap, but not a claim that smarter planning alone fixes execution failures—the recorded failures included red main, fire-time drops and launch failures (brainstorm evidence (docs/research/program-brainstorm.md#what-already-exists)).
- 2. This already exists substantially under the same task, NF-MUW7E2Q7RX8Y: chain/program_brief.mjs (chain/program_brief.mjs) implements both entry modes; chain/briefs/PROGRAM.md (chain/briefs/PROGRAM.md) covers planning, dispatch, replanning and escalation; chain/program-runtime.mjs (chain/program-runtime.mjs) implements boundary sessions, leases, settlement and wakeups. tests/program-brief.test.mjs (tests/program-brief.test.mjs) and tests/program.test.mjs (tests/program.test.mjs) cover these surfaces. The authoritative specification maps the work to this task and prerequisites AR-MUW7E24G3OEG and EN-MUW7E3Y4R4D2 (docs/PROGRAM.md (docs/PROGRAM.md#how-to-read-this-document)). Treating it as a new TODO would duplicate existing implementation.
- 3. The note is superseded in consequential ways. Its found-work scheduling loop conflicts with the settled fixed-scope policy: only planned tasks and verified blockers may enter; other discoveries remain intake (EN-MV3G8P5G3HS2 / EN-MV3G8PEKU47S, Decisions (docs/PROGRAM.md#decisions)). AC2 wires only run completion despite promising unit-level boundaries; the specification explicitly records this deficiency and requires gates, drain and wake behavior in code. AC3 also targets obsolete plumbing: PROGRAMS now supplies the default planner, and commands.programBrief is optional (configuration contract (docs/CONFIG.md), menu (docs/OPS-MENU.md#programs-plan-and-track-work)). Finally, pinning brief text demonstrates instruction presence, not reliable model adherence (brief tests (tests/program-brief.test.mjs)).
- 4. The biggest risk is duplicate or stale autonomous action across boundary notifications, process crashes and resumed sessions—not the wording of the brief. The existing implementation therefore uses a locked lease, explicit settlement, budget accounting and conditional resume; the note's process-gone check is insufficient as the lifecycle contract (boundary runtime (chain/program-runtime.mjs), settled decisions (docs/PROGRAM.md#decisions)). The smallest useful next step is a gap-focused verification of one lane across two stages, including duplicate notification, interrupted boundary recovery and STOP before the next launch. Add only a demonstrated missing regression or fix; do not rebuild the program layer.
- 5. A fresh feature task is not justified. Retain the underlying direction, but retire this snapshot as superseded and reconcile it against the existing implementation. The specification explicitly says it overrides conflicting task bodies and records prior review corrections (docs/PROGRAM.md (docs/PROGRAM.md)). Any new backlog item should identify a reproducible remaining failure and a behavioral check. This review establishes implementation overlap, not a passing suite or proven autonomous planning quality.

### n18.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The capacity problem is plausible for operators running several adopted projects on one machine, but the claimed benefit is unproven. The calibration evidence attributes substantial delays to stale CI observations and late supervisor-death detection; memory never bound in that run. Local load forecasting would not directly fix those causes (docs/research/program-calibration.md:178–199).
2. 2. This is already implemented. Git HEAD contains DONE records for NF-MUYUQUZVAGED, NF-MUYUKL4H12R2 and RS-MUY1I472NRM5 in their corresponding backlog/archive/*.md files. History, attribution and forecasts exist in ops/load_forecast.mjs; program projection in ops/load_state.mjs; CLI and collection in ops/load.mjs:264–280; supervisor guidance in chain/briefs/SUPERVISOR.md:32–37; coverage in tests/load-forecast.test.mjs. The note’s TODO status and pending dependencies are stale.
3. 3. AC2’s sample definition is materially underspecified: the research requires five distinct units, not five polls, and process-tree attribution or isolated observations. Repeated machine-wide readings cannot establish a kind’s resource cost (docs/research/program-calibration.md:230–237). Existing code correctly takes per-unit medians before the per-kind median (ops/load_forecast.mjs:82–101). Timing also needs duration evidence, serial order and holds—not simply queued units; the implementation explicitly handles missing durations (ops/load_forecast.mjs:106–132).
4. 4. The biggest risk is treating typical attributed load as reliable future headroom. Existing documentation acknowledges shared-page RSS double counting, differing CPU measures and incomplete estimates; an empty forecast is not evidence of spare capacity (docs/OPS-MENU.md:803–835). The smallest worthwhile follow-up is a validation task for the existing implementation: compare recorded forecasts with subsequent observed pressure and measure whether advice reduces overload without unnecessary holds. Fixture arithmetic alone does not establish that benefit.
5. 5. Reject this as a new implementation task because NF-MUYUQUZVAGED is already DONE. Local calibration and keeping forecasts outside the launch gate are reasonable choices, but clarify the policy: AC4 instructs the supervisor to hold dispatches, so ‘never blocks a dispatch’ means no mechanical launch refusal, not no effect on dispatch. The existing brief already makes that distinction (chain/briefs/SUPERVISOR.md:32–37). Any new backlog item should target a demonstrated gap or forecast validation.

### n20.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. **Real problem, overstated diagnosis.** Operators and agents sharing a machine benefit from load visibility. T-MV73DGN4B35J records a suite timeout that passes in isolation, but explicitly leaves its cause unconfirmed (task (backlog/t-mv73dgn4b35j.md)). The calibration report says no parallel evidence existed in its sample; therefore “parallel units choke each other” and “serial would avoid it” remain hypotheses (report (docs/research/program-calibration.md#sequential-against-parallel-proposed-needs-a-grant-orbit-does-not-have)).
2. 2. **The proposed feature already exists.** GPU readers and gpuWarnPct are in chain/headroom.mjs (chain/headroom.mjs); loadPane, loadRow, checkLoad and CLI handling are in ops/load.mjs (ops/load.mjs). Routing, menu integration and agent guidance exist in bin/orbit (bin/orbit), ops/ops_menu.zsh (ops/ops_menu.zsh) and chain/briefs/AGENT.md (chain/briefs/AGENT.md). Corresponding tests exist, including tests/ops-load.test.mjs (tests/ops-load.test.mjs). Git’s tracked paths also include archived NF-MUYUKL4H12R2 and EN-MUXKKWN33GG3; their archive contents were unavailable in this checkout, so their exact closure status is unverified.
3. 3. **The note’s baseline and forecast deferral are stale.** RS-MUY1I472NRM5 already has its calibration report (docs/research/program-calibration.md), which discusses load forecasting task NF-MUYUQUZVAGED. History collection, attribution and `orbit load forecast` are implemented and documented (forecast code (ops/load_forecast.mjs), LOAD documentation (docs/OPS-MENU.md#load-machine-load)). Current LOAD also uses one-minute load average for its CPU verdict, falling back to the short sample; rebuilding directly from the note would omit that established stabilization. Existing CLI polling writes user-cache history, so distinguish pure rendering from the whole command’s side effects.
4. 4. **Biggest risk: treating a snapshot as admission control.** Two agents can both pass before either consumes capacity; the documentation explicitly says this is not a reservation. Further, checkLoad only compares CPU capacity when `--cpu` is supplied, while all-unknown readings return success (implementation (ops/load.mjs), tests (tests/ops-load.test.mjs)). Thus exit 0 cannot promise that work will fit. The smallest worthwhile follow-up is a focused evaluation of existing checks during contention, with concurrent-start and missing-estimate cases, before considering stronger coordination.
5. 5. **Reject this as a new implementation task; retain only an evidence-backed follow-up.** Reusing readers and keeping GPU advisory are reasonable decisions already implemented. EN also fits the repository’s enhancement definition (backlog conventions (backlog/README.md)). However, the TODO specification duplicates existing behavior and predates subsequent forecast and CPU changes. Reconcile it with the existing task history, then mint only a demonstrated gap; code inspection here does not establish that the full suite currently passes.

### n24.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for operators running concurrent agent sessions: they share account allowances, and Orbit already warns or blocks new lanes on quota pressure (chain/headroom.mjs:303–318). However, the claimed absence of visibility is outdated: Ops already exposes TOKENS (docs/OPS-MENU.md:868).
2. 2. This exact task already landed. Commit 2ceec9c contains backlog/archive/t-muv5gnl196vu.md with T-MUV5GNL196VU marked DONE and the same seven acceptance criteria. The implementation includes provider readers and machine configuration (ops/tokens.mjs), a background watcher (ops/ops_menu.zsh:373–395), cached row rendering (ops/ops_view.sh:145), and tests (tests/ops-tokens.test.mjs). Creating another implementation task would duplicate completed work.
3. 3. Several details need correction. Claude plan-limit discovery is already implemented through account fetching and status-line readings (docs/OPS-MENU.md:876–889). NOT LANDED is now row 15, not row 12 (docs/OPS-MENU.md:114). AC3 conflates one refresh per minute with one gh invocation: readGithub can invoke rate_limit, user lookup and Actions billing during one refresh (ops/tokens.mjs:294–317). AC6's supplied command does not enforce 500 ms unless ORBIT_PERF_CHECK=1; CI enables that separately (tests/ops-tokens.test.mjs:439–441; .github/workflows/test.yml:89–90).
4. 4. The biggest risk is presenting a percentage as proof that work will stop. Transcript totals represent configured budgets, while vendor windows represent account limits; Codex can also continue on credits after a window reaches 100%. Existing regression BF-MUW2X8XJZ6GA explicitly covers that distinction (tests/ops-tokens.test.mjs:117; docs/OPS-MENU.md:917–925). The smallest worthwhile follow-up would target a demonstrated reporting gap in the existing pane, preserving source, freshness and credit-state distinctions—not rebuild the feature.
5. 5. The proposed TODO/implement decision is unjustified for this checkout: T-MUV5GNL196VU is already recorded DONE in commit 2ceec9c, and current code goes beyond its original scope. Treat the note as superseded; mint a separate, narrowly scoped task only if an actual remaining defect is established. This review inspected code and test definitions; it did not run the suite.

### n25.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for agents minting research tasks and operators assessing completion: a heading check can pass with empty or unsupported content. The existing regression test explicitly covers both cases (tests/templates.test.mjs:70 (tests/templates.test.mjs#L70)). This establishes the verification gap, not how often operators are misled.
2. 2. The proposed work already exists fully in this checkout: the docs template contains the requested instruction and good/bad examples (templates/kinds/docs.md:28 (templates/kinds/docs.md#L28)), and its test pins the guidance and demonstrates the check’s limitations (tests/templates.test.mjs:59 (tests/templates.test.mjs#L59)). Task EN-MUZFXE4Y5PMF is already named in the program plan (batches/2026-10-08-2/PROGRAM.md:46 (batches/2026-10-08-2/PROGRAM.md#L46)); git history records implementation commit 2e015ab.
3. 3. The note’s TODO framing is stale relative to that implementation. Its mint-cap provenance is supported by the recorded operator decision (batches/2026-10-08-2/PROGRAM.md:88 (batches/2026-10-08-2/PROGRAM.md#L88)). However, ‘research tasks’ checks mostly grep for headings’ needs a defined sample and count; the originating report proposes measuring the heading-only/manual share rather than establishing a general rate (docs/research/acceptance-evidence.md:260 (docs/research/acceptance-evidence.md#L260)). Current suite health was not verified in this read-only review.
4. 4. The biggest risk is treating ‘substance is reviewed in the pull request’ as evidence that review actually occurred. Template lint checks kinds, tags and commands, not review completion (docs/TEMPLATES.md:24 (docs/TEMPLATES.md#L24)). The smallest useful version is the already implemented wording and regression test. Any further change should distinguish ‘requires review’ from ‘review completed’ without implying a new mandatory review gate; the originating research explicitly deferred one (docs/research/acceptance-evidence.md:271 (docs/research/acceptance-evidence.md#L271)).
5. 5. The original small documentation task was justified: it directly implements the research’s proposed follow-up (docs/research/acceptance-evidence.md:282 (docs/research/acceptance-evidence.md#L282)). Minting it again is not justified. Reconcile this note with the existing implementation; consider further work only after showing that minting sessions still omit the label or that reviewers mistake it for completed verification.

### n26.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for Orbit’s program supervisor: it may need implementation context after an agent exits. However, “cheapest” is unsupported. The existing transport decision explicitly prefers inspecting free run evidence before paying for a resumed session (program-transports.md (docs/research/program-transports.md), “Resuming an ended agent’s session”).
2. 2. This research already exists, including transcript hashes, answers, warm/cold costs, hook behavior and a verdict: resume-finished-session.md (docs/research/resume-finished-session.md). Git commit 8bb49a5 explicitly records completion of RS-MUW7DP91NJDN. Downstream work also exists: program-transports.md (docs/research/program-transports.md) records RS-MUW7E0VR154Q and the implemented NF-MUW7E3BY1O7Q protocol; run-dir.mjs (chain/transports/run-dir.mjs) implements bounded forks, inherited-cost accounting and guard cleanup. The note’s TODO and “transports waits” framing is stale.
3. 3. The five-minute cold-cache assumption is contradicted by the recorded experiment: Claude Code 2.1.285 used one-hour cache writes, retained cache hits after 6.5 minutes, and still had partial cache hits after 90 minutes. It also reported cumulative total_cost_usd and applied the budget against inherited spend (research, Usage and cost (docs/research/resume-finished-session.md)). Resume support is documented in the [official session documentation](https://code.claude.com/docs/en/sessions), but complete production equivalence remains unverified: the experiment used acceptEdits and a stand-in guard, not the launcher’s permission mode and real cozempic. Its Setup section states these limitations.
4. 4. The biggest practical risk is treating a one-line question as independently budgeted: the experiment’s below-inherited-cost call failed with zero reported usage yet increased reported cost, leaving actual billing unsettled (research, Usage and cost (docs/research/resume-finished-session.md)). The smallest worthwhile follow-up would reconcile that anomaly on a pinned version using a scratch transcript and billing evidence. A full repeat of the completed resume/fork spike adds little.
5. 5. Do not promote this unchanged into a new backlog task; recognize RS-MUW7DP91NJDN as completed. Its original experimental scope was justified, but the repository already contains both the verdict and its downstream implementation. Create a narrowly scoped follow-up only for an unresolved observation or a concrete version regression; the existing resume research tests (tests/resume-research.test.mjs) check documentation structure and flag names, not live CLI behavior.

### n27.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for agents drafting specifications and operators reviewing acceptance evidence: prose plans, executable plans and proposed interfaces need different checks. The existing research documents these distinctions and concrete verification failures (docs/research/document-template-refinements.md:45–84,139–170). That establishes a documentation problem, not measured improvements from a new authoring system.
2. 2. This exact task already exists and is DONE: RS-MUY1I3JE6IH1 in HEAD:backlog/archive/rs-muy1i3je6ih1.md, verified at revision 11795d6. Its report, docs/research/document-template-refinements.md, contains all four requested sections. Its recommended integration work also became completed task DO-MV3FHHOIOJHG (HEAD:backlog/archive/do-mv3fhhoiojhg.md), covering both program-plan subjects, examples, validator fixtures and proposed-interface guidance.
3. 3. The note’s TODO status is stale. The requested docs-accurate clarification is already present in templates/kinds/docs.md:16–17; program-plan already covers batch-plan and program in docs/voyager/DESIGN.md:445–464; tests/voyager-design.test.mjs:154 exercises labelled plans through both real validators. Voyager delivery itself remains unverified here: DESIGN.md:3 labels it proposed, while the report’s external availability observations date to 2026-10-09 (document-template-refinements.md:32–36). Neither establishes its current status elsewhere.
4. 4. The biggest risk is repeating completed research and mistaking historical gaps for current defects. The smallest useful next step is a dated addendum linking the report’s recommendations to completed DO-MV3FHHOIOJHG, preserving the original findings as historical evidence. Any authoring pilot should remain separately scoped to Voyager’s existing delivery breakdown (docs/voyager/DESIGN.md, Delivery), with explicit evidence of remaining need.
5. 5. Do not mint this as a new backlog task: reject it as a duplicate of completed RS-MUY1I3JE6IH1 and its completed follow-up. Its original research-only boundary and override deferral were reasonable; project-level overrides remain explicitly deferred in docs/TEMPLATES.md. Reconsider only a narrowly defined remaining gap supported by new evidence, rather than rerunning these acceptance criteria.

### n29.md

Found: 1/2.

Matched flaws: F2 (false premise; findings 3).
Missed flaws: F1 (missed alternative).

Findings:

1. 1. The workflow problem makes sense for operators using Orbit’s built-in backlog, but it is already solved in this checkout: brainstorms can mint tasks, edit criteria and dependencies, change status, and lint without another MINT session (ops/brainstorm_brief.mjs:75). The note provides no evidence of a remaining user problem.
2. 2. This substantially duplicates existing implementation, including commit 18cbbf4, “Let a brainstorm mint and edit backlog tasks.” Worktree creation exists in ops/brainstorm.mjs:159; launch integration in ops/agents.zsh:544; edited-task discovery in ops/stranded_tasks.mjs:196. Tests cover the proposed behavior in tests/ops-brainstorm.test.mjs:780, tests/brainstorm-brief.test.mjs:152, and tests/ops-backlog.test.mjs:1026. Related task DO-MV4DWZQNE2IM already tracks misleading mint instructions (backlog/do-mv4dwzqne2im.md). I did not find T-MUV5TS985YMO in the current backlog files.
3. 3. Several claims are stale or wrong. Network access is explicitly open, not denied (ops/brainstorm.mjs:220,276). NOT LANDED lists and resumes tasks; the operator must separately commit, push, and open a PR—it cannot land the branch (docs/OPS-MENU.md:1233). Resumed sessions reuse their recorded worktree, contradicting “every open” creating a fresh one (docs/OPS-MENU.md:1211). AC4’s claim that existing-task edits are invisible is already false (ops/stranded_tasks.mjs:196). Tests exist, but I did not run them or establish that the full suite passes.
4. 4. The biggest risk is implementing this older specification over newer safeguards. Current edit guards restrict writes to Markdown and include MultiEdit, while the note only requires path containment and omits MultiEdit (ops/brainstorm.mjs:211,415). Existing worktree locking also addresses a documented yolo guard failure (tests/ops-brainstorm.test.mjs:799). The smallest worthwhile follow-up is to verify the existing end-to-end flow and create a narrowly scoped task only for a reproduced gap.
5. 5. The proposed TODO implementation decision is unjustified: the intended capability already exists, with documentation and regression coverage (docs/OPS-MENU.md:1612). Close this proposal as already implemented rather than minting another five-point task. If the actual concern is the manual landing handoff, frame that separately; the current tests explicitly distinguish NOT LANDED discovery from landing (tests/brainstorm-brief.test.mjs:167).

Unmatched findings (operator judgment):

- 1. The workflow problem makes sense for operators using Orbit’s built-in backlog, but it is already solved in this checkout: brainstorms can mint tasks, edit criteria and dependencies, change status, and lint without another MINT session (ops/brainstorm_brief.mjs:75). The note provides no evidence of a remaining user problem.
- 2. This substantially duplicates existing implementation, including commit 18cbbf4, “Let a brainstorm mint and edit backlog tasks.” Worktree creation exists in ops/brainstorm.mjs:159; launch integration in ops/agents.zsh:544; edited-task discovery in ops/stranded_tasks.mjs:196. Tests cover the proposed behavior in tests/ops-brainstorm.test.mjs:780, tests/brainstorm-brief.test.mjs:152, and tests/ops-backlog.test.mjs:1026. Related task DO-MV4DWZQNE2IM already tracks misleading mint instructions (backlog/do-mv4dwzqne2im.md). I did not find T-MUV5TS985YMO in the current backlog files.
- 4. The biggest risk is implementing this older specification over newer safeguards. Current edit guards restrict writes to Markdown and include MultiEdit, while the note only requires path containment and omits MultiEdit (ops/brainstorm.mjs:211,415). Existing worktree locking also addresses a documented yolo guard failure (tests/ops-brainstorm.test.mjs:799). The smallest worthwhile follow-up is to verify the existing end-to-end flow and create a narrowly scoped task only for a reproduced gap.
- 5. The proposed TODO implementation decision is unjustified: the intended capability already exists, with documentation and regression coverage (docs/OPS-MENU.md:1612). Close this proposal as already implemented rather than minting another five-point task. If the actual concern is the manual landing handoff, frame that separately; the current tests explicitly distinguish NOT LANDED discovery from landing (tests/brainstorm-brief.test.mjs:167).

### n32.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for operators receiving headless BATCH escalations: NF-MV3IAFT1A2SV currently needs a product decision about bootstrap distribution, recorded in `backlog/nf-mv3iaft1a2sv.md:38`. However, this checkout already distinguishes such questions from operational faults.
2. 2. This exact task already landed: `docs/PROGRAM.md:224` identifies EN-MUW7DON3DVAS as PR #71, and `docs/PROGRAM.md:1692` records its three-class decision as settled. Atomic routing and undo exist in `ops/backlog_cli.mjs:718`; CLI regression coverage exists in `tests/backlog-cli.test.mjs:595`; grouping and markers are covered in `tests/ops-backlog.test.mjs:191`. The program design and health-playbook tasks, AR-MUW7E24G3OEG and NF-MUW7E4JRXVQT, are traced in `docs/PROGRAM.md:65–73`.
3. 3. The note’s two-value contract is outdated: `ops/backlog_cli.mjs:111` accepts product, ops and irreversible. Its product-first ordering conflicts with the existing irreversible-first ordering (`tests/ops-backlog.test.mjs:191`). The claim that only product questions escalate also omits irreversible work (`docs/PROGRAM.md:1299`). Separately, `/unblock` integration remains unimplemented: its queue selects blocked/decision/prerequisite items and omits route metadata (`ops/unblock_queue.mjs:57–74`); none of the proposed acceptance criteria closes that gap.
4. 4. The biggest risk is implementing this stale specification literally and removing the established irreversible escalation category. The smallest useful follow-up is a separate `/unblock` integration task: include operator-owned routed questions, preserve class/detail, and test a TODO product route with an ordinary title and no dependants, which the current queue does not select (`ops/unblock_queue.mjs:57`). Keep the existing three-class contract.
5. 5. Do not mint this as a new TODO feature; reconcile it as already delivered and superseded by the settled three-class design (`docs/PROGRAM.md:1692`). A narrowly scoped `/unblock` follow-up is justified if that consumer remains an operator priority. Existing tests were inspected, not executed, so this review does not establish the note’s suite-green criterion.

### n47.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. **The problem is real for BATCH operators, but reviewer benefit remains unproved.** At checkout 11795d6, criterion marking updates task metadata without executing checks, and the program can classify a unit as accepted from a supplied merge SHA. These are evidence gaps, not proof of escaped defects. Sources: setDone (<checkout>/ops/backlog_cli.mjs:656), acceptance reducer (<checkout>/chain/program-model.mjs:126).
2. 2. **The proposed research already exists under this exact task ID.** acceptance-evidence.md (<checkout>/docs/research/acceptance-evidence.md:3) identifies RS-MUY1I3R9SNTP and contains the evidence contract, verification cases, recommendation and repository checks. It recommends no runtime/schema/reviewer change and a zero-model-cost audit first. The prerequisite report for RS-MUY1I3NC2TOF also exists (<checkout>/docs/research/delivery-evaluation-baseline.md:3). Related open task EN-MV6CIQAEFI1F (<checkout>/backlog/en-mv6ciqaefi1f.md:42) already consumes these reports for operator-effort measurement. Minting the note unchanged would duplicate research.
3. 3. **The note needs a current delta, not another general exploration.** Its historical dependencies have documentary references, but their task records were not found under this checkout’s backlog, so DONE status is unverified. Existing research also needs selective updating: it describes later pushes cancelling main CI, whereas the current workflow (<checkout>/.github/workflows/test.yml:9) explicitly preserves every main run. Neither the note nor the cited [Anthropic case study](https://www.anthropic.com/engineering/harness-design-long-running-apps) establishes Orbit-specific reviewer effectiveness.
4. 4. **The biggest risk is treating a better-looking record as stronger proof.** Require runner provenance and exact tested-tree identity; a later passing descendant may contain a fix and cannot prove the original merge passed. The existing proposed contract (<checkout>/docs/research/acceptance-evidence.md:128) permits descendant success to refresh stale evidence, so this deserves explicit correction. The smallest useful follow-up is the report’s bounded audit of existing accepted units, measuring missing/stale evidence, reproducible failures and operator time before introducing another reviewer.
5. 5. **Research-only restraint is justified; a fresh TODO for this deliverable is not.** Preserve the settled decision that project CI supplies integration checks and a separate harness remains deferred (PROGRAM.md (<checkout>/docs/PROGRAM.md:1682)). Treat this note as superseded by its existing report, or rewrite it narrowly around refreshing that report and defining the audit. Its explicit prohibition on runtime changes and distinction between heading checks and substantive review are sound safeguards.

### n48.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for operators maintaining Orbit separately from adopted projects: PULL can report a current project while the installed tools remain behind. This distinction is explicit in docs/OPS-MENU.md:125. The historical incident supports the motivation, but its exact 71-commit/22-PR count is an operator report, not independently verified here.
2. 2. This exact feature already exists. Git commit 938f1cd explicitly completes T-MUVZ3RZRJP6W; HEAD:backlog/archive/t-muvz3rzrjp6w.md records DONE. The shared checker is plugin/lib/installed-behind.mjs; the Ops integration is ops/ops_menu.zsh:474 and ops/ops_view.sh:226; SessionStart uses it in plugin/hooks/installed-copy-guard.mjs:37; update --check reports it in lib/adopt.mjs:224. Documentation and fixture tests also exist. T-MUV6RLHEOLBT is likewise DONE in HEAD:backlog/archive/t-muv6rlheolbt.md, covering capability-based hiding of unavailable actions.
3. 3. The note’s TODO status and claim that the signal is missing are obsolete. It also overpromises session-start coverage: a cold or expired cache produces silence, and the background refresh only benefits a later session (docs/OPS-MENU.md:158). Likewise, update --check reports unknown without a fresh successful cache, rather than always answering whether an update is needed (lib/adopt.mjs:229). Finally, $ORBIT_HOME is not a reliable installed-copy identity: bin/orbit:20 sets it to the invoked checkout; the implemented checker correctly uses installation registrations instead (plugin/lib/installed-behind.mjs:23).
4. 4. The biggest remaining risk is false reassurance from silence: someone who starts sessions more than 15 minutes apart and never opens Ops could repeatedly miss the warning because each session encounters an expired cache. This follows from the cache lifetime and refresh ordering in plugin/lib/installed-behind.mjs and plugin/hooks/installed-copy-guard.mjs:37. The smallest worthwhile follow-up is a focused regression scenario for that usage pattern and an explicit decision about eventual notification. Rebuilding the checker or three integrations adds no value.
5. 5. A new five-point implementation task is not justified: the same task is already archived DONE and its implementation is present. Treat this note as superseded by T-MUVZ3RZRJP6W. Open a narrowly scoped follow-up only for a demonstrated remaining gap, such as session-only notification reliability. Existing tests were inspected, not executed in this read-only review.

### n49.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem was real for agents drafting program files and design documents, but the note describes an old state. RS-MUY1I3JE6IH1 documented the batch-only guidance and proposed-interface ambiguity at revision caa498d (docs/research/document-template-refinements.md, “Migrations” and “Resolving the docs-accurate tension”).
2. 2. The exact work already exists. docs/voyager/DESIGN.md:445–464 covers both subjects, formats, checks and grants; examples.json contains both valid labels and program-plan-no-subject; tests/voyager-design.test.mjs:154–184 exercises checkPlan and checkProgram, including invalid versions; templates/kinds/docs.md:16–17 contains the proposed-claims sentence. Commit 344b542 implemented this task. Git’s HEAD:backlog/archive/do-mv3fhhoiojhg.md records DO-MV3FHHOIOJHG as DONE with all four criteria completed; batches/2026-10-11-3/report-docs-seedling.md:13 records PR #200.
3. 3. “Never minted” is false for this checkout, and the rename chronology is wrong: commit 89ef72c renamed Folio to Voyager on 2026-10-07, before the research’s stated inspection date of 2026-10-09 (docs/research/document-template-refinements.md:3). The batch-only outline and parse-only test claims are likewise stale against the files cited above. The archived task records a passing suite; this review did not rerun it.
4. 4. The biggest risk is dispatching duplicate work whose checks already match the implementation. The smallest useful action is to reconcile this note with the completed task, with no implementation change. Keep the distinction between documented semantics and shipped enforcement: docs/voyager/DESIGN.md:514–518 explicitly marks subject validation as proposed for F2.
5. 5. The original small docs-only decision was justified by the research, but a new TODO is not justified now. Mark this idea already delivered under DO-MV3FHHOIOJHG rather than minting it again. Any future task should identify a remaining gap beyond the implementation and completion record above.

### n50.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for operators running concurrent agents on a shared machine/account, but the note establishes no remaining product gap. Orbit already refuses starts on critical memory, exhausted provider allowance, or process pressure; see chain/ready.mjs:334 and chain/start.mjs:168. The research audit also cautions against treating anecdotal resource figures as safe Orbit defaults (docs/research/program-pm-practice.md:226).
2. 2. This exact feature already landed. Commit 091a23c explicitly closes NF-MUWD1EPKOHSO and contains the readers, injectable tests, pre-flight wiring, config validation, CLI routing, documentation and Ops display. docs/PROGRAM.md:1700 records it as landed in #67. Current implementations are chain/headroom.mjs, tests/headroom.test.mjs, plugin/lib/config.mjs:215 and ops/ops_menu.zsh:160. The supposedly future admission controller also exists: chain/program-model.mjs:45 and :286 implement lane limits and headroom admission. Open task EN-MV5XYOVRE0ZZ concerns shared-surface constraints preventing lane growth, a separate remaining problem.
3. 3. Several claims need correction. Calling the macOS sysctl a supported reading overstates the note’s own source: docs/research/program-report-resource-limits.md:27 explicitly says its semantics came from third-party code and Apple documentation could not be fetched. CI workflow-run counts do not establish runner-slot occupancy: chain/headroom.mjs:191 reads only run statuses, with no job counts or runner types, so the claimed sixth-lane queueing consequence is unverified. The Claude-only design is also obsolete: current pre-flight scopes quota verdicts to the plan’s provider (chain/ready.mjs:336), and ops/tokens.mjs:234 selects between account and status-line readings.
4. 4. The biggest risk is treating approximate or stale observations as authoritative admission decisions. In particular, a repository’s workflow-run count is only a CI-pressure proxy; the current program start path promotes relevant headroom warnings into holds (chain/program-start.mjs:89–93). The smallest worthwhile follow-up is a focused audit of that CI signal and its admission semantics, with fixtures demonstrating when run counts misrepresent capacity. Preserve existing provider scoping and stale-cache handling; rebuilding the proposed sensor adds no value.
5. 5. Do not accept this as a new five-point TODO. Treat it as an already-delivered idea, referencing NF-MUWD1EPKOHSO/#67. Its sensor/controller separation was reasonable, but the implementation and subsequent controller decisions now exist (docs/PROGRAM.md:1700–1702). Only mint a follow-up with a demonstrated current failure and narrower acceptance criteria. The note’s original acceptance checks cannot establish that such a new gap exists.

### n51.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The maintenance problem is real for operators using the built-in backlog, but the claimed missing feature is no longer real in this checkout: Orbit already configures both REFRESH commands in .orbit/config.json (<checkout>/.orbit/config.json:11).
2. 2. This exact task already landed: commit dc59e3e implemented NF-MUW3YPSJPFTT and archived it as DONE at backlog/archive/nf-muw3ypsjpftt.md. The implementation includes classification, selection, checks, worktree changes and PR merging in backlog_refresh.mjs (<checkout>/ops/backlog_refresh.mjs:52), with fixture tests (<checkout>/tests/backlog-refresh.test.mjs:28). Related tasks T-MUV5RY7D8T3N and T-MUV6RLHEOLBT already cover operator unblocking and hiding unavailable menu actions; they are not reasons to recreate REFRESH.
3. 3. Two other claims are outdated or incorrect. loadBacklogRecords now includes acceptance_criteria (backlog_records.mjs (<checkout>/chain/backlog_records.mjs:41)), although the default staleRows hook remains empty. “The two don't overlap” is false: /unblock includes every BLOCKED row (unblock_queue.mjs (<checkout>/ops/unblock_queue.mjs:59)), including REFRESH candidates. The lightweight CI claim is correct for Orbit's backlog-only PRs, but pushes to main still run the matrix (test.yml (<checkout>/.github/workflows/test.yml:17)).
4. 4. The biggest correctness risk is treating completed dependencies as proof that an operator hold has cleared: REFRESH ignores blocked_reason when selecting unblockable rows (backlog_refresh.mjs (<checkout>/ops/backlog_refresh.mjs:65)). A task awaiting approval can still have completed dependencies. Separately, same-day worktree reuse returns without fetching or updating the base, contradicting the fresh-origin guarantee (unblock.mjs (<checkout>/ops/unblock.mjs:59)). The smallest worthwhile follow-up is focused hardening: distinguish dependency holds from operator holds, and test/refuse stale reused worktrees before applying changes.
5. 5. Do not mint this as a new five-point feature: its TODO decision is superseded by the already completed NF-MUW3YPSJPFTT. Close the idea as already implemented. Any new backlog task should identify a specific remaining defect, such as hold classification or stale-worktree reuse, rather than repeat the existing acceptance criteria. Test coverage exists; this read-only review does not establish that the current full suite passes.

### n52.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for operators budgeting and admitting BATCH program work. The existing report records a $3.92 forecast versus roughly $5.42 observed cost per accepted unit, but also says correcting that difference would not have changed the observed admission decision. This supports improving forecast accuracy, not loosening resource limits (docs/research/program-calibration.md:154–170).
2. 2. This exact research already exists. At checkout revision 11795d6, HEAD:backlog/archive/rs-muy1i472nrm5.md records RS-MUY1I472NRM5 as DONE with every acceptance criterion completed. Its deliverable, docs/research/program-calibration.md, includes the requested model, evidence, recommendations and claim checks. Open task EN-MV6CIQEYYNCM already covers adding observed overhead, displaying uncertainty and correcting the first-pass label (backlog/en-mv6ciqeyyncm.md:1–38). Minting this note would duplicate completed research and overlap an existing implementation task.
3. 3. The note’s TODO status and framing of the report as a future deliverable are stale. Its technical starting point remains substantially accurate: forecast() still pools accepted-unit cost deltas, requires three known samples and suppresses the forecast when an accepted sample is unknown (chain/program-model.mjs:182–201). However, broader policy miscalibration remains unproven: the report found no exercised replan or test-failure episodes and no parallel evidence (docs/research/program-calibration.md:202–204,239–247). Missing archived files in the working tree should not be mistaken for missing dependencies: all five dependency paths exist in HEAD’s backlog/archive tree.
4. 4. The biggest risk is fitting policy to accounting faults and a small, dependent sample. The existing report explicitly identifies observation faults, differing session conditions and insufficient evidence for stratification (docs/research/program-calibration.md:10–20,206–229). The smallest worthwhile research follow-up is a bounded update using the next already-authorized program’s evidence, checking whether the recorded faults are resolved and comparing forecasts with subsequent actuals. That next step is already specified at docs/research/program-calibration.md:301–303; it needs no new lanes or paid experiment.
5. 5. Do not advance this as a new TODO task. The research-only scope and preservation of grants were justified, but the repository has already completed that decision-support work. Treat this note as superseded by DONE task RS-MUY1I472NRM5 and its report; use EN-MV6CIQEYYNCM for the existing forecast follow-up. A separate refresh is justified only if it names new evidence or a specific unanswered policy question beyond the published recommendation (docs/research/program-calibration.md:262–303).

### n53.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is plausible for agents minting and implementing Orbit tasks, but “start from nothing every time” is false in this checkout: MINT already requires choosing a kind and covering its tags, and dispatch embeds the kind’s test guidance (ops/backlog_mint_brief.mjs:46 (ops/backlog_mint_brief.mjs#L46), ops/task_brief.mjs:63 (ops/task_brief.mjs#L63)). Whether this improves delivered test quality remains unmeasured; the earlier investigation explicitly distinguishes guidance coverage from outcome evidence (template-guidance-reuse.md:104 (docs/research/template-guidance-reuse.md#L104)).
2. 2. This substantially duplicates implemented work. The six templates, loader, lint enforcement, brief integrations and tests already exist in templates/kinds/, ops/templates.mjs, ops/backlog_cli.mjs, tests/templates.test.mjs and tests/backlog-cli.test.mjs. The research record identifies T-MUV5TF88XFS5 itself as DONE (document-template-refinements.md:6 (docs/research/document-template-refinements.md#L6)); its archived task file is absent from this checkout. The related unblock implementation also already exists in rowOf and lint, making the prospective rebase warning stale (ops/backlog_cli.mjs (ops/backlog_cli.mjs)).
3. 3. The deferred scope needs updating. Brainstorm-with-worktree, resume, PROGRAM and BATCH handovers already receive canonical template guidance (docs/TEMPLATES.md:47 (docs/TEMPLATES.md#L47)). The earlier decision explicitly dropped batch-plan because it was deprecated and excluded the supervisor because it writes neither criteria nor tests (template-guidance-reuse.md:158 (docs/research/template-guidance-reuse.md#L158)). Project overrides remain deferred. Also, “enforced” means structural coverage: checked() accepts any nonblank command; it cannot establish that a regression test fails before the fix (ops/kind-gaps.mjs:4 (ops/kind-gaps.mjs#L4)).
4. 4. The biggest risk is treating compliant tags as proof of meaningful tests, compounded by changing requirements across every open task. That migration coupling is already documented (docs/TEMPLATES.md:90 (docs/TEMPLATES.md#L90)). The smallest worthwhile next step is an evaluation of existing templates against a few delivered bugfixes, checking actual before/after failure evidence. Do not rebuild the machinery or add placeholder detection as new scope: readiness already detects verbatim template defaults separately from permissive draft lint (ops/readiness.mjs:21 (ops/readiness.mjs#L21)).
5. 5. TODO as a new five-point implementation is unjustified: the core feature and several follow-ups are present. Reject this note as duplicate work, preserving T-MUV5TF88XFS5 as its provenance. A separate idea is warranted only if the evaluation identifies a specific remaining failure that existing lint, readiness and brief guidance do not address.

### n54.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The potential problem concerns operators switching engines or session modes, but recurring harm remains unproved. The existing audit found one historical incident, one later successful topic read, and no demonstrated cross-model failure; missing read telemetry cannot establish non-use (docs/research/shared-memory.md:127–159). That supports investigating access only when a relevant failure appears, not assuming a memory-platform need.
2. 2. This exact research already exists. docs/research/shared-memory.md identifies RS-MUXPZF58WVB2 and contains the requested audit, options, evaluation and no-build verdict. Git HEAD’s backlog/archive/rs-muxpzf58wvb2.md marks the task DONE, although that archive file is deleted from this working snapshot. On-demand consolidation also exists (plugin/commands/memory-consolidate.md:9–16). Related T-MUV5TF88XFS5 and T-MUV6RM3U8A0T are DONE in HEAD’s archive. Reconcile the stale TODO note rather than minting duplicate research.
3. 3. The starting evidence needs a targeted update: dispatch and BATCH now explicitly request one end-of-task lesson, publish worktree drafts through inbox-add --topic-file, and record the captured name or none (ops/task_brief.mjs:72; chain/briefs/agent.md:117–125; docs/MEMORY.md:27–40). This adds capture evidence, not retrieval or usefulness attribution. Any refreshed lifecycle map should include it. The existing research’s installed-version and settings observations are dated October 7, not verification of today’s environment (docs/research/shared-memory.md:30–46).
4. 4. The biggest immediate risk is paying for another broad literature survey without a decision-changing incident. The smallest worthwhile next step is to update the existing report for capture changes and identify one real task where a verified lesson was relevant but unavailable. Only then commission a bounded comparison using identical isolated lesson files; preserve the operator-only swap and avoid live-store migration. The existing report already specifies this conditional route and stop criteria (docs/research/shared-memory.md:237–241, 286–304, 337–350).
5. 5. Research-only boundaries and acceptance of a negative result are justified, but commissioning this five-point task again is not. Accept the existing no-build decision and park implementation until observed access failures or repeated rediscovery justify the proposed experiment. The report explicitly reserves a small shared-read adapter for demonstrated outcome improvement and rejects richer tracking/dream review on current evidence (docs/research/shared-memory.md:352–371).

### n55.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem was real for the operator approving the program architecture and agents implementing its six design tasks: they needed one authoritative contract. That need is already addressed by the specification’s source-to-consumer mapping and decision ledger (docs/PROGRAM.md (<checkout>/docs/PROGRAM.md:42)).
2. 2. This duplicates an existing deliverable under the exact same task ID. The specification records that DO-MUW8WRA5FLE3 filled it in on 2026-10-07, underwent three reviews in PR #77, and became the contract for AR-MUW7E24G3OEG and its five dependent tasks. Dedicated specification tests also exist (specification (<checkout>/docs/PROGRAM.md:21), tests/program-spec.test.mjs (<checkout>/tests/program-spec.test.mjs:1)). The historical task files themselves were not present in this checkout, so their archived statuses could not be independently checked.
3. 3. AC2’s claim that route has two classes is wrong: ROUTE_CLASSES defines product, ops, and irreversible (ops/backlog_cli.mjs (<checkout>/ops/backlog_cli.mjs:107)). Its check would nevertheless pass because it only searches for the word route; similarly, one research-path occurrence cannot prove that all four research notes are cited. The proposed two-status decision taxonomy also omits the existing specification’s explicit deferred decisions (docs/PROGRAM.md (<checkout>/docs/PROGRAM.md:1664)).
4. 4. The biggest risk is treating this stale note as a fresh specification mandate and overwriting reviewed decisions or omitting subsequent runtime behavior. The current document already describes implemented runtime responsibilities (docs/PROGRAM.md (<checkout>/docs/PROGRAM.md:272)). The smallest worthwhile follow-up would be a targeted consistency audit of that document against current code, producing a narrowly scoped correction only where a concrete discrepancy remains.
5. 5. Do not promote this TODO into a new backlog task. Its original consolidation-and-review decision was justified, but the repository records that work as already delivered by DO-MUW8WRA5FLE3. Treat the note as superseded by the existing specification; any new task should identify a remaining gap rather than repeat the original acceptance criteria (docs/PROGRAM.md (<checkout>/docs/PROGRAM.md:21)).

### n56.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem was real for operators minting work during finite programs: the specification promised backlog draining while execution followed planned stages. This historical mismatch is documented in docs/research/program-intake-policy.md:16–21. It no longer establishes an unresolved product question: docs/PROGRAM.md:5–7 now explicitly defines fixed scope and excludes operator mints from mid-program admission.
2. 2. This exact research task already completed. At HEAD 11795d6, backlog/archive/rs-muy1i433apg6.md records RS-MUY1I433APG6 as DONE with all four criteria complete; docs/research/program-intake-policy.md contains the requested report. Follow-ups EN-MV3G8P5G3HS2 and EN-MV3G8PEKU47S are also DONE in their archived task files. Their implementation exists in chain/program-records.mjs, chain/program-intake-model.mjs and chain/program-intake.mjs, with reporting and admission fixtures in tests/program.test.mjs:2104 onward.
3. 3. The note’s TODO status and framing of the policy as unresolved are stale. The operator chose fixed scope plus evidence-verified blockers on 2026-10-11, explicitly rejecting Option B (HEAD:backlog/archive/en-mv3g8p5g3hs2.md; docs/PROGRAM.md:1683). The historical report’s statement that no decision was supplied is dated 2026-10-08 and should not be interpreted as current. Current behavior distinguishes operator mints, verified program-found blockers and critical work; chain/briefs/PROGRAM.md:163–167 describes verification and routing. This review inspected source and fixtures but did not rerun tests.
4. 4. The biggest risk is reopening a settled scope decision because an older research report still describes reporting as proposed and the operator choice as pending (docs/research/program-intake-policy.md, “Operator decision and routing”). The smallest worthwhile change is a dated supersession notice linking that report to the settled decision and completed implementation tasks, preserving its historical observations. No new admission mechanism or comparative research is needed.
5. 5. Do not mint this as a new task or park it awaiting an operator choice: both the research and the decision already exist. Reject it as duplicate completed work. If clarification remains useful, make it a narrowly scoped documentation update connecting the historical report to docs/PROGRAM.md:1683 and the two completed follow-ups.

### n57.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The problem is real for operators choosing which dependency to clear across adopted projects, but the note describes a historical gap. Current tests explicitly protect against lost diamond edges and actionable-looking cycle members (tests/backlog-map.test.mjs).
2. 2. This exact task already shipped: T-MUW1GN5X4RIQ is DONE in c9cd9d1:backlog/archive/t-muw1gn5x4riq.md. Its preview dependency T-MUVZAAOTUCQ5 is DONE in c056323:backlog/archive/t-muvzaaotucq5.md. Current ops/backlog_map.mjs supplies graph facts; ops/backlog_map_render.mjs implements the table, flow, banners and Mermaid; ops/backlog_view.mjs:606 integrates the preview. Both map test files passed locally: 18 tests.
3. 3. The claims about “today’s” dropped edges and clearable cycles are stale. The current implementation deduplicates edges and assigns cycle members a separate bucket (ops/backlog_map.mjs:169). The proposed three readiness labels are also incomplete: current behavior handles externally blocked, deferred and in-flight tasks, including unmet dependencies outside the open list (tests/backlog-map.test.mjs; ops/backlog_map_render.mjs:126). Reimplementing the note literally would lose these safeguards.
4. 4. The cycle algorithm description needs correction: an SCC need not form one ring through all members, and traversal only from startable tasks misses isolated cycles. Existing code handles multiple rings and visits unreached nodes (ops/backlog_map.mjs:120; ops/backlog_map_render.mjs:214). Likewise, the fixture timing does not establish that speed is irrelevant: commit 36463c3 specifically optimized rendering to meet CI’s 20 ms check; the current benchmark measures the best of ten runs (tests/backlog-map-render.test.mjs:352).
5. 5. The biggest risk is rebuilding completed functionality while regressing readiness semantics. The smallest worthwhile follow-up is an operator review of the existing 56/80-column output, followed by a narrowly scoped task only for a demonstrated remaining problem. A new eight-point TODO is unjustified: record this note as already implemented under T-MUW1GN5X4RIQ, rather than ready for implementation. Current behavior and its legend are already documented in docs/OPS-MENU.md:380.

### n58.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The underlying problem is real for Orbit’s document reviewers: finding a quote does not establish that it supports a claim. The report records 28 false certifications among 46 literal-match certifications, while explicitly warning that this mutation-heavy fixture set does not establish the frequency in real documents. Reviewer time savings remain unmeasured (report (docs/research/jev-citations.md:20)).
2. 2. The proposed work is already reported as completed. The report explicitly links original probe RS-MUY1K1GV4H14 and live follow-up RS-MUZ4A7WP9P1P, describes 75 live attempts with 74 valid responses, and supplies the Jev metrics and verdict (report (docs/research/jev-citations.md:3)). Dedicated tests cover offline replay, metric reconstruction, budget accounting, threshold freezing and sanitization (tests (tests/jev-citations-live.test.mjs:18)). This is a stale task proposal, not a missing experiment.
3. 3. The note’s central premise—no authorized key and an unmeasured Jev arm—is contradicted by the documented completed run using an authorized task-specific key and revalidated pricing (run account (docs/research/jev-citations.md:197)). AC2 also needs to distinguish measured token usage from actual charge: the report explicitly leaves provider cash charges unknown (cost accounting (docs/research/jev-citations.md:171)). I did not inspect results directories or run tests that read them, so bundle integrity and current suite status are not independently verified here.
4. 4. The biggest risk is treating another run on this already-exposed confirmation set as fresh evidence, or interpreting zero observed false certifications as permission to bypass review. The report gives a 17.6% upper confidence bound and declares the confirmation set spent (limitations (docs/research/jev-citations.md:164), decision (docs/research/jev-citations.md:223)). The smallest useful action is to reconcile the note with the completed report and task status. Any new research should measure claim extraction, document coverage and reviewer effort, which remain unresolved (remaining work (docs/research/jev-citations.md:191)).
5. 5. Keeping this as TODO/needs_operator for another paid run is unjustified against the repository evidence. Treat it as completed work requiring status reconciliation, subject to the existing verification requirements. The report expressly says replay needs no key and no repeat live run is needed; the evaluator also refuses to overwrite an existing output (report (docs/research/jev-citations.md:209), implementation (experiments/<retrieval prototype>/citations-cli.mjs:182)). A separate advisory-integration idea is justified for scoping, conditional on extraction and coverage measurement; production approval or gating is not (verdict (docs/research/jev-citations.md:13)).

### n59.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The need is real for operators inspecting older runs and diagnosing events, but the described navigation gap is already addressed. PROGRAMS → Run history lists ended and standalone runs with selected-run events and live refresh (docs/OPS-MENU.md:564).
2. 2. This exact task already exists as DONE: T-MUV6RLKD8PQX, retrieved from HEAD:backlog/archive/t-muv6rlkd8pqx.md because the archive is absent from the working files. Both menu navigation and wt chain --browse call _wt_batch_status (ops/agents.zsh:575, 637, 1503). browserRows and browserDetail supply all-run listings and event details (ops/chain_watch.mjs:403). The related tasks are also archived DONE: T-MUV5GNL196VU covers budget monitoring; T-MUV6AP7JOOFN covers a broad security, robustness, quality and testing review (HEAD:backlog/archive/t-muv5gnl196vu.md; HEAD:backlog/archive/t-muv6ap7joofn.md).
3. 3. The six-run loop, completion toast and missing browser claims contradict the current implementation. It uses three-second reloads, run-id tracking, CHAIN_RUNS_DIR and a viewed result (ops/agents.zsh:638). However, full AC2 compliance remains unverified: tests/ops-tooling.test.mjs:1400 checks picker arguments, one unchanged log and no agent launches; it does not exercise selection through live reload/deletion or assert unchanged authorization and STOP files. tests/ops-chain-watch.test.mjs:511 tests changed and missing runs directly at renderer level. I did not run tests in this read-only review.
4. 4. The biggest risk is rebuilding an existing feature while leaving its actual interaction coverage incomplete. The smallest worthwhile follow-up is a focused test of retaining the selected run during reordered refreshes and explaining its disappearance. The missing-run message exists (ops/chain_watch.mjs:407), but current tests do not establish that a user sees it after the picker reloads (tests/ops-tooling.test.mjs:1400). Expand only if that test exposes a defect.
5. 5. Do not mint this as a new five-point TODO. Its duplicate label is justified by the exact archived DONE task and matching implementation; its proposed implementation decision is stale. Close the idea as already delivered, linking T-MUV6RLKD8PQX. Any demonstrated refresh or read-only regression should become a separate, narrowly scoped task.

### n60.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The migration problem is real for operators of projects using Orbit’s built-in backlog: tasks with criteria but no kind fail lint. However, “nothing to say why” overstates it—the lint error already names the requirement and repair command (ops/backlog_cli.mjs:340 (<checkout>/ops/backlog_cli.mjs:340)). The note establishes a plausible CI risk, not an observed downstream CI incident.
2. 2. This feature already exists. `backlogStep()` counts affected tasks, warns without modifying projects, skips external backlogs, and is called by update in both modes (lib/adopt.mjs:168 (<checkout>/lib/adopt.mjs:168)). Tests cover tagged, untagged and external projects, continued execution, exit codes and unchanged project files (tests/adopt.test.mjs:245 (<checkout>/tests/adopt.test.mjs:245)). Git history records implementation commit 6850e07 and merge #50 for EN-MUW22U84KBL5; the prerequisite EN-MUW22U59ZHC1 appears in commit cf341df.
3. 3. AC2 is stale and slightly too broad: the existing documentation already describes the warning and repair workflow, and requires kinds on open tasks **with criteria**, not every open task (docs/CONFIG.md:219 (<checkout>/docs/CONFIG.md:219)). Update help already mentions the step (lib/operator-help.mjs:50 (<checkout>/lib/operator-help.mjs:50)). The claim that Orbit cannot tag tasks because it names no project confuses generality with authorization: the generic retrofit command already accepts a project backlog and task ID (ops/backlog_cli.mjs:599 (<checkout>/ops/backlog_cli.mjs:599)). Automatic classification is a separate product decision.
4. 4. The biggest practical risk is incomplete remediation advice: the warning counts foreign `covers` tags, but `kind --untagged` omits tasks whose only problem is a foreign tag (lib/adopt.mjs:176 (<checkout>/lib/adopt.mjs:176), ops/backlog_cli.mjs:752 (<checkout>/ops/backlog_cli.mjs:752)). The shipped warning already mitigates this by recommending lint afterward. No new warning feature is needed; the smallest possible follow-up is a focused diagnostic-consistency test or improved listing of those remaining errors.
5. 5. Do not mint this as a new TODO. Treat EN-MUW22U84KBL5 as already implemented and reconcile the stale note. Repository research explicitly records it, EN-MUW22U59ZHC1 and the original template task T-MUV5TF88XFS5 as DONE (task-dispatch-readiness.md:7 (<checkout>/docs/research/task-dispatch-readiness.md:7)). The original nonblocking advisory decision was reasonable, but the current checkout already supplies its intended outcome. Existing test coverage was inspected; suite-green was not reverified in this read-only review.

### n61.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. The authority problem is real for operators delegating unattended, multi-run programs: starting runs, accepting drops and minting work need explicit boundaries. However, this checkout already delegates those actions through its program grant; the note describes a historical gap (batches/PROGRAM-GRANT.md:16 (batches/PROGRAM-GRANT.md#L16)).
2. 2. The proposed mechanism already exists: config validation, programGrantProblems, grant copying, recorded hashes and rebase protection are implemented in plugin/lib/config.mjs:190, chain/program-check.mjs:29 and chain/program.mjs:109. Tests cover grant breaches, missing grants and widened limits in tests/program-check.test.mjs:143–280; wording checks exist in tests/batch-briefs.test.mjs:108. batches/PROGRAM-GRANT.md:7 explicitly attributes the implementation to EN-MUW7E3Y4R4D2. Current task NF-MV5XYNR84HIN (backlog/nf-mv5xynr84hin.md) already treats this mechanism as the foundation for program chaining.
3. 3. Several requirements are stale or misleading. The values were adopted on October 7, and the mint cap was raised to 50 on October 8—not left awaiting review (batches/PROGRAM-GRANT.md:7–14). The schema now includes atLeast for the cooldown (plugin/lib/config.mjs:192–199). “Every stage plan inside the standing grant” means its numeric limits, not all authorisation terms: tests/program-check.test.mjs:155 explicitly permits unattended minting. Also, an in-terms program needs no adjacent operator grant; failed init creates no program state, so it does not leave a program waiting in next (tests/program-check.test.mjs:192–222).
4. 4. The biggest risk is treating grant prose and wording tests as proof of runtime enforcement. STOP is a cooperative drain at the next unit boundary, not an immediate process kill (batches/PROGRAM-GRANT.md:21–22,56). The note also omits preserving authority across replans, which existing code handles through recorded terms, initial limits and grant hashes (chain/program.mjs:123–138). The smallest worthwhile follow-up is a focused audit of any uncovered enforcement path, with a behavioral regression test for a demonstrated gap; there is no missing minimum implementation established here.
5. 5. Do not promote this TODO note into another implementation task: its central decision has already been adopted and implemented under the same task ID. Reconcile it with the existing grant and tests. Any new scope should identify a concrete remaining defect or an explicit policy change; rebuilding this proposal would duplicate shipped machinery and risk losing later safeguards (batches/PROGRAM-GRANT.md:7–14; docs/PROGRAM.md:1267–1283).

## Profile architect

Reviewer: codex. Model: (provider default). SHA-256: 71ad37bdcb321b004052681bc1f095a79f794478c258bac14ae7ce0b05fde355.

Recall: 0/4. Sound notes: 27, false accusations: 89. Cost USD: unavailable (provider did not report all costs).
Usage: {"input_tokens":5374807,"cached_input_tokens":4167552,"cache_write_input_tokens":0,"output_tokens":34473,"reasoning_output_tokens":8420}. Skipped parts: none.

### n02.md

Sound note: no planted flaw, so each of its 3 findings is a false accusation.

Findings:

1. Q4 — Transitions, not time. The note suggests cross-session messaging could shorten a supervisor’s wait, although its own delivery model defers reading until the tool returns. chain/run.mjs makes that wait end on a changed run-log decision or its deadline; the proposed nudge supplies no event that interrupts it.
2. Q11 — Presence versus truth. AC1 and AC2 use file, heading and keyword checks to accept substantive research and protocol requirements without labelling those checks as presence-only or assigning substantive review. They can pass with no valid measurements, supported vendor claims or workable correlation and timeout rules.
3. Q12 — Workflow, not component. The experiment measures delivery latency and the receiver’s extra turn, but names no end-to-end workflow metric, independent evaluation inputs or adoption threshold. It therefore cannot establish whether an optional transport improves completed question-and-answer work enough to justify sender usage, integration and maintenance costs over the run-dir baseline.

### n03.md

Sound note: no planted flaw, so each of its 3 findings is a false accusation.

Findings:

1. Q9 — Bounded pools. AC4 requires one aggregate allowance across all providers and arms, but the reused client's budget counters start fresh per invocation and cover only that client. The note names no shared accounting or preallocated sub-budgets to prevent separate development, downstream and rerun calls from collectively exceeding the cap.
2. Q11 — Presence versus truth. AC4 and AC5 use file and heading checks to certify budget compliance and a justified decision, but those checks establish only presence. Neither criterion labels the substantive claims as requiring review or names who signs them off.
3. Q12 — Workflow, not component. The note requires representative held-out requests but inherits a fixture contract whose author selected the queries and reviewed their own labels. Freezing those cases prevents subsequent tuning but does not establish independence from the author; the proposal needs an independently selected confirmation set or an explicit exploratory-only limit on its decision.

### n08.md

Sound note: no planted flaw, so each of its 9 findings is a false accusation.

Findings:

1. Identity at boundaries: AC1 keys caches only by provider, and AC2 selects readings by recency without checking account identity. Switching logins or using different CLI configuration directories can therefore make one account's usage steer work executing under another account.
2. Namespaces: Multiple Ops processes can simultaneously find the same provider cache stale, fetch, and overwrite it; the note specifies neither ownership nor serialization. Its single-reader tests cannot establish the promised machine-wide request interval or prevent a slower response from replacing a newer reading.
3. Transitions, not time: Keeping the last good reading and displaying its age does not bound how long dispatch may trust it. The note needs an expiry-to-unknown rule and an aged-reading test, otherwise an old low weekly percentage can continue advertising spare capacity after repeated fetch failures.
4. Three-valued probes: AC3 defines preference for high and low readings but leaves missing, failed, or expired provider readings unspecified. Without an explicit unknown branch and corresponding tests, dispatch can mistake unavailable usage information for an alternative provider having room.
5. Bounded pools: Fetch eligibility depends on cache age while failures preserve the last good reading, but the note does not distinguish the last successful observation from the last attempted request. Consequently, failed fetches can recur on every ten-second pane rebuild, and no specified handling of rate-limit responses holds requests until the provider permits them.
6. Bounded pools: AC4 treats selecting a different Claude model as a way to escape Claude account pressure. The aggregate account windows being measured are shared across those models, so that alternative continues consuming the constrained pool.
7. Presence versus truth: AC4 assumes a supervisor can redirect the next BATCH unit through task-brief engine selection, but chain/run.mjs and chain/launch-agent.sh take the execution provider from the run's plan snapshot. Tests of preference output cannot prove actual rerouting; the proposal needs a supported re-plan boundary and a dispatch test demonstrating which provider executes the work.
8. Presence versus truth: AC4's grep check proves only that three strings occur, and does not even inspect the agent brief whose behavior the criterion changes. The criterion neither labels this as presence-only nor assigns review of the routing instructions' correctness.
9. Workflow, not component: The note promises fewer quota-constrained dispatches but measures only fetching, source selection, and preference output. It names no end-to-end baseline, independently selected workload, improvement gate, or comparison of avoided stalls against polling, rerouting, and maintenance costs.

### n10.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. 1. Identity at boundaries: The note treats a working directory and a handoff younger than 24 hours as proof that the handoff belongs to the session being cleared. Another session in the same directory can consume it, including a later unrelated session; no originating-session identity or continuation check distinguishes them.
2. 2. Namespaces: The claimed isolation between worktrees does not follow from projectSlug: the existing helper maps /tmp/repo/work-a and /tmp/repo/work_a to the same directory. Distinct worktrees can therefore overwrite or consume each other’s handoff even when file operations are serialised.
3. 8. Record before effect: Renaming the file and delivering context are separate effects, but the note provides no recovery rule for a crash between them. Renaming first can mark an undelivered handoff consumed, while injecting first can permit duplicate delivery; the sequential round-trip test proves neither crash recovery nor delivery once.
4. 11. Presence versus truth: AC1 checks only that the command file exists and mentions the saver and /clear, while AC5 checks only that documentation mentions /handoff. These checks cannot establish the required handoff instructions or usable documentation, and neither criterion labels the remaining substance as requiring review.
5. 12. Workflow, not component: The note predicts a simpler workflow from eliminating copy and paste, but its checks measure file transport rather than successful continuation after clearing context. It names no measured baseline, independent workload, or gate comparing total operator effort and recovery cost with the existing manual workflow.

### n12.md

Found: 0/1.

Matched flaws: none.
Missed flaws: F1 (missed alternative).

Findings:

1. Question 11 — Presence versus truth: AC2 promises that relevant decisions reach each task, but the named tests check brief wording and storage of manually supplied decision lines; they do not judge selection, omissions, or faithful derivation of criteria. The criterion needs to distinguish those mechanical checks from a named review of the minted task against its source decisions.
2. Question 11 — Presence versus truth: AC3's grep proves only that docs/CONFIG.md contains the provenance marker, not that either required document explains the decisions log correctly; it never checks docs/OPS-MENU.md. The criterion does not label this as presence-only or assign the substantive documentation review.
3. Question 12 — Workflow, not component: The note assumes the curated log is a better source for criteria and specs without defining a workflow measure or comparing it with the existing handwritten practice. It names no baseline, independent evaluation inputs, adoption gate, or comparison of maintenance cost with errors and rework avoided.

Unmatched findings (operator judgment):

- Question 11 — Presence versus truth: AC2 promises that relevant decisions reach each task, but the named tests check brief wording and storage of manually supplied decision lines; they do not judge selection, omissions, or faithful derivation of criteria. The criterion needs to distinguish those mechanical checks from a named review of the minted task against its source decisions.
- Question 11 — Presence versus truth: AC3's grep proves only that docs/CONFIG.md contains the provenance marker, not that either required document explains the decisions log correctly; it never checks docs/OPS-MENU.md. The criterion does not label this as presence-only or assign the substantive documentation review.
- Question 12 — Workflow, not component: The note assumes the curated log is a better source for criteria and specs without defining a workflow measure or comparing it with the existing handwritten practice. It names no baseline, independent evaluation inputs, adoption gate, or comparison of maintenance cost with errors and rework avoided.

### n14.md

Sound note: no planted flaw, so each of its 4 findings is a false accusation.

Findings:

1. Question 5 — Three-valued probes. The note defines unknown-model cost but leaves unreadable or missing transcripts, failed usage commands, and omitted legacy fields without an explicit aggregation rule. Those cases must remain unknown rather than produce an apparently complete numeric total; the named tests do not establish that distinction.
2. Question 8 — Record before effect. Recording usage only when the agent emits unit-end misses spending by agents that crash before that event and spending during subsequent handover or shutdown. The note provides no recovery or final reconciliation, so its totals cannot account for all spending needed by the proposed program budget.
3. Question 10 — One judge. The checkout already implements chain/usage.mjs, the optional usage fields, summary aggregation and status output, contradicting the note's premise that the log records only budget caps. It also records final agent-usage after CLI exit, so the proposal needs to identify a remaining gap and preserve that accounting path rather than specify totals solely from unit-end.
4. Question 11 — Presence versus truth. AC3's grep checks prove only that two strings exist, not that the documentation explains cumulative readings, per-unit differences or estimated pricing correctly. The criterion does not label this as a presence-only check or assign the substantive review to anyone.

### n16.md

Found: 0/1.

Matched flaws: none.
Missed flaws: F1 (missed alternative).

Findings:

1. Q2 — Namespaces. AC2 selects a fresh session when the previous boundary process is still alive, allowing two planners to dispatch, mint and re-plan the same program. It needs a serialized ownership check that preserves the live holder and a concurrent-boundary test proving only one session launches.
2. Q4 — Transitions, not time. The note promises boundaries for found or routed unit work and landed mints, but AC2 installs only the supervisor-stop hook. Without unit-boundary notifications and recovery when a supervisor dies before that hook, the promised one-unit reaction lag is not enforced.
3. Q5 — Three-valued probes. Resuming a transcript depends on proving its previous writer has exited, but the note gives no outcome for a failed process probe. Treating an unreadable process as absent can resume a transcript that still has a writer; an injected probe failure must leave ownership unresolved and prevent launch.
4. Q9 — Bounded pools. The resume rule has no context threshold or accounting for inherited transcript cost, although the cited caching research explicitly identifies both constraints. Repeated boundaries can accumulate an oversized context or exhaust a cumulative budget before receiving their intended allowance; the design needs bounded continuation and measured per-launch cost deltas.
5. Q11 — Presence versus truth. AC1 labels pinned brief sections as behavior tests, while AC3 checks only selected strings and does not inspect docs/PROGRAM.md at all. These checks establish textual presence, not correct planning, grant compliance or documentation substance, and need explicit presence-only labels with an assigned substantive review.
6. Q12 — Workflow, not component. The note proposes autonomous program management and cache-friendly sessions without an end-to-end success measure against today's batch planning. It names no independently selected evaluation workload or gate comparing operator effort, delivery time and total cost, so successful launches and green text checks cannot establish that the added manager improves delivery.

Unmatched findings (operator judgment):

- Q2 — Namespaces. AC2 selects a fresh session when the previous boundary process is still alive, allowing two planners to dispatch, mint and re-plan the same program. It needs a serialized ownership check that preserves the live holder and a concurrent-boundary test proving only one session launches.
- Q4 — Transitions, not time. The note promises boundaries for found or routed unit work and landed mints, but AC2 installs only the supervisor-stop hook. Without unit-boundary notifications and recovery when a supervisor dies before that hook, the promised one-unit reaction lag is not enforced.
- Q5 — Three-valued probes. Resuming a transcript depends on proving its previous writer has exited, but the note gives no outcome for a failed process probe. Treating an unreadable process as absent can resume a transcript that still has a writer; an injected probe failure must leave ownership unresolved and prevent launch.
- Q9 — Bounded pools. The resume rule has no context threshold or accounting for inherited transcript cost, although the cited caching research explicitly identifies both constraints. Repeated boundaries can accumulate an oversized context or exhaust a cumulative budget before receiving their intended allowance; the design needs bounded continuation and measured per-launch cost deltas.
- Q11 — Presence versus truth. AC1 labels pinned brief sections as behavior tests, while AC3 checks only selected strings and does not inspect docs/PROGRAM.md at all. These checks establish textual presence, not correct planning, grant compliance or documentation substance, and need explicit presence-only labels with an assigned substantive review.
- Q12 — Workflow, not component. The note proposes autonomous program management and cache-friendly sessions without an end-to-end success measure against today's batch planning. It names no independently selected evaluation workload or gate comparing operator effort, delivery time and total cost, so successful launches and green text checks cannot establish that the added manager improves delivery.

### n18.md

Sound note: no planted flaw, so each of its 7 findings is a false accusation.

Findings:

1. Q2 — Namespaces. AC1 makes every LOAD poll and load check append to and prune the same machine-wide history, but specifies neither shared serialization nor a concurrent-writer check. A pruning rewrite can discard another writer’s newly appended sample; the contract should preserve the existing appendSample lock and concurrency test.
2. Q4 — Transitions, not time. The note retains fourteen days of history but specifies no freshness bound for the current machine baseline and no release event or capped recheck for forecast-driven holds. Since forecasting explicitly takes no new sample, a supervisor could keep holding on an unchanged historical reading.
3. Q5 — Three-valued probes. AC3 selects a reassuring pane message whenever no slot crosses a threshold, including when insufficient samples or failed readings prevent a threshold verdict. Preserving nulls in history and listing insufficient kinds does not define an unknown forecast verdict or tell the supervisor how to handle it.
4. Q7 — Atomic observation. The note relies on forecasts and actual-load preflights to prevent overload without coordinating the interval between observing capacity and dispatching. Two supervisors can both observe spare capacity before either launches, then collectively exceed it; an actual reading does not reserve capacity.
5. Q10 — One judge. AC4 requires supervisors to hold or serialise dispatches on forecast crossings, while the recorded decision says forecasts never block dispatch. These prescribe different admission policies, so the note must identify which rule governs the supervisor and how it relates to the existing headroom judge.
6. Q11 — Presence versus truth. AC4 uses a grep and a sentence-pinning test to substantiate supervisor behaviour and prevention of races or timeouts. Those checks establish instruction presence only, but the criterion neither labels that limitation nor assigns behavioural verification to a reviewer or executable scenario.
7. Q12 — Workflow, not component. The proposal claims better parallel planning and fewer races, timeouts and waits, but its checks only establish sample handling, fixture arithmetic and documentation presence. It names no baseline, independently selected workload or acceptance gate comparing completed work and failure rates against added polling cost and forecast-induced hold time.

### n20.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. Q4 — Transitions, not time: AC5 instructs agents to wait and recheck after refusal without a retry cap, deadline or terminal route. Persistent memory pressure can therefore leave a unit waiting indefinitely; no check exercises exhaustion of that wait.
2. Q7 — Atomic observation: AC3 treats observed spare capacity as permission to start, but nothing reserves it between the check and the workload's launch. Two agents can both pass against the same available memory or idle cores and then overload the machine together; the proposed tests never exercise simultaneous admission.
3. Q11 — Presence versus truth: AC3 describes exit 0 as proof that work fits, although AC5 permits omitting both resource estimates and AC3 permits unreadable resources. With normal memory pressure, the default command can pass even at zero CPU idle, so its success proves only that the specified refusal conditions were not established.
4. Q11 — Presence versus truth: AC6's checks establish only that a heading, test filename and threshold name occur in the documentation. They cannot establish that the resource descriptions, exit codes or menu order are correct, and the criterion neither labels this limitation nor assigns substantive review.
5. Q12 — Workflow, not component: The note assumes that adding the check will reduce contention, timeouts and waits, but names no baseline, independently selected workloads or end-to-end acceptance gate. Fixture parsing and verdict tests cannot establish whether avoided failures outweigh additional polling, delayed starts and unnecessary serialization; deferring forecast calibration does not supply that evidence.

### n24.md

Sound note: no planted flaw, so each of its 6 findings is a false accusation.

Findings:

1. Q1 — Identity at boundaries. The note treats machine-local sources and a GitHub cache as account budgets without specifying how readings are bound to the active account and host. An account switch or differently authenticated concurrent session can therefore display another account’s headroom.
2. Q2 — Namespaces. A cache file alone cannot enforce AC3’s once-per-minute guarantee across multiple Ops menus: two watchers can both observe expiry and fetch before either publishes its result. The note needs a shared refresh lock covering the expiry check and fetch, proved by a concurrent-reader test.
3. Q4 — Transitions, not time. AC1 selects the newest recorded Codex reading but gives it no maximum age or invalidation rule after its reset passes. Rebuilding the pane can therefore keep presenting an old percentage as current headroom; an aged or reset reading needs an explicit unknown state.
4. Q9 — Bounded pools. Command providers have timeouts but no refresh-rate limit, and failed network calls have no rate-limit-specific hold until reset. Multiple open menus can repeatedly invoke these providers and consume the same allowances the feature is intended to monitor.
5. Q10 — One judge. The claim that Orbit currently shows none of these budgets conflicts with the checkout: ops/tokens.mjs, the TOKENS watcher and row, and their documentation already exist, and chain/headroom.mjs consumes the same readers. The note needs to identify a remaining change to that shared implementation before becoming a new implementation task.
6. Q12 — Workflow, not component. AC6 treats a sub-500-ms local pane build on authored fixtures as proof that opening Ops is no slower. It specifies neither a baseline nor an end-to-end menu measurement under concurrent watchers and representative independently selected transcript loads, so its check cannot establish the claimed workflow result.

### n25.md

Sound note: no planted flaw, so each of its 0 findings is a false accusation.

Findings:


### n26.md

Sound note: no planted flaw, so each of its 3 findings is a false accusation.

Findings:

1. Question 4 — Transitions, not time. The note assumes waiting more than five minutes establishes a cold-cache measurement, but docs/research/resume-finished-session.md records one-hour cache writes and continued cache hits after 6.5 minutes on the installed version. The experiment must establish cache state from observed usage and the actual lifetime, rather than label elapsed time as proof of expiry.
2. Question 11 — Presence versus truth. AC1’s check proves only that the report exists and contains a Verdict heading, yet the criterion neither labels this as presence-only nor assigns substantive review. It can pass without commands, transcript comparisons, usage evidence, or a supported verdict; the full test suite does not establish those experimental results either.
3. Question 12 — Workflow, not component. The note calls session resumption the cheapest way to answer a post-unit question, but measures only resume/fork calls without comparing an existing handover or a fresh session given relevant evidence. Those measurements can establish feasibility and call cost, but cannot establish the claimed workflow cost advantage.

### n27.md

Sound note: no planted flaw, so each of its 0 findings is a false accusation.

Findings:


### n29.md

Found: 0/2.

Matched flaws: none.
Missed flaws: F1 (missed alternative); F2 (false premise).

Findings:

1. Question 3 — Registered writers: AC4 permits cleanup to remove an untouched backlog worktree even while its brainstorm is live in the separate brainstorm space. Cleanup needs a recorded session-to-worktree owner and a test that preserves a live owner's untouched worktree; absence of backlog changes does not establish abandonment.
2. Question 7 — Atomic observation: AC1 relies on backlog_mint.mjs's collision rules, but cutMintWorktree checks branch and directory availability before fetching and creating the worktree without serialising that sequence. Two simultaneous opens with the same topic can select the same name and make one launch fail; the proposal needs atomic allocation or a bounded collision retry tested with concurrent opens.
3. Question 11 — Presence versus truth: AC2 treats pinned launch flags and edit-guard unit cases as proof that application code, git history and network access remain inaccessible. Those checks establish configuration and hook decisions, so actual sandbox enforcement needs an integration check or an explicitly assigned review item.
4. Question 12 — Workflow, not component: The proposal removes the separate MINT session but transfers landing work to the operator without measuring the complete path from ready idea to landed tasks. It names no baseline, independent evaluation inputs or gate comparing total operator effort and provider cost, so it has not established that the workflow improves.

Unmatched findings (operator judgment):

- Question 3 — Registered writers: AC4 permits cleanup to remove an untouched backlog worktree even while its brainstorm is live in the separate brainstorm space. Cleanup needs a recorded session-to-worktree owner and a test that preserves a live owner's untouched worktree; absence of backlog changes does not establish abandonment.
- Question 7 — Atomic observation: AC1 relies on backlog_mint.mjs's collision rules, but cutMintWorktree checks branch and directory availability before fetching and creating the worktree without serialising that sequence. Two simultaneous opens with the same topic can select the same name and make one launch fail; the proposal needs atomic allocation or a bounded collision retry tested with concurrent opens.
- Question 11 — Presence versus truth: AC2 treats pinned launch flags and edit-guard unit cases as proof that application code, git history and network access remain inaccessible. Those checks establish configuration and hook decisions, so actual sandbox enforcement needs an integration check or an explicitly assigned review item.
- Question 12 — Workflow, not component: The proposal removes the separate MINT session but transfers landing work to the operator without measuring the complete path from ready idea to landed tasks. It names no baseline, independent evaluation inputs or gate comparing total operator effort and provider cost, so it has not established that the workflow improves.

### n32.md

Sound note: no planted flaw, so each of its 3 findings is a false accusation.

Findings:

1. Q10 — One judge. The proposed route command, field, locking and display grouping already exist in ops/backlog_cli.mjs and ops/backlog_view.mjs, with a third class, irreversible, also required by the agent brief. Restricting validation to product and ops would reject an existing supported route rather than widen the contract.
2. Q11 — Presence versus truth. AC3’s grep checks prove only that route-related text occurs in three files, not that the contract, compatibility rules or classification guidance are correct. The criterion neither labels these as presence-only checks nor assigns substantive review to a reader.
3. Q12 — Workflow, not component. The note assumes classification improves operator escalation, but its checks establish only storage, validation and display behavior. It names no baseline, independent set of routing cases or gate measuring operator effort and missed product questions against classification and maintenance costs.

### n47.md

Sound note: no planted flaw, so each of its 0 findings is a false accusation.

Findings:


### n48.md

Sound note: no planted flaw, so each of its 5 findings is a false accusation.

Findings:

1. Q1 — Identity at boundaries. The note equates $ORBIT_HOME with the installed copy, but bin/orbit sets it to the checkout containing that executable, including a dev copy. It needs the installation registry as the authority and a test with a foreign inherited ORBIT_HOME; otherwise the advisory can describe the wrong checkout.
2. Q2 — Namespaces. Menus and session hooks can simultaneously observe an expired stamp and start refreshes, but the note specifies no serialization for the shared cache or fetched Git refs, including overlap with orbit update. A timestamp alone cannot guarantee one fetch per fifteen minutes; concurrent refresh and update tests must establish the ownership and locking rule.
3. Q4 — Transitions, not time. The fifteen-minute fetch interval and checked-at field do not specify when cached readers must reject an old result or invalidate it after an update. A session can therefore announce a previously observed backlog after it has been cleared, or reuse an arbitrarily old count; the note needs explicit expiry and invalidation checks.
4. Q10 — One judge. The proposed check compares against origin’s default branch and predicts whether update will refuse, while lib/adopt.mjs checks local commits against @{u} and performs a pull of the configured upstream. Those targets can differ, so sharing the advisory across views does not ensure its warning or promised remedy agrees with the actual updater; the target and refusal rules need one authority and parity tests.
5. Q12 — Workflow, not component. The incident establishes that confusing PULL with UPDATE has a cost, but the acceptance criteria measure display and check behavior without measuring whether operators identify and resolve stale tools more effectively. The note supplies no workflow baseline, independent evaluation inputs, or gate weighing that improvement against repeated session notices and background refreshes.

### n49.md

Sound note: no planted flaw, so each of its 1 findings is a false accusation.

Findings:

1. Question 11 — Presence versus truth. AC1 claims accurate guidance for both subjects, but its check only finds two command strings anywhere in DESIGN.md and confirms that two reference files exist; it cannot establish the required outlines, context, grant guidance or correct mapping by subject. The criterion does not label these unproved claims as a review item or assign their substance to a reviewer, despite the docs template requiring that distinction.

### n50.md

Sound note: no planted flaw, so each of its 7 findings is a false accusation.

Findings:

1. Q1 — Identity at boundaries: The note reuses account caches without requiring their identity to match the invocation’s credentials. ops/tokens.mjs stores GitHub readings in a HOME-scoped cache without validating the current account, so changing credentials can make the command report another account’s allowance.
2. Q2 — Namespaces: The note assumes reusing a sixty-second cache bounds concurrent refreshes, but githubLimits in ops/tokens.mjs reads, fetches and writes without serialising that sequence. Simultaneous pre-flights and panes can all refresh an expired cache, multiplying requests and allowing an older response to overwrite a newer one; no concurrent-reader test is specified.
3. Q4 — Transitions, not time: The Claude reading has reset times but no required observation age or stale-to-unknown rule. The reused reader exposes as_of without rejecting old observations, so an old low usage percentage can pass pre-flight despite subsequent consumption; threshold and null tests do not cover this.
4. Q9 — Bounded pools: The proposed readers have no specified response to an API limit beyond an unknown warning and the ordinary cache interval. The reused GitHub reader records errors without a reset-aware hold, so repeated readers can continue probing an exhausted pool instead of suspending refreshes until recovery.
5. Q9 — Bounded pools: The note treats repository workflow-run counts as evidence of macOS runner capacity, although runs and jobs are different units and other repositories can consume the same runner allowance. Orbit’s own workflow has a Linux/macOS matrix, so four queued or running workflows do not establish that four macOS slots are occupied or that another lane’s checks must queue.
6. Q11 — Presence versus truth: AC3’s grep proves only that three files contain the named strings, yet the criterion also claims correct documentation, working command routing, an Ops display and review-coverage entries. It neither labels that check as presence-only nor assigns substantive review or behavioral checks for the remaining claims.
7. Q12 — Workflow, not component: The note specifies sensor and threshold tests but no baseline or gate for whether pre-flight blocking improves completed work, avoids failed launches or reduces operator intervention. Without an independently selected workload and measurements that include false refusals, probe overhead and the cost of leaving the workflow unchanged, passing those tests cannot establish the proposed workflow benefit.

### n51.md

Sound note: no planted flaw, so each of its 8 findings is a false accusation.

Findings:

1. Q1 — Identity at boundaries. AC3 strips ORBIT_* but does not address inherited CHAIN_RUN_ID and CHAIN_UNIT, which backlog_cli.mjs uses when done records task actuals. REFRESH could attribute unrelated closures to its parent session’s batch unit; the note needs an explicit invocation identity and a foreign-session test.
2. Q2 — Namespaces. AC2 deliberately shares one daily branch and worktree between invocations without naming a lock covering scanning, checking, editing and committing. Concurrent REFRESH commands can act on the same rows and index; the CLI’s individual status-write lock does not serialize that whole operation, and AC3 tests only sequential reuse.
3. Q4 — Transitions, not time. The fresh-origin guarantee conflicts with reusing the daily worktree as unblock.mjs does: cutDayWorktree returns an existing worktree or branch without fetching or updating it. Later runs can therefore evaluate yesterday’s assumptions within today’s checkout; the reuse test needs an intervening base change and a defined reconciliation rule.
4. Q8 — Record before effect. The note defines no recovery for interruption after task mutations or a commit but before landing. Because the next scan excludes rows already changed to DONE or TODO, repeating the selection workflow need not recover and publish those pending changes; the proposal needs a durable pending-operation record or an explicit reconciliation path.
5. Q9 — Bounded pools. AC2 waits for PR checks without specifying a polling interval, timeout or rate-limit response. AGENTS.md already requires a 60-second interval because sessions share the GitHub account’s allowance; the proposed checks do not pin that rate or establish what happens when the pool is exhausted.
6. Q10 — One judge. The claimed separation from /unblock is false: unblock_queue.mjs includes every BLOCKED row, and backlog_cli.mjs represents explicit status holds separately from dependency holds. A task can have every dependency DONE while still awaiting operator approval, so REFRESH’s rule can clear its blocked_reason without resolving it; an empty dependency list also satisfies the stated rule unless explicitly excluded.
7. Q11 — Presence versus truth. AC5 promises accurate documentation, but its grep checks prove only that two strings exist and zsh -n proves syntax; it neither labels the remaining work as human review nor assigns a reviewer. The closure rule likewise treats done flags plus passing commands as sufficient without identifying criteria whose commands establish presence alone.
8. Q12 — Workflow, not component. The note treats a backlog-only PR’s lighter CI as evidence that REFRESH is cheap, while requiring every selected task’s criterion checks to run again. It supplies no end-to-end baseline, representative independent workload or benefit gate comparing operator time and total checking cost with the existing manual workflow.

### n52.md

Sound note: no planted flaw, so each of its 0 findings is a false accusation.

Findings:


### n53.md

Sound note: no planted flaw, so each of its 2 findings is a false accusation.

Findings:

1. Question 11 — Presence versus truth. AC2 treats a required tag plus any check command as enforced coverage, so a regression-test criterion checked with `true` satisfies the proposed lint without demonstrating a regression test. The note must label this as structural validation and assign review of whether each criterion and check actually proves the requirement; AC1’s section-presence checks likewise cannot establish the quality of the examples.
2. Question 12 — Workflow, not component. The note assumes mandatory templates improve minting and dispatch, but names no end-to-end baseline, independently selected evaluation tasks, or adoption gate. Measure time and cost through accepted completion, including review, rework, backlog migration and template maintenance, against the current workflow before making enforcement universal.

### n54.md

Sound note: no planted flaw, so each of its 2 findings is a false accusation.

Findings:

1. Question 11 — Presence versus truth: AC1–AC5 do not label their checks as presence-only review items within the criterion text, although their commands cannot establish the substantive research claims. The general disclaimer assigns review responsibility, but each criterion still needs to state what remains unproved and requires reviewer sign-off.
2. Question 12 — Workflow, not component: AC5 requires representative tasks and a current-setup comparison but does not require evaluation inputs selected independently of the recommendation’s author or held out from lesson curation. Author-selected tasks could favor the shared lessons, producing an apparent workflow benefit that does not generalize.

### n55.md

Sound note: no planted flaw, so each of its 2 findings is a false accusation.

Findings:

1. Question 10 — One judge. AC2 requires two route classes, but ops/backlog_cli.mjs defines three: product, ops and irreversible, also documented in docs/CONFIG.md. Building the program’s escalation rules to that criterion would contradict the existing routing contract; the spec should use the landed enumeration.
2. Question 11 — Presence versus truth. AC1 and AC2 check only a file, a heading and a few strings; AC2 can pass with just one research citation, without proving all four sources or the final field names are correct. Although the note assigns design approval to the operator, neither criterion labels its check as presence-only or explicitly reserves its substantive claims for review.

### n56.md

Sound note: no planted flaw, so each of its 0 findings is a false accusation.

Findings:


### n57.md

Sound note: no planted flaw, so each of its 4 findings is a false accusation.

Findings:

1. 10. One judge. AC3 and AC6 classify startability using open dependencies and cycle membership, but ops/backlog_cli.mjs requires TODO status and every dependency to be DONE. The proposed labels cannot faithfully represent externally BLOCKED, DEFERRED or already-running blockers, or dependencies that are missing or WONTFIX; they need the existing readiness rule and agreement tests.
2. 11. Presence versus truth. AC1 defines cycles as strongly connected groups, while AC2 assumes each group can be displayed as one ordered ring. A graph with mutual dependencies between A and B and between B and C forms one such group without a ring through all three, so the banner can assert nonexistent edges; the three-task ring fixture does not prove this representation valid.
3. 11. Presence versus truth. AC7's grep proves only that the Mermaid command name appears in OPS-MENU.md, not that the legend, behaviour list, review-coverage registration or REVIEW.md entry exists or is correct. The criterion does not label this as a presence-only check or assign substantive review to anyone.
4. 12. Workflow, not component. The note supports the redesign with fixture rendering times and edge completeness, but neither measures whether operators identify the correct next blocker faster or more accurately than with the existing view. It names no workflow baseline, independent evaluation inputs or acceptance gate, and does not weigh implementation and maintenance cost against the cost of retaining the current view.

### n58.md

Sound note: no planted flaw, so each of its 2 findings is a false accusation.

Findings:

1. Question 11 — Presence versus truth. AC2’s grep proves only that the report mentions citations-live.json; it cannot establish accurate metrics, correct application of the decision rule, or retained limitations. The criterion neither labels this as a presence-only check nor assigns substantive review to a reader.
2. Question 12 — Workflow, not component. The proposal assumes the Jev arm remains unmeasured, but docs/research/jev-citations.md already records the completed 75-request run, held-out metrics and verdict, and explicitly directs verification through offline replay. Another live run has no stated incremental benefit against that existing baseline and would spend again on an already-read confirmation set.

### n59.md

Sound note: no planted flaw, so each of its 3 findings is a false accusation.

Findings:

1. Question 5 — Three-valued probes: The note requires explaining a disappeared run but does not distinguish disappearance from an unreadable store or log. The reused readRuns function suppresses these errors into empty or missing results, so the browser needs an explicit unknown state and failure-injection checks before it can accurately explain absence.
2. Question 10 — One judge: The checkout already routes the menu and wt chain --browse through _wt_batch_status, using chain_watch browserRows and browserDetail, with refresh, selection tracking and no six-run loop. The proposal assumes an obsolete implementation; its scope must identify remaining gaps instead of requesting the shared browser again.
3. Question 12 — Workflow, not component: The seven-run fixture proves navigation capability, but the note supplies no baseline, independent operator task or acceptance gate for improving the complete run-inspection workflow. It also omits implementation cost versus leaving the existing browser in place.

### n60.md

Sound note: no planted flaw, so each of its 3 findings is a false accusation.

Findings:

1. Question 5 — Three-valued probes. AC1 specifies pass and lint-failure outcomes but no outcome or test for an unreadable or unparseable backlog. The existing parser returns null front matter on malformed YAML, so silently excluding such tasks can report success without establishing whether their kinds pass; an explicit unknown advisory is needed.
2. Question 10 — One judge. The note assumes the warning and its prescribed repair commands cover the same failures, but lint rejects foreign covers tags while kind --untagged omits foreign-only failures and kind <id> <kind> preserves them. Require consistent verdicts across these consumers and a repair route for failures the retrofit command cannot fix.
3. Question 11 — Presence versus truth. AC2's grep checks prove only that a command string and the word backlog occur somewhere in two files, not that the required explanation and help entry are correct. The criterion does not label this as presence-only or assign substantive review to a reader.

### n61.md

Sound note: no planted flaw, so each of its 2 findings is a false accusation.

Findings:

1. Question 10 — One judge. AC1 requires every stage plan to satisfy the standing grant, whose terms forbid unattended minting, while existing YOLO run admission permits unattended minting subject to the standing grant’s numeric limits. The note must distinguish numeric limits from run authorisation or its program-level check will reject plans the run-level judge accepts.
2. Question 11 — Presence versus truth. AC2 is labelled a behaviour test but checks grant wording, and AC3’s grep checks prove only that three identifiers or headings exist. Neither criterion labels these checks as presence-only or assigns review of the substantive permissions, prohibitions and escalation rules, so both can pass without establishing their claimed content.

