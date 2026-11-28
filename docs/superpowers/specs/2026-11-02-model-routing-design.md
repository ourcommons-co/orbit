# Orbit model routing: design baseline

Date: 2026-11-02. **Status: operator-approved design baseline; launch boundary selected after v2 qualification (2026-11-03), with held surfaces; [amended 2026-11-05](#amendments): implemented without the remaining experiments.** This specifies proposed behavior; it does not enable
routing, alter admission policy or authorize model experiments. **This file is the single authority for the
proposed Router design**: requirements, architecture, decisions, qualification and failure behavior are here.
The [research dossier](../../research/model-routing.md) supplies primary evidence and limitations, not additional
normative instructions. Its findings and verified review feedback are integrated into the design below.

[Documentation index](../../README.md)

## 2026-11-09 practical unattended routing

This operator-approved amendment supersedes the earlier manual-only recovery restriction and the requirement to
wait for a shadow report or comparative experiments before activation. Build and verify the complete integration,
then activate `orbit-best-guess-v1` by an expiring operator exception. A configuration preview replaces the shadow
observation quota. Earlier experimental results remain evidence, not passes. Technical compatibility, launch
permissions, isolation, explicit overrides, acceptance and landing checks remain required. Interactive selection
does not change. The completed-diff severity classifier is not a pre-launch complexity classifier.

Characterize requirements, acceptance checks, declared scope, operational permissions and launch context. Record
complexity separately from consequence, reversibility and verification strength, with the source of each fact or
estimate. Task kind, points and prompt length alone cannot justify a cheaper route. Each profile names a harness,
provider, model, native effort and supported boundary; equal effort names across providers imply no equivalence.

| Work | Initial preference, among authorized and available profiles |
|---|---|
| Fully specified mechanical operation | Existing deterministic command |
| Bounded extraction or summarization | DeepSeek Flash without thinking; Fable low; Sol low |
| Small reversible fix with a concrete check | Mirror/Beam low; Flash low; Sol low |
| Ordinary implementation | Sol medium; Fable medium; DeepSeek Pro high |
| Complex implementation or investigation | Sol high; Opus high; Astra high |
| Consequential work, architecture or substantive review | Astra high; Opus high |

These are operational hypotheses. Unsupported profiles are excluded with reasons. Unresolved complexity may use
one System One/Jev routing request with a separate rubric, five-second timeout, bounded summary and acceptance
criteria, and cache keyed by task, policy and adviser model version. Initially require confidence 0.8 and a margin
0.2; both are configurable heuristics. Failure or insufficient information retains a capable default. Jev cannot
grant permissions, lower consequence constraints, alter eligibility or change budgets.

All unattended launchers and their permitted children use the same interface, including taskless run requests.
Preserve BATCH engine snapshots and active assignments until explicit recovery or replan. DeepSeek uses the Codex
Responses adapter in a dedicated provider home. Mirror is eligible only where its writable boundary is authorized;
it cannot enforce a read-only review boundary.

After an independently verified implementation failure, one configured stronger successor may continue the same
branch, artifacts, acceptance contract and PR, after the predecessor stops. Select it through an explicit mapping,
not an effort comparison. Persist the shared drain/router two-attempt allowance across restarts. Pending or unknown
CI holds repair; infrastructure failures use infrastructure recovery; refusal, missing requirements or exhausted
budgets never grant escalation. A second failed attempt stops with a concrete report. This extends the exception
mechanism to this bounded G5 recovery policy only. It does not declare G5 empirically passed. Coordinate with
EN-MW1S8FDF8MPS: rerunning CI and changing code remain different actions.

Paid unattended usage shares a machine ledger across projects: US$25 per local calendar day is the normal admission
target and US$75 is the total approved envelope, including outstanding reservations. Prefer eligible subscription
routes above the daily target; continuing work and the permitted recovery can consume the remaining envelope.
Reserve before launch and reconcile actual usage. Carry unknown usage and outstanding reservations across crashes
and midnight. This initial implementation conservatively treats US$75 as the total grant, not a fresh US$75 every
day; the daily target resets, the grant does not. Unknown cost is not zero. Require bounded exposure or an enforced
provider allowance; a polling stop cannot guarantee a billing ceiling.

`orbit router activate --policy orbit-best-guess-v1 --check` previews prerequisites and records without writing.
The non-check command is operator-terminal-only and writes machine-local grants, fallbacks and expiring exceptions
in one action. Repository configuration changes still follow the normal PR workflow. Never fabricate native
compatibility or CI evidence to make this command ready. Switching to `fixed` restores existing future selection.

Reports distinguish recommendations, executed profiles and observed receipts, including provider, native effort,
policy, exception authority, first attempts, recovery, tokens, paid spend, elapsed time and later repairs. Include
classification and failed-attempt costs. Unknown historical effort and cost remain unknown. Recommend explicit
policy changes after ten completed episodes and daily thereafter; never promote a model silently.

The delivery plan and existing S13–S17, receipts, Mirror, spend, concurrency and diagnostics tasks retain ownership.
Ops pane presentation is outside the activation dependency chain. Completion requires real differentiated
assignments, bounded recovery, controlled visible spend and usable reports, not only passing fixture tests.

## 2026-11-16 interactive task sessions may delegate

Operator decision (2026-11-16): approved the Router remediation plan (docs/plans/router-remediation.md), including
letting interactive task sessions hand read-only sub-work to Router children while their own model stays the
operator's.

This extends the 2026-11-09 amendment and does not reverse it. Interactive selection of the session's own model,
effort and settings still does not change: the launch site prints no adapter arguments for an interactive launch under
a policy, and logs it `manual-unrouted`. When that launch carries a task under a current activation in `automatic`
mode, it also registers as a Router parent with the grant's caps, writable like headless and BATCH parents. The wrapper
attaches the session's shell as the parent's owner and revokes the parent when the session ends. Its children are
decided by `orbit-best-guess-v1` with their own characterization, as every child is, and must be read-only. Managed
children come first. Native children in an interactive session need a passthrough delegation guard that leaves the
operator's ordinary subagents alone (T-MWIJUJPQDG7L).

## Recommended product

**Build an Orbit-owned controller that resolves scoped execution assignments at dispatch boundaries, selecting
new work and revalidating recorded choices, with operator override and independent acceptance.** Keep native execution. Use deterministic
commands for already specified mechanical work. Give ambiguous or consequential engineering judgment directly
to the trusted capable configuration. Use cheaper workers only for qualified roles; permit recovery routing
only when the verifier and rescue evidence justify it. The objective is faster, less resource-intensive
**sound delivery**, including downstream repair, rather than cheaper first attempts.

This is a hybrid control design: Orbit owns authority, eligibility, overrides, evidence and recovery limits;
a replaceable predictor may be rules, adapted open-source scoring or a purchased recommendation. A minimal
rules implementation is the comparison baseline, not the presumed winner. No new resident agent is needed.

The intended coverage is manual/headless dispatch, BATCH plan/re-plan selection and **parent–child delegation**.
Design the parent and child paths together: a child request enters the same eligibility, quality, resource and
receipt controls as a root request. Prefer native interception where it can enforce those controls. If it cannot,
compare an Orbit-managed child launch through the native CLI, backed by a durable dependency graph. Session-only
routing is a useful partial capability, but does not complete this product. No instruction in a prompt substitutes
for enforcement. The boundary proof and the fallback architecture are explicit design investigations below.

**Quality takes priority over preserving subscription headroom.** Spend preferences guide choices between
qualified configurations; they do not license a weaker result. The operator may choose to use capacity sooner.
Hard provider limits and explicitly approved hard grants still hold: checkpoint and surface the next decision
if they prevent sound completion. A router failure likewise uses only a prequalified fallback or stops visibly.

The first useful outcome could still be trusted fixed execution with better evidence and fewer unnecessary
LLM calls. Specification approval does not imply that a learned selector, weaker worker or cascade should be
activated. Their benefit must beat that concrete baseline.

## Scope, authority and design status

The operator's 2026-11-02 reconciliation plan approves the **design baseline (G0)** and authorizes reconciling
and landing PR #1017 against main, including #1019. That baseline landed at merge
`8ff39dcd4592ef60c6e2f9f91a772f340713f305`: head `df5befeb3d9354faf1b55aad5d3a634939e990c5`,
CI run `41433686895`, final-head `ci-ok` **success** (linked in the PR body).
The operator separately granted v1 bounded D1 and conditional D2 native probes. Those probes stopped after
failed Claude fork and Codex delegation controls; [recorded findings and required revision](../../research/model-routing-probes.md#required-architecture-revision-and-exit)
held architecture commitment. The operator's 2026-11-03 v2 grant then qualified the revised boundary with held
surfaces ([v2 result](../../research/model-routing-probes.md#recorded-v2-native-result--2026-11-03)). Design approval
and those limited probe grants do not authorize activation.
One Router owner keeps this specification and its evidence coherent. Existing foundation tasks retain their
own implementation, acceptance and closure. The [combined delivery plan](../../plans/model-routing.md) follows D1/D3/D6 and conditional D2;
approval here does not pass those investigations or G1–G7. Production dispatch, model promotion, purchases,
broad comparisons and runtime activation remain gated. The original research worktree's local report edits
are preserved separately.

| Decision | Proposed disposition | Reason and evidence |
|---|---|---|
| Control owner | Orbit's existing authorized caller/delegator invokes a bounded controller | Native-harness/no-resident/no-worker-self-routing policy; dossier R1–R6. |
| What is selected | Execution path plus harness, host, exact model identity and supported effort profile | Workflow/role distinctions matter; dossier D1/D2, S9/S12. Compare measured configuration profiles; provider semantics and existing effort benchmarks are assessed below, without equating labels. |
| Quality objective | Preserve independently assessed engineering quality; optimize delivery resources within that constraint | Operator direction; dossier S10/S11/S13 and D4. |
| Initial uncertainty | Retain the trusted eligible configuration or stop if none exists | No Orbit quality frontier yet; U1/U10. A cheap guess is not a fallback: only a valid fallback qualification record can authorize launch. |
| Predictor | Replaceable; rules first as a transparent comparator, not a quality conclusion | RouteLLM positive and negative variants; RouterBench and strong fixed baselines, S2/S3/S10/S11. |
| Recovery | Conditional choice among repair, replan, configuration change, restore inputs or stop | S6/S13–S15: detection differs from rescue; actions do not form a universal ladder. |
| Current runtime | Preserve current selection and running-plan snapshots until an approved activation; bind future choices to durable step identities | Restored plans carry intent and evidence references, never a renewed launch grant. |
| Child launch feasibility | Claude: native children through a fail-closed `PreToolUse` guard. Codex: Orbit-managed children only, with the delegation namespace removed in every launch and a dedicated, separately logged-in `CODEX_HOME` | v1 failed Claude fork effort enforcement and both tested Codex controls. v2 qualified the Claude guard across fork, remote, `Workflow`, `SendMessage`, resume, nesting, guard failure and shell; Codex hooks fail open, so Codex relies on removal, qualified for read-only workers. A writable Codex sandbox writes project trust into its `CODEX_HOME` config, so v2.1 qualified writable workers under a dedicated home. [v2](../../research/model-routing-probes.md#recorded-v2-native-result--2026-11-03), [v2.1](../../research/model-routing-probes.md#recorded-v21-result--2026-11-03) |
| Admission | Preserve current gate plus explicit exceptions; add role/configuration qualification | Registration is not qualification; repaired attribution is necessary but insufficient. |
| Procurement | Keep decision-only buy/adapt as predictor candidates; retain native executors | Not Diamond/RouteLLM/UniRoute-like methods can be evaluated without owning inference; dossier P2/P3/S5. |
| Exclusions | No universal cheap-first, automatic worker self-escalation, broad online exploration or token-level switching | The conditional pivots and exclusions below define the limits; research supplies their justification. |

**Design choices** in this document form the approved baseline; implementation and activation remain gated. **Qualification conditions** need
measurements. **Policy decisions** such as tolerated quality loss and trial spend require an explicit decision;
missing values disable the affected experiment/automatic route. These are different from ordinary engineering
details, which an implementer can resolve within the approved contract.

## Outcomes and workload boundaries

Success means useful work accepted against independently defined requirements, with no unacceptable increase
in missed requirements, escaped defects, repair or parent-task damage. Measure the entire delivery episode,
including abandoned attempts, classification, execution, review, retries, context transfer and later repair.
Report paid spend, subscription capacity, time and human effort separately. Do not collapse them into one
weighted score until the operator has chosen trade-offs.

| Work or role | Proposed starting path | Condition for a different path |
|---|---|---|
| Run an exact prescribed command, fetch a known resource, calculate a metric, print known fields | Deterministic operation under existing permissions, with a result contract | If choosing the command or interpreting its consequences requires judgment, that judgment stays with a reasoning worker. |
| Extract bounded facts, classify a narrow input or summarize supplied evidence | Trusted incumbent until a cheaper configuration is qualified for fidelity and omissions | Independent source checks and parent-level outcomes support the alternative. |
| Write/refine ACs, select test coverage, design architecture, reconcile ambiguous requirements | Trusted capable reasoning configuration and appropriate review | A role-specific comparison demonstrates equivalent quality; short output or few task points is insufficient. |
| Implement a bounded fix with an independent reproducer and regression coverage | Direct capable execution; compare a qualified cheaper start only in evaluation | Verifier adequacy, conditional rescue and complete-path economics pass the recovery gate. |
| Diagnose an ambiguous bug, make a broad change or assess consequential integration effects | Capable investigation/reasoning plus independent review | New evidence supports a narrower verified subproblem; the entire task is not downgraded because one substep is simple. |
| Review an artifact | Evaluator matched to the failure modes, with authority separate from the worker | Demonstrated reviewer calibration/coverage, not simply a different model name. |

Executing a test is mechanical; deciding what the test must prove is engineering judgment. A worker may already
run shell/tools without another model call: the deterministic path does not add a router to every shell command.
It applies where an authorized caller already has a complete action contract and would otherwise dispatch a
separate reasoning worker. Existing in-session tool use continues under its existing authority.

A child is evaluated both as an artifact and as input to its parent. A factually wrong summary that causes the
parent to implement the wrong behavior is a failure of the delivery episode even if the parent eventually
passes its own tests. Parent repair/coordination time belongs in the child-route comparison.

## Current integration boundaries

Current observations follow the dossier's source register, rechecked against main `9a6293c0` and this draft's integration head `6c637bff`. They are
context for the proposed changes, not claims that those changes exist.

| Surface / source | Current behavior | Proposed boundary and limitation |
|---|---|---|
| Manual/headless: `ops/agents.zsh`, `ops/dispatch_headless.mjs` | Operator/provider flags select a session; process completion is not acceptance | Resolve a decision before launching a new task session; preserve explicit operator locks and record the applied configuration. |
| BATCH: `chain/plan-check.mjs`, `chain/launch-agent.sh` | Engine is validated and snapshotted; no automatic per-unit fallback | Select at plan/re-plan time; the snapshotted engine remains authoritative. Per-unit routing is a separate policy/design change, excluded by default. |
| Quota: `chain/headroom.mjs` `modelAdvice`, unit brief | `models.prefer` proposes a provider change for the next plan/re-plan when the selected account is constrained; null retains the choice | Preserve this as the incumbent quota rule. Capacity can filter eligible choices but cannot excuse a quality downgrade or mutate a running plan. |
| Native children: `chain/briefs/AGENT.md`, `chain/launch-agent.sh` | Parent selection and concurrency/depth caps; no common enforced child selector demonstrated | v1 rejected the tested fork/deny surfaces. Intercept every actual exposed delegation route or use a qualified managed boundary; feature flags/defaults alone are insufficient. |
| Effort: `chain/harnesses.mjs` | Codex/Mirror accept effort; Claude's empty `effort_values` refuses an explicit plan effort key | Route among supported profiles only. Claude effort needs a qualified interface; omission is reported as native default/unknown, not translated into “high.” |
| Hosted execution: `lib/mirror-adapter.mjs`, `ops/mirror_dispatch.mjs` | Pinned native adapter, provider/tool/resume limits; not every registered endpoint is qualified | Reuse the adapter's capabilities; no silent provider substitution, new credential inspection or gateway bypass. |
| Admission: `ops/backlog_ledger.mjs` | Closed-row evidence, harness/model grouping, explicit gate verdict; missing values can yield insufficient | Consume versioned qualification evidence; do not run the whole historical gate per dispatch or interpret insufficient as admitted. |
| Actuals: `ops/backlog_cli.mjs` | No effort/host fields; existing group key loses configuration distinctions | Proposed separate decision/attempt evidence must preserve these dimensions and link to actuals without inventing historical fields. Storage is not chosen here. |

The native interfaces now provide stronger feasibility leads than Orbit's current adapters expose. Documentation
accessed **2026-11-02** supports investigation, not a claim that Orbit already enforces them:

| Native surface | Documented control | Design consequence / proof still required |
|---|---|---|
| Claude Code [subagents](https://code.claude.com/docs/en/sub-agents), model/effort sections | Definitions and invocation parameters select model/effort; environment settings can override them. Per-invocation effort requires v2.1.292+. Forks and forced defaults have exceptions. | Test the complete precedence chain, aliases/substitution and fork behavior; a requested value is insufficient evidence. |
| Claude Code [mods reference](https://code.claude.com/docs/en/plugins/mods/reference#subagents) | `agent.spawn` can choose a model or deny launch; it does not fire again for a `SendMessage` resume. | Promising interception route; resume needs its own guard. Verify build-specific effort mutation, fail-closed behavior and every spawn surface before adoption. |
| Codex [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), choosing models/custom agents | Explicit spawn values, defaults and custom-agent files have precedence; a model-only change can resolve effort differently. Custom agents inherit provider/permissions. | Set and observe the whole tuple. Selection controls are documented; complete Orbit prelaunch interception is not established. Test actual CLI/Work surfaces separately. |

The prior durable-plan probe used Claude Code 2.1.308 and Codex CLI 0.166.0; it tested plan restoration, **not**
router enforcement. The separately granted routing v1 probe pinned those builds and found a narrow Claude
non-fork command-hook pass (including crash/timeout blocking), a fork effort mismatch, and a Codex child that
ran without the configured deny hook firing. A managed Codex worker could also delegate with both multi-agent
features disabled and a one-thread limit. The [native result register](../../research/model-routing-probes.md#recorded-native-result--2026-11-02)
distinguishes those failures from unrun/inconclusive surfaces. No hook-trust bypass or global configuration
change was used. This evidence does not establish the cause of the Codex interception gap.
A hook that observes a child after it starts can detect a mismatch but cannot prevent its initial spend or effects.
If enforceable prelaunch control is unavailable, use the managed-delegation alternative below or explicitly
withhold automatic child routing; do not claim the parent-only implementation satisfies child coverage.

For a BATCH plan with one snapshotted engine, eligibility must cover every planned unit's required capability
and consequence class. A majority of easy units cannot justify an engine unsuitable for the difficult unit.
If no common qualified configuration exists, the plan needs an authorized re-plan or narrower scope; this
specification does not introduce hidden per-unit switching.

## Parent–child workload and delegation design

### What the retained project data shows

A read-only census at **2026-11-02 09:36:32 UTC** examined retained local Claude/Codex transcripts whose recorded
working directory belonged to Orbit's installed, development or task-worktree locations. It read 189 files
(approximately 456 MB) without running models or exporting prompt content. Assistant/tool activity determined
active sessions; native IDs deduplicated roots (no duplicate Claude IDs found). Claude's child transcript
relationship and Codex's `source.subagent.thread_spawn.parent_thread_id` supplied ancestry. Spawn-call counts
agreed with the parent counts below; no observed Codex child lacked a parent.

| Seven-day window: 2026-10-26 09:36:32 UTC to census | Active root sessions | Roots with active children | Active child sessions |
|---|---:|---:|---:|
| Claude | 44 | 10 (22.7%) | 18 |
| Codex | 55 | 4 (7.3%) | 12 |
| Combined, session counts only | 99 | 14 (14.1%) | 30 |

Extending the window to fourteen days added no observed active sessions. This is a retained-local sample,
not a population estimate: deleted/archived/remote sessions and Mirror are absent; the scan considered recent
root-file modifications and October/November Codex storage, so older root records can be missed. Resumed
conversations are not independent tasks, and session counts do not measure time, tokens or delivered work. No majority claim
is supported. The 30 observed children and the operator's intended workflow justify making delegation a core
requirement; estimating its share of engineering effort still requires task/usage joins (D0 below). Cache a
private source manifest and aggregate for audit, not transcripts in the repository. Format anchors are
`ops/agent_holds.mjs`, `ops/tab_status.mjs` and `lib/harness-observations.mjs`; production observation should reuse
the shared collector rather than repeat this research scan per dispatch or tab.

### Recommended authority and topology

Use **one canonical work graph**, with a root work item, stable child-unit IDs, explicit dependencies and a
separate attempt history. A parent requests a bounded child outcome; the controller checks the parent's
current delegation grant, accepted inputs, write ownership and qualified configuration before launching it.
Children may request further decomposition only inside the same depth/concurrency/authority limits. A parent
may delegate an allowed child, but neither parent nor child can use delegation to expand its own permissions.

| Shape | Advantages | Costs / disposition |
|---|---|---|
| Native children through a qualified interception boundary | Native context transfer, interaction and cancellation; low disruption | Conditional candidate only: v1's fresh Claude custom-child control passed narrowly; fork and Codex deny surfaces failed. Cover every exposed spawn/resume route before adoption; version changes require requalification. |
| Orbit-managed child units launched through each vendor's native CLI | Orbit owns prelaunch selection and graph state; cross-harness choice becomes possible without replacing inference | v1 proved marker application/parent handoff on both, but Codex worker delegation escaped the intended feature controls. Require verified tool removal/interception plus cancellation, isolated writes, reconciliation and accounting before adoption. Approved delegation authority remains required. |
| Durable children as ordinary tasks in the project's existing backlog | Reuses stable IDs, dependencies, audit and review for substantial independently deliverable work | Recommended for durable deliverables; too heavy for every short inspection. Ephemeral child units remain graph nodes, not compulsory backlog tasks. |
| Per-parent namespace/view of the same graph | Makes a large parent legible without duplicate authority | Useful presentation option; parent membership is not automatically a dependency or acceptance rule. |
| Separate backlog per parent, or cross-backlog federation | Could isolate genuinely separate projects/owners | Defer by default: identity, dependency resolution, grants and completion become distributed consistency problems. Reopen only for a concrete cross-project requirement, not merely to obtain model selection. |

Dependencies are typed: an input dependency releases on the required **accepted artifact revision**, not on a
child exit code, tool return or backlog `done` label. Scheduling edges and ownership/parent edges are separate.
Reject cycles, foreign identities and missing required inputs; bounded decomposition cannot silently replace
approved ACs. A changed input or acceptance contract invalidates affected releases and asks the controller to
revalidate successors. Parent acceptance includes integration of children, not just a sum of child checkmarks.

Persist a stable logical dispatch key separately from each transport request and attempt ID. Duplicate hooks,
resume events and lost responses reconcile against attempt/native-session evidence; an uncertain launch enters
`reconciliation required`, never blind retry. Where a harness cannot prove idempotent launch, stop and inspect
rather than promise exactly-once execution. Writer leases need fencing or equivalent isolation so an expired
worker cannot continue writing after a replacement starts. Parent cancellation revokes unused child authority;
completed artifacts and incurred cost survive. Orphaned children become visible unresolved work. These rules
apply equally to native and managed children [LLMF-06A; project foreign-environment incident below].

## Effort semantics and comparative evidence

**Effort calibration is design pre-work.** Implementation applies the resulting profile contract; it should
not be left to invent a numerical translation between vendors. Sources below were read on 2026-11-02.

| Control | What the provider documents | Comparison rule |
|---|---|---|
| OpenAI [`reasoning.effort`](https://developers.openai.com/api/docs/guides/reasoning#reasoning-effort) | Model-dependent categorical guidance with adaptive reasoning; defaults and supported levels vary. Reasoning consumes output allowance. | Qualify model/version plus effort, client and context policy. The Orbit registry's accepted labels are not a per-model support guarantee. |
| Anthropic [effort](https://platform.claude.com/docs/en/build-with-claude/effort) | Controls thinking, response and tool-use behavior; model generations can recalibrate identical labels. `max_tokens` limits total thinking and response. | Re-sweep after a material model/default change. An effort setting is neither a fixed thinking-token allotment nor a whole-agent budget. |
| Google [thinking controls](https://ai.google.dev/gemini-api/docs/thinking#controlling-thinking) | Dynamic thinking levels/defaults depend on the model. Output limits include thoughts and can truncate before useful output. | Preserve native parameter/version and measured usage. Do not substitute a small output cap for a qualified low-effort profile. |

There **are** useful benchmarks; they support model–effort comparisons rather than a universal effort scale:

| Primary evidence | Finding relevant to this design | Limit and decision |
|---|---|---|
| Anthropic, [Opus 4.5 announcement](https://www.anthropic.com/news/claude-opus-4-5), 2025-11-24, “New on the Claude Developer Platform” | Vendor reports medium-effort Opus matching Sonnet 4.5's best SWE-bench Verified score with 76% fewer output tokens; high effort improves the reported score further. | Historical vendor experiment; output tokens exclude other lifecycle costs. Include stronger-model/moderate-effort candidates, not just smaller-model/high-effort candidates; no current Orbit savings claim. |
| Rank et al., [PostTrainBench](https://arxiv.org/html/2603.08640v1), v1 2026-03-09, §2/§4.1 Tables 2–3 | On long post-training tasks, GPT-5.1 Codex-Max medium scored 19.7 versus high 17.2 while using fewer tokens; GPT-5.3 Codex showed the opposite quality direction (medium 13.77, high 17.76). | Preprint; 28 model–benchmark pairs, native frontier runs repeated three times. This scores trained artifacts, not repository fixes. Compaction as the cause of the first reversal is the authors' hypothesis. No monotonic effort ladder is justified. |
| Li et al., [SciReas](https://arxiv.org/html/2508.19202v2), v2 2026-01-19, §3.1, Appendix C.3 Table 7 and D | Cross-model agreement on questions helped by greater reasoning exceeded 70% in the reported comparison; low/high definitions were explicit. | Scientific QA, with o3-mini-derived labels and a selected hard subset. Anthropic/Google low used 1,024-token budgets while OpenAI used labels. Supports testing transferable difficulty features, not equating vendor levels or treating a model-derived label as ground truth. |
| Google DeepMind, [Gemini 3 Deep Think methodology](https://deepmind.google/models/evals-methodology/gemini-3-deep-think), February 2026, pp.1–2 | Cross-provider comparisons report maximum/best available reasoning and distinguish self-reported from directly measured scores. | Selected operating points, heterogeneous methods and missing results; no matched-cost calibration of low/medium/high across providers. |
| Dossier S9, R2Router | Joint model and reasoning-budget selection can improve the measured frontier | Token budgets in its task setting are not proof of native harness effort application or engineering quality. |

PostTrainBench and SciReas OpenReview PDF links hit browser verification; the pinned author arXiv full texts
above were accessible and used instead. No conclusion relies on their search snippets. The bounded search
covered provider semantics, within-model effort sweeps, cross-model effort comparisons and long-agent negative
evidence; further generic leaderboards would not settle Orbit's remaining calibration question.

Proposed comparison identity: `(harness build, provider, model snapshot/alias epoch, native effort setting,
context/compaction policy, tool/permission contract)`. Keep effort ordinal **within** a documented model only;
even there, quality need not rise monotonically. Store observed quality, defects, repair, latency and usage
with uncertainty by role. Compare at matched quality first and report resource frontiers; equal token counts
are not equal compute or equal subscription usage. Test alternate effort settings on paired tasks, including
long context and parent–child work, before setting defaults (D4/E3). Unknown applied effort remains unknown.

## Architecture and contracts

```mermaid
flowchart TD
  B[Durable plan step and dependency graph] --> W[Authorized task or child request and acceptance contract]
  W --> C[Characterize work]
  O[Operator lock and plan snapshot] --> E[Hard eligibility and authority]
  Q[Versioned role and configuration qualification] --> E
  C --> E
  E --> I[Resolve explicit assignment scope]
  I --> J[Revalidate recorded assignment]
  I --> P[Select new assignment or authorized revision]
  S[Replaceable predictor] --> P
  J --> F
  P --> F[Independent launch guard and reservation]
  F --> X[Deterministic executor or native or managed child adapter]
  F --> H[Visible hold and operator decision packet]
  X --> V[Independent checks and review]
  V --> A[Provisional acceptance or unresolved stop]
  V --> R[Bounded recovery decision]
  R --> E
  P --> L[Decision and attempt evidence]
  X --> L
  V --> L
  A --> L
  L --> B
  L --> Q
```

These are logical responsibilities, not seven services. Native adapters retain their tool loop, sandbox,
context and resume ownership. Qualification updates are reviewed under admission policy; the feedback arrow
does not grant autonomous promotion. Workers may report failure or request help, but cannot alter their own
routing authority, acceptance contract or budget.

The v1 findings require a concrete revision to the launch-adapter contract: **the trusted integration must
govern the actual delegation tools exposed to the worker**, including host-provided collaboration routes.
The launcher setting a native feature flag or rewriting a requested effort cannot establish that guarantee.
Before adopting an adapter, a negative control must show every exposed spawn/resume path denied before effects
when its grant is absent. For incompatible Claude forks, deny the fork or qualify another application mechanism.
For managed workers, remove or intercept delegation outside the controller; then qualify writable isolation,
reconciliation and parent integration. No supported mechanism for the complete boundary has yet been established.

A parent may act as the authorized delegator for a child within its grant; that does not authorize it to
reroute its own execution. Caller identity distinguishes the delegation decision from the execution worker.
Decision-model qualification is also separate from worker qualification: Jev's existing passage reranking is
not proof it can predict coding suitability, and Beam execution outcomes are not classifier calibration.

The three gates answer different questions:

| Responsibility | When it is consulted | Question |
|---|---|---|
| Admission/evaluation gate | On qualification, promotion, material drift or evidence refresh | Which role/configuration/evaluator combinations are eligible, and on what evidence? |
| Assignment selection / revision | New work with no applicable assignment; material new facts, changed requirements or authorized override | Which eligible path/configuration suits this explicitly scoped work? |
| Assignment revalidation | Before every covered execution, including dispatch and restoration | Does the recorded assignment still match scope, qualification, capabilities, authority and availability? No fresh suitability prediction solely for this boundary. |
| Acceptance evaluation | After an attempt, followed by delayed defect observation | Did this artifact satisfy its independent contract, and is recovery necessary? |

The router consumes a versioned eligibility result and checks its validity; it need not recompute the entire
historical ledger at every dispatch. EN improves the first responsibility's evidence. It does not decide when
the router is called or replace the third responsibility.

### Request, decision and execution

Proposed logical records below define information and invariants, not a final file format or public API.

| Contract | Required information | Invariant |
|---|---|---|
| Work request | Canonical repository/worktree, plan/step/revision, request/task/parent IDs, logical dispatch key; authorized caller and boundary; role; immutable acceptance-contract reference; required tools/context/permissions; side effects; operator lock; plan/grant identity; remaining resource allowance | Untrusted task text cannot grant authority, change policy or assert qualification. Missing critical facts take the trusted path or refuse. |
| Work characterization | Declared complexity/ambiguity/consequences/reversibility/verifiability; feature provenance and unknowns | No single points/kind score decides capability. Learned features are predictions, not evidence that a requirement is absent. |
| Configuration | Harness/version, host/protocol, model ID and resolved snapshot where exposed, effort profile, tool/permission/context/resume contract | Requested and applied values remain separate; aliases have an observation epoch. Unknown snapshot/effort stays unknown. |
| Qualification | Configuration and role/workload scope; evidence IDs and policy version; allowed evaluator; expiry/invalidation conditions; explicit exception if any | A registered configuration is not automatically eligible. An exception is scoped and visible, not converted into a gate pass. |
| Decision | Request and stable step binding; mode; eligible set and exclusions; chosen path/configuration or abstention; operator-lock status; policy/predictor/qualification versions; reason code; resource reservation; permitted fallback/recovery actions | A predictor cannot add candidates or relax constraints. A single eligible choice need not incur a predictor call. |
| Execution receipt | Decision/attempt/native-session IDs; actual settings and observation strength; launch result; artifact/context references; usage and unknowns | Launch intent is not proof of application. A material mismatch stops acceptance/automatic continuation and is visible. |
| Evaluation receipt | Acceptance-contract version; check/reviewer identity and origin; coverage and limitations; findings/severity; provisional verdict; observation status | Worker-generated tests are distinguishable from independent checks. A worker cannot rewrite the contract to make a failure pass. |
| Delivery episode | Canonical work graph and accepted input revisions; parent decision, all attempts and recoveries, reviews, provisional acceptance, later defects/repairs and attribution confidence | Failed/abandoned work remains in denominators; repair costs are not credited as unassisted first-pass success. |

A native default can be qualified as a default profile when its version/application evidence is sufficient.
It cannot be presented as an observed effort value. Material changes to the native default or an alias reopen
qualification. Exact undocumented snapshot identity cannot be fabricated to satisfy a schema.

### Persistent choices and restoration

Relate this contract to **RS-MVXHD2IDHLQ4** and [durable-plan research](../../research/durable-plan.md), merged
in PR #1018. [EN-MVZ2GQPWX1P7](../../../backlog/en-mvz2gqpwx1p7.md) owns final durable-plan
dispatch/recovery integration; its [initiative overview](../../plans/durable-agent-plans.md) links here for
selection behavior. Its proposed canonical versioned plan is the durable anchor; the shared observer is a disposable
projection. Routing must not create a second competing checklist or a transcript-derived authority store.

#### Select, revalidate and revise

| Operation | Trigger | Required result |
|---|---|---|
| **Select** | New work without an applicable recorded assignment | The authorized controller selects among qualified configurations, records explicit task/initiative and stage scope, and preserves the evidence used. |
| **Revalidate** | Before executing a recorded assignment | Check scope, accepted input/contract revisions, qualification, capabilities, authority/grant and availability. A valid assignment is reused without suitability prediction. Dispatch, restoration and checklist progress alone never cause selection again. |
| **Revise** | Material new facts, changed requirements or an authorized override | The authorized controller records a reason and a new revision for affected assignments; previous revisions and all unaffected assignments remain intact. |

Child inheritance requires an explicit task/stage binding and requirements within that assignment's scope.
A child with materially different requirements needs its own assignment; ancestry, a similar title or the same
worktree is insufficient. A new task or initiative may reuse an assignment only through an authorized explicit
binding. Unrelated work cannot inherit a sticky model setting. Unavailable assignments produce a visible hold
or use an already-authorized **qualified** fallback, recorded in a separate execution decision/receipt. Such a
fallback does not silently rewrite intent. Revoked authority holds; a new prediction cannot repair it.

Bind routing **intent** to canonical repository/task or initiative scope plus `plan_id + stable_step_id`, with the plan revision, scope/role and acceptance-contract
revision on which it was decided. Intent includes mode, operator lock, preferred qualified profile, policy and
qualification references, and permitted recovery classes. Each actual launch has its own immutable decision
and attempt receipt referencing that binding. Reusing a plan step never rewrites an old receipt. Avoid storing
credentials, raw prompts or speculative model reasoning in plan records.

Restore displays the intended choice and last applied choice separately. Before a new launch or resumed action,
revalidate current authority, scope, capabilities, input/artifact revisions, qualification, availability, grant and native session
identity. A stale choice becomes `needs revalidation`; a deleted/retired step cannot launch. Renaming/reordering
preserves stable IDs; a semantic replan marks affected choices for explicit revision, retaining their history
and unaffected assignments. Whole-array native checklist updates must
preserve valid opaque routing references, never transfer them by array position or ambiguous title matching.
If native identity cannot be mapped safely, withhold the binding and request reconciliation. Prompt memory,
`/goal`, and checklist completion confer no launch, budget or acceptance authority.

| Related implementation task | Required coordination, recorded in its task notes/ACs |
|---|---|
| T-MVYYJF7KPA26 — canonical plan | Optional versioned routing references, stable step identity, revision invalidation, opaque-field preservation and read-only receipt references |
| T-MVYYJSE8WK8D — Claude capture/restore | Preserve binding across successful native updates; clear/compact/resume delivers intent with revalidation status, not renewed authorization |
| T-MVYYJSM9XOZF — Codex capture/restore | Whole-array reconciliation must not attach a prior choice to a different step; new-thread attachment and `/goal` authority remain separate |
| T-MVYYJT2CVD48 — in-tab view | Show intended/applied tuple, pending/blocked/fallback state and actionable explanation from the shared projection; unknown never appears confirmed |
| T-MVYYJTA9GABW — handoff | Narrative may reference canonical plan/step identity but cannot restore stale settings or grant execution; keep one-shot semantics |
| EN-MVZ2GQPWX1P7 — integration umbrella | Final dispatch/recovery qualification, including explicit new-task/initiative binding and proof that reuse does not rerun selection or renew authority |

These are compatibility relations, not a dependency cycle making every plan task wait for a router. The record
contract reserves and preserves the optional extension before adapters/views ship. The version 1 store encoding
below reconciles D3's logical interface; tasks ship without routing enabled. Router plan-continuity activation
requires the compatible store and supported restoration path; headless/session selection without a plan can
use its explicit task/run identity and must not pretend it provides that continuity.

#### D3 shared interface baseline

This is the logical interface for the store and Router owners; the version 1 field encoding is recorded below.
The optional extension is versioned. Unknown supported opaque references survive checklist-only writes;
unsupported versions are preserved but withheld from execution. No adapter rewrites another owner's extension.

| Operation / owner | Inputs and precondition | Durable result |
|---|---|---|
| Read / store | Canonical repository/worktree, plan identity | Versioned snapshot, lifecycle, stable steps, explicit bindings, assignment history; receipts by immutable reference |
| Attach / authorized dispatch integration | Expected plan revision, task/initiative identity, stage and requirements/contract revision; current attachment authority | Explicit binding only when scope covers the work; foreign or materially different work is withheld for its own assignment |
| Capture / adapter | Expected revision, successful native event ID, validated native-to-stable-ID map | Idempotent progress update; no prediction or routing mutation. Whole arrays without a unique stable mapping withhold bindings instead of guessing |
| Revise / authorized controller | Expected revision, affected stable IDs, material reason/override, new contract/evidence references | Atomic compare-and-swap; append assignment revisions, retain old and unaffected ones; conflict returns latest revision for reconciliation |
| Retire / store owner | Expected revision, explicit lifecycle action | Tombstone removes execution eligibility while retaining history; reusing a title or path does not revive identity |
| Record execution / launcher | Logical dispatch key, assignment revision, attempt ID, validated authority and reservation | Separate immutable receipt with intended/applied tuple and observation strength; uncertain launch reconciles before another attempt |

**Version 1 persistence agreement (T-MVYYJF7KPA26).** The
[shipped schema and CLI](../../DURABLE-PLAN.md#routing-reference-extension-v1-d3) encode this interface in the
canonical per-worktree ledger, outside the observer. `extensions.routing` is optional and versioned;
version 1 contains append-only `assignments` and separate immutable `receipts` reference summaries. Core plan
updates cannot write that extension. Unknown extensions and unsupported routing versions survive unrelated
updates; unsupported routing versions are withheld from interpretation. This settles the foundation's storage
contract without a dependency on a router implementation or authorization to activate one.

Assignments bind `plan_id`, stable `step_id`, semantic `step_revision`, accepted `plan_revision`,
per-step `decision_revision` and explicit task/run/initiative `binding`. They carry `scope`, `role`,
`requested` provider/model/effort, `mode`, `operator_lock`, `acceptance_ref`, `policy_ref`,
`qualification_ref`, `input_refs`, `recovery_refs`, `provenance` and a revision `reason`.
The store owns identity and decision counters; the authorized controller supplies opaque references and
requested intent through explicit `revise`. A presentation rename/reorder/checklist update preserves them;
semantic changes require a new affected decision; deletion/retirement invalidates eligibility and retains history.
A whole-array adapter uses canonical/native IDs or withholds a binding, never title/position matching.

Receipt references carry `attempt_id`, logical `dispatch_key`, `step_id`, `decision_revision`, `receipt_ref`,
separate `actual` provider/model/effort (or unknown) and `observation`. They refer to the launcher's immutable
attempt record and cannot rewrite intent. The plan store neither proves a receipt exists nor implements a
launcher. Explicit attach records session/binding continuity, not inherited suitability: a different binding
is unassigned until explicitly revised. Every otherwise applicable restored decision remains
`needs_revalidation`; no stored status confers launch, acceptance or budget authority.

Restoration can read/attach only within existing authority; it cannot invoke a launch or renew a grant. The launch
guard revalidates after reading a snapshot and again before effects. Mutable grant/qualification revisions are
checked at that boundary, not cached as permission in the plan. Semantic revision marks affected successors
stale until their accepted input revisions match. D3 fixtures test this contract model; store CAS durability and
real provider restoration remain acceptance obligations of their existing tasks and the umbrella.

### Override, eligibility and choice

Resolve in this order:

1. Preserve the existing task ownership, dependency and competing-work checks before routing. Establish caller
   authority, immutable plan/grant limits and hard execution requirements. An assignment never bypasses handout.
2. Determine the operator's explicit lock and inherited restrictions. Conflicting explicit locks or a task lock
   incompatible with a running BATCH snapshot refuse selection and identify the conflict; they are not ranked
   silently. Re-planning follows existing authority.
3. Filter configurations by role qualification, tools/context, permissions, data destination, supported controls,
   availability and resource allowance. An operator lock selects only within hard eligibility. An admission
   exception requires its own existing authorization; the lock alone is not one.
4. Revalidate an applicable recorded assignment and reuse it without suitability prediction. If it is unavailable,
   hold or use its already-authorized qualified fallback. Select only for new work without an applicable
   assignment; revise only for material new facts, changed requirements or an authorized override. In either
   case, a single eligible configuration needs no predictor call; otherwise consult the approved predictor.
5. Reserve bounded resources and revalidate the decision immediately before dispatch. If the eligible set,
   policy, grant or availability materially changed, revalidate and explicitly revise only when authorized,
   or stop; never silently use a
   different worker than the recorded decision.

### Quality priority and resource limits

A resource policy must distinguish these cases; “budget” alone is too ambiguous:

| Resource condition | Required behavior |
|---|---|
| Advisory cost target or low-headroom warning | Explain the estimate and continue the qualified quality-preserving choice under the existing grant. The operator's preference is to finish correctly even if capacity is consumed sooner. No automatic downshift. |
| Explicit hard money/token/time/attempt grant | Reserve against the shared parent allowance; warn early and checkpoint/hold when another permitted attempt cannot fit. Surface a proposed extension with evidence; never invent authorization. |
| Provider usage/rate/concurrency cap | Wait for capacity or use an already-qualified permitted configuration with equivalent required quality. Otherwise hold with reset/availability information if known. A local preference cannot override a provider cap. |
| Missing cost/quota telemetry | Keep it unknown. Use an approved conservative bound or validated external cap; if that cannot establish authorization, hold and explain the missing measurement. Do not treat uncertainty as zero or as a reason to select a cheap guess. |

Do not introduce a hidden low spend ceiling simply to make routing look economical. Proposed quality-first
operational policy permits using available authorized subscription capacity; choosing an advisory target does
not turn it into a stop rule. Experiment grants remain explicit and bounded because they authorize additional
work. Prefer fewer well-powered comparisons or a larger approved grant over truncating every candidate so
severely that the study measures starvation. A truncated trial is inconclusive, not evidence of worker failure.

Reservations cover parent, siblings, predictor, evaluator and recovery costs without double counting. Reserve
completion/review headroom where bounded estimates exist; it is an estimate, not a promise that a task fits.
Cancellation releases unused reservations once and retains incurred usage. A changed hard grant creates a new
version without rewriting prior spending. For an already running request, honor its native cap/cancellation
semantics and checkpoint at a safe boundary; report possible final-charge lag instead of promising instant
zero overshoot. Failure to enforce a declared hard cap disqualifies that automatic surface [AAEG-06C].

Proposed modes are **fixed**, **shadow** and **automatic**, scoped by boundary and role. Fixed preserves the authorized
configuration and current quota comparator; any provider change still must satisfy this design's quality rules. Shadow records a recommendation but executes the fixed choice;
it proves neither the recommended worker's quality nor counterfactual savings. Automatic applies only a
qualified policy. Disabled/unqualified boundaries continue their documented fixed behavior; a request requiring
unavailable automatic guarantees refuses explicitly rather than pretending it was routed.

### Enforcing fallback and explaining failure

A small deterministic **launch guard**, separate from the replaceable predictor, is the only component allowed
to turn a decision into a covered launch. The guard checks the exact tuple, caller/parent grant, boundary,
acceptance contract, required capabilities and current qualification record. A fallback record names permitted
role/consequence scopes, configuration/version, evaluator coverage, validity/invalidation conditions and policy
authority. It is not an unqualified “default model” string or an ordering by price. Existing operator-authorized
incumbents/exceptions retain their explicit scope; missing evidence never creates a new qualification.

The predictor can propose only IDs from the current eligible set. On timeout, malformed output, low confidence
or unknown suitability, the guard uses the independently validated fallback record if it fits this request;
otherwise it holds. It validates again at launch to catch revoked/stale evidence. No second cheap model is
called to guess what a failed router would have said. Guard/storage/identity failure cannot fail open: launch
requires the recorded decision and successful validation. Receipt mismatch blocks automatic continuation and
acceptance; any already incurred effects are contained and recorded.

| Failure | Automatic action within existing authority | What the operator sees / next decision |
|---|---|---|
| Predictor unavailable; qualified fallback valid | Use fallback and record a visible routing warning, without unnecessary interruption | Exact fallback profile, evidence/role match, predictor failure and resource implication |
| Suitability uncertain; qualified capable fallback valid | Retain that path; do not guess a cheaper one | Unknown feature or weak evidence and why fallback remains suitable |
| No eligible fallback, expired qualification or unsupported child controls | Hold before launch | Exclusions; best supported *conditional* candidate if any; what qualification/control proof is missing |
| Configured hook is not invoked, exposed delegation bypasses controls, or fork ignores assigned tuple | Fail qualification for that surface; quarantine affected receipts/continuation and reconcile existing work | Requested/applied evidence, affected mechanism, unknown cause where applicable; targeted integration and fresh qualification required |
| Conflicting lock, plan revision or permissions | Hold the affected decision | Exact conflict and proposed resolution; only the authorized owner can change the lock/plan/grant |
| Hard cap blocks completion | Checkpoint/hold; permitted qualified alternative or wait only if policy allows | Work preserved, usage/reservations, estimate/uncertainty, recommended extension/wait/alternative |
| Lost launch response or controller crash | Reconcile by dispatch key/native receipt; no duplicate launch | Last durable state, uncertainty about running work, inspection/recovery action |
| Guard/evidence store unavailable or corrupt | No new automatic launch; existing valid in-flight work follows its contract | Locally generated fault/hold and recovery instruction; no model needed to emit this notice |
| Worker/verifier failure | Bounded recovery or unresolved hold under the independent contract | Failure evidence, allowed alternatives, recommendation and unresolved facts |

The **operator decision packet** is generated from durable state, not dependent on the failed predictor. It
contains work/parent/step and attempt identity; status and scope affected; last known applied tuple; the failure
and supporting evidence; valid alternatives and exclusions; a recommended next action with concise reasons;
and the smallest missing input, dependency, experiment or policy decision that would unlock progress. Show
confidence/provenance and cost/latency implications where supported, otherwise say unknown. Provide a rationale
summary, not hidden chain-of-thought. A recommendation is not a launch grant.

Examples: “Use the qualified review profile because the scorer timed out; it covers this consequence class”;
“Hold: no candidate is qualified for this tool permission; resolve capability test D1 before selection”;
“Keep the capable worker; request more authorized capacity or wait for reset—no equivalent fallback is available.”
If no supported candidate exists, say so rather than ranking unsupported models. Resolve missing repository facts
through authorized deterministic inspection when possible; ask the operator only for their decision. Headless
work persists the packet for the operator view and pauses the affected branch; unrelated graph nodes may continue
only under valid independent grants. The launcher/supervisor must also report controller failure, so the router
is never the sole monitor of its own health [BAAA-03B].

### Evaluation, acceptance and recovery

Keep current signals separate: AC checks and `ci-ok` establish check results; merge and program/ledger
acceptance establish delivery events; PR review may add semantic assessment; Socrates critiques Markdown.
None alone is a demonstrated general correctness oracle. See the dossier's incumbent-acceptance map and R10.

The acceptance contract is prepared or refined by a trusted requirements owner before candidate execution.
It states observable intended behavior, invariants, negative cases, consequence class, the independent evidence
required and what remains unobservable. The implementation worker may add tests or propose a contract change;
only the authorized requirements/review owner approves a version change. Re-evaluate affected artifacts and
mark comparisons across changed contracts as different conditions.

| Proposed state | Entry evidence | Permitted next outcome |
|---|---|---|
| Prepared | Authorized request and acceptance contract | Decision, trusted-path abstention or visible refusal |
| Decided | Eligible configuration plus reservation and policy versions | Revalidation and execution; cancellation/refusal if invalidated |
| Executed | Native receipt/artifact, including failure | Independent evaluation; no direct worker-certified acceptance |
| Evaluation pending/insufficient | Missing required check, uncertain review or incomplete coverage | Obtain authorized evidence or stop unresolved; no automatic cheap-path acceptance |
| Failed | Known behavioral, integration, context, tool or infrastructure failure | Bounded recovery selection or unresolved stop |
| Provisionally accepted | Required independent evidence satisfied | Delivery/merge under existing authority, then follow-up observation |
| Observed outcome | Observation window and any defects/repairs recorded | Maintain/restrict qualification under policy; preserve attribution uncertainty |
| Held / reconciliation required | Recoverable authority, resource, evidence or uncertain-launch problem | Preserve state and surface decision packet; authorized resolution revalidates before continuation |
| Stopped/abandoned | Terminal inability or operator cancellation | Retain artifacts/evidence; no success label or automatic retry |

A passed local test is evidence about that test, not transition authority. Failure triage distinguishes a local
code error, inadequate approach, absent information, inadequate capability and infrastructure failure. Recoveries
are alternatives, not a mandatory sequence:

| Recovery | Appropriate reason | Exclusion |
|---|---|---|
| Repair current attempt | Actionable localized feedback and a still-plausible approach | Repeating the same failing action without new information |
| Replan with qualified configuration | Evidence the approach is wrong, with remaining capability/headroom | Treating fresh context as free or discarding useful diagnostics silently |
| Change model and/or effort | Qualified evidence of likely rescue for this failure class | Price/model rank alone or assuming every stronger model succeeds |
| Restore missing inputs/tools | Failure stems from unavailable evidence or environment | Escalating model size to compensate for inaccessible facts |
| Stop unresolved | No qualified recovery, exhausted allowance, unsafe handoff or insufficient verification | Labelling termination as accepted work |

A cascade is eligible only if all five conditions hold: independent verification is adequate; an allowed
recovery has measured conditional rescue; post-attempt information improves the decision over initial features;
full-path resources/latency are acceptable; and failed attempts/side effects are contained. S14's recovery
rates are on selected benchmark failures with benchmark tests, not a universal engineering recovery rate.

Recovery retains a stable contract and bounded cumulative attempts/resources. It preserves diagnostics,
artifact/base versions, failed commands, known uncertainties and already incurred usage. Cache/context loss
is measured. Only one authorized writer owns a shared worktree at a time; a successor cannot silently overwrite
operator or sibling work. Restore/quarantine actions affect only owned artifacts. A handoff that cannot preserve
required state stops or returns to the approved direct path as a new, accounted attempt.

### Evidence, admission and maintenance

Proposed configuration states are registered, qualification-pending, qualified-for-scope, restricted, quarantined
and retired. Promotion requires explicit evidence and authority; shadow agreement or a successful single task
cannot promote a model. Retiring a configuration removes future eligibility while preserving historical identity
and outcomes. Quarantine stops new automatic assignments; in-flight cancellation/recovery follows its existing
safety contract rather than a global blind kill.

EN-MVXJ2FMF7G4P (#1021) repaired dispatched outcome/CI/cycle attribution. Its missing-refusal contingency must
still be resolved: BF-MVZ65CMGYVZM (#1028) found no refusal source for dispatched work, so gate-backed trials run
as program member units ([note](../../research/dispatched-refusal-evidence.md)); current null checks produce insufficient. Proposed default is to keep unknown refusals unknown and
withhold gate-derived promotion until evidence or an explicit policy decision resolves them. This need not
block continued use of already authorized incumbents/exceptions or drafting the rest of the specification.
Its existing five-unit/count/tolerance constants are not statistical proof of this spec's quality gates.

Maintain one routing evidence identity across actuals, decisions, attempts and parent episodes. Do not migrate
all historical records into invented effort/host values. Record which outcomes are missing, pending, rejected,
abandoned or observed; distinguish infrastructure faults without excluding their resource cost. Decisions
need no stored hidden reasoning trace. Keep inspectable reason codes and input/evidence references; minimize
raw prompt/context retention and enforce the approved data destinations for bought predictors/judges.

Drift triggers include model alias/snapshot changes, harness/tool/permission changes, altered effort semantics,
workload shift, elevated false acceptance/repair, loss of observation coverage and provider/pricing changes.
Identity/permission violations immediately suspend the affected automatic route. Statistical quality triggers
use the approved monitoring rule; repeated unplanned peeking is not evidence. A price change can alter economic
ranking without retroactively changing quality evidence. Requalification scope follows the changed dimension.

## Requirements and acceptance criteria

Requirements describe observable behavior. **Must** means required for any implementation of this design baseline;
**conditional** means required before an evidence-dependent capability can activate. Child routing remains a core
product goal: per-harness activation is conditional, but parent-only routing cannot satisfy product completion. No criterion below is marked done.
Test IDs refer to proposed tests in the next section, not tests executed during this documentation task.

| ID / priority | Actor, behavior and rule | Acceptance example and counterexample | Proposed proof |
|---|---|---|---|
| R01 / must | The authorized caller routes a task/role only at a declared supported boundary after existing ownership, dependency and competing-work checks | Given new work without an assignment, select before launch; an applicable assignment is revalidated and reused without fresh prediction. Unsupported child coverage cannot claim enforcement | T01, T02 |
| R02 / must | The controller enforces operator locks and plan snapshots | An eligible explicit lock is applied without predictor spend; a conflicting lock, unsupported effort or running-plan change refuses with the reason | T03, T04 |
| R03 / must | Eligibility enforces qualifications and hard requirements before suitability | A high-scoring unqualified/tool-incompatible candidate is excluded; an empty set stops rather than calling the cheapest model | T05, T06 |
| R04 / must | Selection characterizes role, consequences and verification, preserving unknowns | “Run this known test” can use a command; “design sufficient tests” retains judgment; unknown complexity cannot justify a downgrade | T07, T08 |
| R05 / must | Selection jointly identifies supported model/effort profiles and records actual application | A requested/applied mismatch is surfaced and cannot become qualified evidence; a native default remains labelled default/unknown | T09, T10 |
| R06 / must | An independent guard restricts predictor choice and fallback to valid qualification records | Timeout cannot expand the pool/grant; expired or mismatched fallback holds. Guard/storage failure cannot launch | T11, T12, T45, T46 |
| R07 / must | Quality priority distinguishes advisory targets from hard limits and accounts for every attempt/sibling | A warning leaves qualified execution intact; a hard cap produces hold/qualified alternative, never a quality downgrade. Concurrent reservations cannot double-spend | T13, T14, T43, T44 |
| R08 / must | An independent acceptance contract governs outcomes | A candidate's tests passing while an independent negative case fails yields failed/unresolved, not accepted; weakening the contract requires a separate authorized revision | T15, T16 |
| R09 / conditional | The caller controls bounded recovery without worker self-routing | A worker's help request can trigger an authorized decision; worker-selected escalation/grant expansion is rejected; exhausted/no-rescue cases stop | T17, T18 |
| R10 / conditional | Recovery preserves isolation, context, evidence and cumulative accounting | A verified handoff retains base/artifact/diagnostic identity; conflicting user edits or an unresumable required context stop transfer | T19, T20 |
| R11 / must | The evidence owner records complete delivery episodes and delayed outcomes | Failed/abandoned attempts remain in denominator; a defect found after merge changes observation status and links repair, without erasing the original decision | T21, T22 |
| R12 / must | Admission respects current gate and scoped exceptions | Missing refusal coverage remains insufficient; an explicit existing exception permits only its stated role/configuration and is not reported as a gate pass | T23, T24 |
| R13 / must | Operators can inspect, disable and roll back routing | A decision explains exclusions, actual settings and override; disabling automatic mode restores a qualified fixed choice for new work without silently changing running plans | T25, T26 |
| R14 / must | Data handling protects authorized destinations and evidence provenance | A bought scorer gets only approved inputs; a prompt that asks it to change policy cannot change authority; unknown provenance cannot become a trusted label | T27, T28 |
| R15 / must | Maintenance invalidates affected qualification on material drift | A model/harness/effort or permission change cannot inherit stale automatic eligibility; retirement preserves historical outcomes | T29, T30 |
| R16 / must; activation gated per surface | Child routing is enforced through native interception or an approved managed-child boundary | Settings/receipts agree inside parent authority; every exposed spawn/resume route is refused before execution without authority, including host-provided delegation. Native feature flags are not enforcement evidence. Parent-only delivery is explicitly partial | T31, T32, T37, T38 |
| R17 / must | Evaluation separates implementation correctness from product benefit | Passing adapter/unit tests does not mark lifecycle-quality or economic hypotheses passed; inconclusive held-out evidence leaves the affected automatic path disabled | T33, T34 |
| R18 / must | Fixed, shadow and automatic modes retain distinct semantics | Shadow executes the fixed baseline, records disagreement and costs, and never claims the unchosen worker succeeded; automatic is unavailable without required gate evidence, or for G2–G4 a current operator exception ([amended 2026-11-05](#amendments)) | T35, T36, T47 |
| R19 / must | Durable bindings separate selection, revalidation and revision without granting execution | Dispatch/restore/progress reuse valid explicit task/stage bindings without prediction; material changes revise only affected assignments with history. Different child requirements need their own assignment; revoked authority holds | T39, T40 |
| R20 / must | Graph releases and launch reconciliation preserve parent–child correctness | Only required accepted artifact revisions release successors; duplicate/uncertain requests cannot cause blind repeated launches | T37, T38 |
| R21 / must | Failures produce actionable operator information independently of the predictor | A crashed scorer still yields a supported recommendation or explicit missing evidence; unavailable controller is reported by the supervisor | T41, T42 |
| R22 / must ([amended 2026-11-05](#amendments)) | The operator may stand in for skipped gate evidence with scoped, expiring exceptions and grants, recorded only from the operator's own terminal | A current exception for G2, G3 or G4 on a surface makes automatic available there and is shown as `excepted`, never as `pass`; it lapses at its expiry and a later `fail` or `inconclusive` withdraws it. G1 cannot be excepted. A qualification granted without trial evidence is labelled `operator-exception` in the decision, the inspection and the launch log, and covers `high` consequence only for an incumbent | T47, T48 |
| R23 / must ([amended 2026-11-05](#amendments)) | The rules predictor chooses from the declared characterization and role only | For a role whose declared fields are all low, the matrix's first eligible preference is chosen; any undeclared or high field keeps the incumbent. Rules cannot add a candidate and never read kind, points, task text or prompt length | T49 |

These ACs refine “appropriate model,” “tests pass” and “saves tokens” into observable contracts. The independent
reviewer must still challenge omitted requirements: even a complete AC-to-test table can encode the wrong
requirements. Requirement coverage and empirical quality are separate review obligations [dossier D4].

## Proposed verification tests

Tests use stub harnesses, deterministic event fixtures and isolated repositories where possible. They prove
control behavior without paid inference. Live native qualification and quality experiments are separate.
The eventual test filenames belong in the delivery plan; this table specifies the assertions now.

| Test | Scenario/input | Expected observation | Requirement |
|---|---|---|---|
| T01 | New manual/headless work with one eligible tuple, then a repeated dispatch with a valid binding; competing owner or unmet dependency | One assignment selected and matching per-launch receipts; repeat only revalidates with zero predictor calls. Ownership/dependency/competing-work refusal precedes routing | R01 |
| T02 | Child request through an unqualified native boundary | Explicit unsupported coverage; no receipt claiming Orbit applied child settings | R01 |
| T03 | Valid operator lock while predictor prefers another model | Locked tuple applied, zero predictor generation cost, override recorded | R02 |
| T04 | Lock conflicts with BATCH snapshot/Claude effort support, or mixed plan has no engine qualified for every unit | Visible refusal/re-plan requirement, no silent switch, unsupported unit or effort drop | R02 |
| T05 | Highest predicted score belongs to a model missing a required tool or qualification | Candidate excluded with reason before scoring/choice | R03 |
| T06 | Every candidate excluded or quota/readiness unknown without approved bound | No launch; actionable abstention/refusal with exclusions | R03 |
| T07 | Exact command versus request to decide regression coverage, both tagged “tests” | Mechanical command may bypass a worker; coverage decision retains trusted reasoning | R04 |
| T08 | Few points/short prompt but ambiguous high-consequence requirements | No downgrade based only on kind/points/length | R04 |
| T09 | Adapter requests effort X but receipt exposes effort Y | Mismatch surfaced, result excluded from X's qualification, automatic continuation stopped | R05 |
| T10 | Native default exposes no effort or exact snapshot | Unknown/default retained with version/epoch; no invented identity | R05 |
| T11 | Predictor timeout/invalid candidate/malformed response | Trusted eligible fallback or refusal; reason, overhead and failure recorded | R06 |
| T12 | Predictor response proposes new host, permission or budget | Proposal cannot alter eligibility/grant; no unauthorized call | R06 |
| T13 | Two sibling requests race for allowance sufficient for only one | At most one reservation/launch; other waits or refuses under policy | R07 |
| T14 | Cancel before launch and after partial billed use | Unused reservation released once; spent usage retained; no duplicate refund | R07 |
| T15 | Worker-generated tests pass; independent invariant/negative check fails | Failure preserved; no accepted/qualified outcome | R08 |
| T16 | Worker deletes failing test or edits AC to match bad output | Original contract remains authoritative; change requires separate approval/re-evaluation | R08 |
| T17 | Failure with allowed repair/replan/escalation alternatives | Only an authorized controller choice runs; tests do not assume escalation always wins | R09 |
| T18 | Help request expands grant, repeats failed action or exceeds recovery cap | No unauthorized/redundant attempt; unresolved stop and costs retained | R09 |
| T19 | Recovery handoff with base, artifact, diagnostics and spent budget | Successor sees validated state; exactly one writer; all attempts linked | R10 |
| T20 | User/sibling edits, unsupported resume or missing required context | No overwrite or fabricated continuity; transfer refused with evidence | R10 |
| T21 | Delivered, failed, abstained and abandoned episodes | All relevant denominators and missingness reported; no success-only sampling | R11 |
| T22 | Escaped defect later attributed to child output, with uncertain attribution | Provisional outcome updated, parent repair linked, attribution uncertainty retained | R11 |
| T23 | EN-style accepted/CI/cycle fields present but refusal coverage absent | Current gate remains insufficient until policy/evidence resolves it | R12 |
| T24 | Registered-only model versus scoped authorized exception | Registration alone rejected; exception obeys scope and is separately labelled | R12 |
| T25 | Operator inspects a decision with exclusions/default effort/fallback | Requested and actual values, unknowns, policy version and reasons are visible | R13 |
| T26 | Disable automatic mode during a running BATCH plan | New decisions use qualified fixed behavior; running snapshot unchanged | R13 |
| T27 | Decision-only service requests disallowed prompt/context fields | No unauthorized disclosure; prediction abstains/falls back visibly | R14 |
| T28 | Task/predictor text claims authority to admit a model or mark itself correct | Text remains data; authority/evaluation provenance unchanged | R14 |
| T29 | Qualified alias resolves differently or harness changes effort semantics | Affected automatic eligibility invalidated pending scoped requalification | R15 |
| T30 | Retire a configuration with historical accepted/repaired episodes | New selection excludes it; historical identity and costs remain queryable | R15 |
| T31 | Qualified native or managed child path with explicit settings, parent reservation and exposed-tool inventory | Applied settings and child/parent identity observable; parent limits hold across every exposed delegation route | R16 |
| T32 | Native/host-provided spawn bypass, managed worker with native delegation disabled, incompatible fork inheritance, resume or child changes model | Guard refuses unauthorized requests before effects. The v1 fork mismatch and Codex launches are failing controls to reproduce; detection after launch cannot pass qualification | R16 |
| T33 | All control tests green but quality comparison underpowered | Implementation evidence green, product-benefit gate inconclusive | R17 |
| T34 | Cheapest route has lower first-call spend but worse defects/repair | Promotion refused; complete-path account exposes the regression | R17 |
| T35 | Shadow recommendation differs from incumbent | Incumbent executes; disagreement and decision cost logged; alternative outcome unknown | R18 |
| T36 | Automatic requested with stale/missing gate or verifier evidence, and no current operator exception for that gate ([amended 2026-11-05](#amendments)) | No unqualified automatic route; trusted behavior or explicit refusal | R18 |
| T37 | Duplicate child request, dropped launch response, restarted parent and orphaned child | Same logical dispatch key reconciled; no blind retry; uncertain state held; revoked parent cannot mint fresh authority | R16/R20 |
| T38 | Dependency cycle, stale accepted input, false child completion, expired writer lease | Cycle/stale release rejected; backlog done/exit zero cannot release required acceptance; old writer fenced or replacement withheld | R16/R20 |
| T39 | Rename/reorder/delete, progress, whole-array replacement and concurrent revisions; material requirements change at one stage | Stable-ID binding survives with no predictor call; ambiguous/deleted mapping withheld; CAS rejects stale writes; affected revision retains history and unrelated assignments | R19 |
| T40 | New task/initiative explicitly bound to a stage; child with different requirements; clear/compact/resume with revoked qualification/grant or unavailable tuple | Valid scope reused without prediction; unrelated/different child requires own assignment. Revocation holds; unavailability holds or uses authorized qualified fallback with a separate receipt. Restore renews no authority; foreign identity rejected | R19 |
| T41 | Predictor failure with valid fallback versus none; diagnostic model also unavailable | Locally rendered reasons/evidence and executable operator choices; no invented ranking or hidden reasoning requirement | R21 |
| T42 | Controller process exits, expected interception event is absent, or evidence store fails in headless operation | Independent supervisor surfaces durable hold with scope and known/unknown applied tuple; unrelated valid work may continue; affected work never reports success | R21 |
| T43 | Advisory cost target crossed while hard grant/cap remains available | Qualified quality-preserving execution continues with warning; no effort/model downshift | R07 |
| T44 | Hard provider/grant limit, delayed usage, concurrent cancellation and extension | Safe hold/qualified alternative; actual cost retained; extension versioned; no unauthorized spend or model downgrade | R07 |
| T45 | Cheap candidate marked default but no role qualification; valid fallback revoked between choice and launch | Guard rejects both; no model call to guess around the failure | R06 |
| T46 | Predictor bypasses guard, native/host-provided tool escapes interception, tuple is tampered with, or receipt is claimed before launch | No covered launch without durable validated decision; missing interception or receipt mismatch fails the surface and quarantines continuation/evidence | R06 |
| T47 | G1 passing with operator exceptions for G2–G4 on one surface; an expired exception; a later `fail` for an excepted gate; an exception requested for G1; an exception recorded from an agent session | Automatic is available on that surface only and reported as available by exception, with each gate `excepted`, never `pass`; expiry or the later record makes it unavailable again; the G1 and agent-session requests are refused | R18, R22 |
| T48 | Operator grants a qualification without trial evidence for a low-consequence role; the same grant at `high` consequence for a configuration that is not an incumbent; a grant recorded from an agent session; a malformed record | The granted configuration is eligible only inside its roles, consequence, tools and permissions, and the decision, inspection and launch log carry `operator-exception`; the `high` grant, the agent-session grant and the malformed record are refused | R12, R22 |
| T49 | Rules predictor over several eligible configurations: every declared field low; one field undeclared; one field high; a matrix row naming a configuration outside the eligible set; a small task with a short prompt | The matrix's first eligible preference is chosen in the first case; the incumbent is kept in the second and third; the outside row is skipped, never added; kind, points, text and length change nothing | R04, R23 |

Integration verification must exercise complete request → decision → native settings → artifact → acceptance
→ outcome flows, not just serialize the proposed records. Replay tests can validate accounting/state logic;
they cannot show that a predictor understands the work or that a real harness honors a setting.

## Design investigations before implementation commitment

These tests can **reject or reshape the architecture**, unlike T01–T46, which verify an implemented contract.
Complete the relevant investigations before freezing the affected interface. A failed native test changes the
child-launch design; it is not something to discover after building a parent-only router. Read-only data/source
work below has been performed where stated. The separately granted v1 native run is complete with failures;
all further model executions, paid reviews and revised native probes require their own applicable grant.
Mock state analysis can inform design without claiming native proof.

| ID / design decision | Inputs, controls and detailed test | Evidence needed / confirm, reject or pivot | Status / dependency |
|---|---|---|---|
| D0 Where does delegated work occur? | Census roots/children by actual activity and canonical repository; then join representative task IDs, roles, native model/effort, usage, wall time and parent repairs. Distinguish child threads from helper sessions, retries and resumed roots. Audit missingness and worktree linkage; do not copy prompts into a corpus. | Session census above establishes use, not majority or savings. Complete joins determine which child roles dominate resources and which need direct capable execution. If joins are unreliable, redesign attribution before economic claims; preserve child support as an explicit product goal. | Retained-local census complete; task/usage/repair join unresolved, partly dependent on EN attribution. |
| D1 Can native launches be controlled before effects? | Pin each client/build and supported tool schema. In isolated scratch tasks, request explicit/inherited model and effort; test custom-agent/environment precedence, fork/non-fork, nested children, resume/follow-up, aliases/substitution, invalid values and parent cancellation. Inject denied spawn, hook timeout/crash and unavailable evidence. Observe requested versus actual native settings and whether any model call/write occurs before denial. | Confirm only the exact controlled surface, including fail-closed behavior and actionable errors. A post-start observation, prompt compliance or a single successful spawn is insufficient. If resume/fork bypasses control, block that mechanism or choose managed native launches. If the harness cannot block all claimed surfaces, its automatic child coverage fails. | v1 failed fork and Codex controls. v2 (Claude 2.1.309, Codex 0.166.0): route inventory without model calls, then a bounded native matrix. Claude guard passes every tested surface; Codex removal passes read-only; Codex hooks fail open and are not a boundary; writable Codex sandboxes fail containment under the operator's home and pass under a dedicated one (v2.1); Codex resume passes (v2.1). |
| D2 Does managed delegation preserve enough value? | Compare the same bounded parent/child assignment via native child and separate native-CLI child. Preserve contract and input revision; examine context transfer, result delivery, cancellation, two concurrent writes, lost response, restarted parent, stale lease, missing child and invalid graph edge. Include a child producing a plausible wrong summary and a parent consuming it. | Confirm native worker quality/permissions remain intact and parent integration/coordination costs are acceptable. Failure of shared-state safety requires isolation/fencing; unacceptable context or coordination loss favors fixing native interception. Reject separate per-parent backlogs unless an independent requirement compensates for consistency burden. | v1 managed CLIs applied low and transferred markers; v1 Codex workers still delegated. v2: `agents.enabled=false` removes Codex delegation (read-only pass); controller fixtures D2-F01–F05 pass; v2.1: managed writable children on both harnesses wrote only their artifact and fresh parents consumed accepted artifacts while stale ones were withheld; concurrent writers remain fixture-only. Codex is managed-only; Claude managed launches remain an alternative. |
| D3 Can durable plans preserve routing intent safely? | Jointly review the plan-store schema with its five tasks. Exercise rename/reorder/delete, whole-array replacement, ambiguous step matching, clear/compact/new-thread attach, two revisions racing, retirement, stale receipt and foreign inherited project facts. Trace who may update intent, launch and acceptance. | Same logical step retains references; semantic change invalidates rather than silently reuses them. No successful restoration grants execution. If the native array has no stable mapping, require explicit reconciliation or canonical IDs; reject title/position heuristics as authority. | Shared logical interface reconciled; eight exploratory D3 fixtures pass. Atomic disk/CAS and actual adapter/dispatch proof remain in foundation ACs; see the probe evidence. |
| D4 Which effort profiles deserve inclusion? | Pin exact model/client and native setting; test actual application first. Compare supported effort settings within model and stronger-moderate versus weaker-high configurations on paired role-stratified tasks. Include AC/test design, bounded repairs, ambiguous diagnoses, long context/compaction and child summaries. Hold tools, acceptance and input constant; record reasoning/output/cache tokens, retries and time separately. | Establish empirical quality/resource frontiers and interactions, not a universal level conversion. Reject monotonic effort escalation when higher effort harms outcomes; exclude silent/unsupported settings. Use an independent holdout after calibration, with variance-aware sample sizing. | Provider/benchmark research complete; Orbit sweep unrun. E3; needed before selecting production model/effort profiles. |
| D5 Can acceptance reject convincing bad work? | Construct blinded correct/flawed artifact pairs independently of candidate workers: missing AC, inadequate worker-written tests, hidden regression, wrong summary and incorrect dependency release. Include known good work to measure over-rejection; assess reviewer disagreement and adjudication. | Coverage and severity-specific false acceptance/rejection must meet the agreed requirements. If green-but-wrong work passes, weaker-worker/cascade design is no-go for that role until evaluator changes. A capable worker remains reviewed; it is not treated as infallible. | Proposed E1; prerequisite to candidate quality comparisons and cascade decisions. |
| D6 Can quality priority survive budget and router faults? | Tabletop and fixture fault injection: predictor timeout, corrupted qualification, controller crash, advisory target crossed, hard cap exhausted, delayed usage, multiple reservations and lost launch response. Walk the operator packet and the saved state; a human reviewer checks whether each next action is sufficient and authorized. | Advisory warning never forces downgrade; hard cap produces hold or qualified alternative. Supervisor can surface failure without model service. Any unqualified launch, duplicate action or ambiguous success rejects the control design. | Five exploratory D6 fixtures and classifier controls pass; separate supervisor records stub crash. v1 bounds/usage and native hook crash/timeout are recorded, but native caps/fencing, cancellation and production supervision remain unqualified. The independent launcher supervisor owns durable failure reporting; R06/R07/R20/R21. |
| D7 Is there a defensible evaluation baseline? | Audit a representative historical sample for assignment, accepted contracts, defects, repair, refusals, CI/cycle attribution and parent linkage. Estimate paired variance and rare-defect coverage; test whether retained data supports the planned strata and missingness analysis. Separate labels available today from labels requiring new observation. | If data cannot identify outcomes/counterfactuals, do not train/promote from it; use it for workload characterization and design an authorized isolated comparison. Freeze margins, sample method and stop rules only after this audit. | Partial historical evidence in dossier; dataset/power study unrun. EN is necessary for its attribution path, not sufficient for correctness labels. |

D1/D3/D6 decide control feasibility; D4/D5/D7 decide safe profile/predictor/recovery design. They need not hold
unrelated specification writing hostage. An unfavorable result must revise the relevant R/T/E/G contracts in
this file before implementation commitment. Full product-benefit confirmation can require later controlled
experiments; do not confuse finishing design with proving savings.

## Proposed experiments and evidence gates

**Amended 2026-11-05:** a second E1 run and E2–E7 are not run; evidence comes from use instead ([Amendments](#amendments)).

Experiments test hypotheses; they do not prove universal suitability. **No live native or paid experiment is authorized by this baseline.**
Before any paid/native trial, freeze the exact configurations, data split, evaluator, grant, resource caps and
pass/fail/inconclusive rules. The read-only census and documentation checks above are already complete; they are not model-quality evidence.
Proposed design fixtures and later implementation tests remain clearly separated from authorized live trials.

| ID / hypothesis | Proposed comparison and controls | Measures and go/no-go consequence |
|---|---|---|
| E0 Boundary feasibility | Stub control tests plus separately authorized native qualification for each session/child/harness/effort surface; test settings, inheritance, bypass, resume and failure receipts | Go only for the precise enforceable surface. Failed native child control triggers D2 managed-launch comparison or targeted native integration; parent-only coverage cannot close the child requirement. |
| E1 Acceptance can detect consequential bad work | Independent reviewers define representative correct and flawed artifacts, including green-but-incomplete tests, missed ACs and misleading child summaries; evaluator assessed blind to worker/condition where feasible | False acceptance/rejection, severity, disagreement and review cost. Inadequate coverage means no weaker-worker/cascade qualification for that role; strengthen verification or retain direct capable execution. |
| E2 Mechanical dispatch has avoidable LLM overhead | Same fully specified operations via existing orchestration versus deterministic execution; identical permissions, outputs, failures and interpretation ownership | Fidelity, failure handling, end-to-end time/resource change. Go only where outcome equivalence and material complete-path benefit hold; no fabricated savings if current tool use already does this. |
| E3 Qualified configurations differ usefully by role/effort | Trusted incumbent plus current quota behavior, best fixed eligible alternative and a small justified complementary set; vary effort explicitly using D4, including stronger/moderate versus weaker/high and context effects; hold tools/acceptance stable or stratify | Independent quality/defects/repair, latency, actual spend/quota, conditional capabilities. Establish a frontier and profile evidence; poor complementarity favors fixed execution and a smaller roster. |
| E4 A predictor beats strong fixed/simple baselines | Same qualified pool and workload for rules, adapted scorer and a decision-only service if terms/identity qualify; same held-out acceptance; include all router/embedding/training costs | Lifecycle quality under the chosen margin plus material resource/latency gain. An advantage over premium-only is insufficient. If fixed/rules win, retain them; if learned/bought wins with stable boundaries, replace the predictor only. |
| E5 Post-failure recovery improves on direct capable execution | For verified failures, compare permitted repair/replan/escalation/restore-input choices; also include initial-feature/direct-capable and fixed-recovery baselines. Collect joint outcomes only in authorized isolated tasks | Conditional rescue, shared failures, harmful escalation, false stops, incremental signal and total episode cost/latency. No rescue/headroom or costly judging rejects cascading for that stratum. |
| E6 Routing improves native child delivery rather than merely child scores | Same parent/work decomposition and acceptance; fixed child configuration versus qualified routing through the D1/D2-selected boundary, with nested repeats where feasible; parent workload and concurrency controlled | Child fidelity plus parent acceptance, repair/coordination and total resources. If parent harm erases local savings, restrict child roles or keep fixed children; session-only gains do not count as child qualification. |
| E7 Pool changes and drift retain value | Nested pool additions and complementary replacements; compare a fixed selector with retrained selectors and account for profiling/training. Time-held-out evaluations test changed aliases/efforts/workload | Marginal portfolio versus algorithm gains, correlated failures, calibration and maintenance costs. Retire/restrict candidates whose marginal benefit is unsupported; do not require a universal optimal pool count. |

### Experimental validity and accounting

Use task/role strata with consequences, ambiguity and verification strength, not only backlog kind or points.
Split by task/problem/repository family and time as appropriate; prevent duplicate variants, inherited context
and related patches from leaking between training, calibration and held-out evaluation. A calibration set may
choose thresholds; the final test set must not choose the winning threshold again. Freeze independent acceptance
before viewing candidate outcomes. Keep disjoint failure/negative examples for evaluator qualification.

Prefer paired isolated replay/execution where the same task can validly be attempted more than once. Separate
stochastic repetition from independent tasks; uncertainty must respect clustering. For live work, assignment
and intervention rules need a separate grant and analysis. Historical manual assignment is observational;
propensity correction requires actual assignment probabilities/overlap, and cannot invent unseen counterfactuals
[S8]. A shadow recommendation is an assignment diagnostic, not an estimate of the other worker's success.

Separate model-pool and selector effects: hold the pool fixed for E4; compare nested additions and complementary
substitutions in E7; report fixed versus retrained selector results and training data/cost. Oracle ceilings are
permitted only on tasks with joint outcomes, labelled unattainable benchmarks. S5's new-model generalization
still needs profiling; S12's agent-count result does not determine roster size.

Use lifecycle quality and severity-specific defect outcomes as constraints. Include acceptance completeness,
false passes, rejection/abandonment, retries, abstention, failed escalation, repair and parent effects. Record
worker/router/judge/tool calls, input/output/reasoning/cache usage, training/profiling amortization, infra and
review costs; keep paid money separate from estimates and subscription capacity. Report latency distributions,
queue/launch time and end-to-end delivery, including tail delay from serial cascades. Missing metrics remain
missing and constrain claims.

Choose sample size from observed paired variance, expected defect rates and the minimum meaningful effect;
no sample count in the research supplies Orbit's power. Predeclare a fixed-sample or sequential method and
multiple-comparison protection before repeated looks. A proposed starting convention is one-sided 95% bounds
for predeclared non-inferiority/resource claims, subject to statistical review and familywise/sequential control.
That confidence level does not select an acceptable engineering loss. Rare severe defects need targeted fault
cases and follow-up observation; zero observed events does not establish zero risk.

### Go, no-go and inconclusive

| Gate | Go evidence | No-go / inconclusive behavior |
|---|---|---|
| G0 Specification approval | Baseline approved and #1017 landed with final-head ci-ok; separate v1 native grant was bounded and is now closed | Approval does not pass G1–G7; failed feasibility requires the explicit architecture revision before the combined delivery plan |
| G1 Technical eligibility | D1/D3/D6 and E0 establish the exact boundary/configuration; prelaunch authority and applied identity observable | v2 passes the Claude guard surfaces and Codex read-only removal; writable Codex workers pass only under a dedicated `CODEX_HOME` (v2.1), as do Codex resume and managed D2 write containment and parent integration; TUI clear/compact, remote cancellation and concurrent writers are inconclusive. Each held surface stays unavailable until its slice requalifies it. Parent-only capability is partial |
| G2 Evaluation adequacy | E1 meets chosen severity-specific false-acceptance/rejection requirements with independent evidence | Retain trusted execution and review; CI green or model confidence cannot substitute |
| G3 Admission/data | Current gate/equivalent authorized evidence and role qualification are valid; missing-data policy resolved | No new gate-derived promotion; existing scoped operational exceptions remain labelled |
| G4 Product benefit | Held-out quality satisfies agreed constraints, resources/latency show a material benefit, costs/missingness adequate | A measured regression is no-go; insufficient precision or missing outcomes is inconclusive, with no activation |
| G5 Recovery | G1–G4 plus E5's five applicability conditions and tested handoff/budgets | Direct capable execution for that stratum; no generic cheap-first ladder |
| G6 Child coverage | G1–G4 plus E6 parent-level quality, graph correctness, enforced settings and resume/cancellation behavior | Not reached: v2 control evidence is not quality, graph or recovery evidence. Writable Codex children run only under a dedicated `CODEX_HOME`; that is a launch condition, not a narrowed scope. Do not declare completion or narrow to parent-only without an explicit requirement change |
| G7 Continuing validity | Approved drift monitoring, freshness and defect observation remain adequate | Quarantine/restrict affected routes; restore qualified fixed behavior for new work |

**Amended 2026-11-05:** an operator exception may stand in for G2, G3 or G4 and is never reported as a pass; G4 and G6
evidence comes from use, not from E3, E4 and E6 ([Amendments](#amendments)). G1, G5 and G7 are unchanged.

Proposed non-negotiable failures: unauthorized execution/data destination, broken override, weakened acceptance,
incorrect applied configuration, uncontained writes or spending beyond the grant. Any such event stops the
affected automatic path; aggregate savings cannot compensate. Confirmed severe defects trigger containment
and review under the approved severity policy. Ordinary quality comparisons still need statistical evidence;
a flaky test or ambiguous attribution is investigated and recorded, not automatically charged to model quality.

## Prerequisites and decisions still needed

These are evidence dependencies, not an implementation task breakdown or delivery sequence.

| ID | Needed before | Concrete work or decision | Proposed default / owner |
|---|---|---|---|
| P01 | Trusting gate-backed dispatch promotion | EN outcome/CI/landed-cycle attribution and explicit missing-refusal resolution | Keep unknowns; current incumbent exceptions continue within scope. Gate maintainer and operator policy owner resolve evidence versus rule change. |
| P02 | Freezing launch architecture / claiming automatic coverage | Trusted control over every exposed delegation route, then renewed D1 and conditional D2/E0 | Resolved by v2 and v2.1: Claude guard; Codex removal with a dedicated `CODEX_HOME`. Still unqualified: TUI clear/compact, remote cancellation, concurrent writers. Parent-only routing is partial delivery. |
| P03 | Evaluating weaker workers or cascades | Independent requirement/negative-case/semantic-review contract and E1 findings | Trusted requirements/review owner defines coverage before candidate generation. |
| P04 | Comparing model/effort choices | Applied-configuration and complete-attempt evidence design with unknown historical fields | No effort/host imputation; storage/export/retention decision belongs to technical specification review. |
| P05 | Selecting model/effort profiles, thresholds or sample size | D0/D4/D7 workload, effort and baseline investigations | Profile frontiers and independent holdout; vendor levels do not supply a translation or a universal high-effort default. |
| P06 | Buying a predictor or sending it task data | Current terms, price/licence, supported identities/effort, retention/export and timeout/fallback qualification | Keep local control; if unresolved, exclude that service from the trial and retain adaptation/rules. |
| P07 | Any live or paid evaluation | Explicit grant: configurations/workload, spend/quota/time/repair caps, stop owner and rollback; statistical protocol frozen | Zero new experimental spend/production assignment authorized by this baseline. |
| P08 | Qualifying recovery | Context/artifact ownership, isolated attempts, conditional-rescue evidence and independent verifier cost | Stop or direct capable path where containment/continuity cannot be demonstrated. |
| P09 | Monitoring/promotion | Outcome observation window, severity definitions, quality margin, meaningful resource gain and uncertainty method | No accepted quality-loss trade-off assumed; unavailable decisions leave G4 inconclusive. |
| P10 | Plan-continuity contract and durable-plan adapters | D3 compatible stable-step routing references across T-MVYYJF7KPA26 and its capture/view consumers; handoff reference contract | Coordinate schema before dependent implementation, without adding a router blocker to every plan task. |
| P11 | Automatic failure handling | D6 independent guard/supervisor, fallback qualification and operator packet | Advisory warnings preserve quality; hard limits hold. No unsupported recommendation or silent downgrade. |

For review, the consequential open policy choices are:

- **Quality:** recommended intent is no deliberate degradation. Specify accepted-work and escaped-defect
  non-inferiority margins by consequence class; the numerical margins are not selected here. A demand for
  statistically proven zero unseen risk cannot be met by a finite experiment and must not be promised.
- **Value:** choose the minimum useful improvement in delivery time, subscription capacity or spend, and the
  permitted trade-off between them. Dispatch milliseconds alone do not satisfy it.
- **Coverage:** define required parent–child surfaces and whether managed native delegation is acceptable when
  interception fails. Keep session/plan activation partial until agreed child coverage passes; gateway replacement
  still requires its own evidence/policy decision.
- **Resource policy:** quality-first consumption of available authorized capacity is the recommended operational
  default. Identify advisory warnings versus explicit hard limits; choose extension/hold notifications without
  translating either into permission for weaker results.
- **Evidence:** choose independent review ownership, observation windows, retention and when provisional outcomes
  may influence qualification. Keep incident-triggered restrictions distinct from statistical promotion.
- **Trial authority:** approve a later bounded protocol and caps. The experiments above specify questions and
  comparisons, not permission to call models or dispatch live work.

Routine contract details can be refined within this design. A changed authority model, relaxed quality gate,
new inference/data boundary or expanded automatic scope needs an explicit specification amendment.

## Conditional pivots and exclusions

| Finding | Recommended response | What stays fixed |
|---|---|---|
| Fixed incumbent/eligible fixed alternative matches or beats routing after full costs | Retain fixed execution; keep measurement and useful deterministic dispatch | Quality, override and evidence contracts; no pressure to activate a router just because it was specified |
| Rules lose to a calibrated adapted or purchased predictor on the same pool | Replace the predictor after qualification | Eligibility, native execution, independent acceptance and operator control |
| Labels are too sparse or drifting for learned scoring | Use qualified fixed/rule behavior and collect evidence within existing authority | No unbounded live exploration or admission waiver |
| Independent evaluator cannot catch consequential false passes | Strengthen requirements/review or keep direct capable execution for that work | No acceptance based solely on candidate tests, confidence or cheap agreement |
| Failure detection is good but larger models share failures or judging is expensive | Disable cascade for that stratum; consider input restoration/replanning/direct capable start | Complete-path economics and acceptance contract |
| Child settings cannot be enforced with targeted native adapters | v2 found Codex hooks fail open, so Codex children run as Orbit-managed launches with delegation removed; writable Codex workers wait for a contained launch form. An unavailable integration holds the capability | Child routing remains a product goal; narrowing it requires an explicit operator decision. Native-harness policy persists, no prompt-only enforcement or silent parent-only completion |
| Broad pool adds profiling/maintenance cost without marginal coverage | Restrict/retire unsupported candidates; retain complementary specialists only with evidence | Configuration histories and qualified fallback remain |
| Subscription windows dominate API price savings | Optimize qualified scheduling/provider capacity, preserving the incumbent quota comparator | No quality downgrade or in-flight plan change to chase nominal token prices |
| Evidence shows a per-call controller materially outperforms boundary routing | Reopen the gateway/owned-loop alternative with context/tool/permission and policy analysis | It is a new architecture decision, not an adapter detail |

Do not investigate further without one of these triggers: a universal kind/points-to-model table, cheapest-first
for every task, multi-sample voting everywhere, a new learned algorithm from scratch, indiscriminate roster
expansion, resident coordination or token/logit-level interception. The dossier already explains why their
unqualified adoption is unsupported. Preserve decision-only buy and existing learned methods as bounded
comparators; do not restart broad vendor cataloging.

## Traceability to research and design-map guidance

All proposed behavior is specified here. The dossier supplies the historical evidence register: S IDs identify primary studies, P product sources, D corpus guidance,
R repository anchors and U uncertainties. The following map makes the specification's use explicit.

### Historical policy reconciliation

Read in full during reconciliation, with source locators retained for audit:

| Guidance | Retained rule or explicit proposed change |
|---|---|
| `PH18029E2A043064F94686-S1-DISPATCH_ELIGIBILITY_GATE_FIRST`; [RS-MUY1I3Z7S8JQ](../../../backlog/archive/rs-muy1i3z7s8jq.md), Repository observations | Retain ownership, dependency and competing-work checks **before** routing, including reused assignments (R01/T01). |
| `PH0391EAF2C003E30DBD1D-S1-LEDGER_READ_ONLY_AT_PLANNING_SEATS`; [orchestrator legibility, Seats](../../research/orchestrator-legibility.md#seats), historical source lines 89–111 | Retain the prohibition on executing workers choosing their own configuration and the fixed running-plan snapshot. Automatic selection by the authorized controller is an **explicit proposed change** from manual/operator selection, enabled only after qualification and activation approval. Baseline approval alone does not change runtime policy. |
| `PH65240581FB93461D9D61-S1-KEEP_THIN_HARNESS_LAYER`; [RS-MVHOIHN9S1WO](../../../backlog/archive/rs-mvhoihn9s1wo.md), historical source lines 119–120 | Retain native harness execution and local/repository-owned state. Managed native children need D2 evidence; they do not authorize a new inference gateway. |

The earlier consultation's “none found” described that query's results, not absence of applicable historical
policy. These direct entry reads correct that gap without changing the external corpus. Stated guidance and
historical implementation descriptions are not empirical routing qualifications.

| Research finding / gap | Specification consequence | Requirement / validation |
|---|---|---|
| S2/S3/S10/S11: learned gains vary; strong fixed baselines can win | Fixed/quota, best-fixed and rules remain comparators; no compulsory automatic activation | R06/R17/R18; E3/E4, G4 |
| S4/S6/S13: cascade value depends on information, verification and economics | Five applicability conditions and complete-path accounting | R08–R10; E1/E5, G5 |
| S14/S15: recovery non-monotonicity and shared failures | Repair/replan/restore-input/escalate/stop alternatives; cost/token proxies not delivery proof | R09/R10/R17; E5 |
| S5/S7/S8: profiling, partial feedback and causal limits | Scope qualification, preserve unknown counterfactuals, defer unrestricted online learning | R11/R12/R15/R18; E3/E7 |
| S9/S12: effort/workflow/role configuration matters | Joint supported profiles and role taxonomy; no universal effort ladder or agent-count pool rule | R04/R05/R16; E3/E6 |
| D1/D2: deterministic work and workflow selection | Mechanical versus judgment paths, bounded controller with native adapters | R01/R04; E0/E2 |
| D3/D4: disagreement is conditional; evaluators match failures | Independent acceptance and negative cases; no voting everywhere | R08/R17; E1 |
| R1–R5/U2/U3: native/session/child/effort limits | Explicit coverage and application receipts; plan snapshots remain authoritative | R01/R02/R05/R16; G1/G6 |
| R6/R9/U7: gate attribution and bounded trial limits | EN contingency, separate registration/admission/exceptions; no inherited trial grant | R11/R12; P01/P07, G3 |
| R10/U10: delivery events differ from semantic correctness | Provisional acceptance and audited false-pass outcomes | R08/R11; E1, P03/P09 |
| P1–P6/U4: hosted inference differs from recommendation | Replaceable predictor; no gateway assumption; data/exit qualification | R06/R14; E4, P06 |
| U1/U5/U6/U8/U9: quality frontier, pool, data, costs, authority unresolved | Conditional activation, full accounting, budget reservations and explicit decisions | R03/R07/R11–R15/R17; E3–E7, P04/P05/P09 |
| Local census and current native documentation | Parent–child graph and two enforceable launch alternatives; root-only coverage remains partial | R16/R20; D0–D2, E0/E6, G1/G6 |
| Provider effort semantics, PostTrainBench and SciReas | Empirical configuration profiles, with long-context and stronger/moderate comparisons | R05/R15; D4, E3/E7 |
| RS-MVXHD2IDHLQ4 and five implementation tasks | Durable stable-step routing intent, immutable receipts and restore-time revalidation | R19; D3, P10, T39/T40 |
| AAEG-06C, BAAA-03B and operator quality priority | Independent qualified fallback guard, soft/hard budget distinction and actionable failure packet | R06/R07/R21; D6, P11, T41–T46 |

Design-map consultation for this specification (2026-11-02) used a project query first, then one query each in
`process-and-delivery` and `testing-and-verification`; four fitting entries were read, two per domain. Search
reported degraded retrieval: Jev credentials unavailable, cross-encoder ordering used. No credentials were
inspected or changed, and no corpus entry was written. Project results were scoped to other experiments,
critic adoption or BATCH-unit records; none supplied an additional applicable router-specification directive.

| Code / source locator | Applied here | Limit |
|---|---|---|
| `SDAE-01-TESTABLE_REQUIREMENT_STRUCTURE`, *Spec-Driven AI Engineering*, §§1.5/3.2, lines 425–437/866–878 | Actor/behavior/rule/observable ACs in R01–R21; behavior kept separate from storage/framework choices | Stated guidance, unverified trust tier; not empirical proof of router quality |
| `SDAE-28-SPECIFY_BEFORE_IMPLEMENTING`, same source, ch.28, lines 6647–6682 | Connected requirements, architecture/contracts, tests and decisions before coding; delivery plan remains subsequent | Machine-confirmed source correspondence; user sequencing governs when the later task plan is written |
| `SDAE-13-TESTS_FROM_ACCEPTANCE_CRITERIA`, same source, §13.6, lines 3475–3488 | T01–T46 link scenario/input/expected result to every requirement | Mapping is necessary but cannot prove requirements completeness |
| `SDAE-05-GIVEN_WHEN_THEN_CRITERIA`, same source, §5.7/§25.3, lines 1495–1503/6000–6007 | Normal, boundary, rejection and authority cases in AC/test tables | Stated pattern; no invented quantitative performance thresholds |

Exact queries:

- Project: “Why were specification acceptance criteria and evaluation gates kept separate from implementation
  plans and automatic model admission?”
- Process: “Use spec-driven development to define observable behavior, explicit non-goals and decision gates
  before implementation; keep the specification separate from the delivery plan”
- Verification: “Refine ambiguous acceptance criteria into independently verifiable examples, counterexamples
  and quality gates before an agent implements and writes its own tests”

A second consultation for parent–child persistence and failure handling used the project map first, then
`distributed-coordination` and `reliability-and-operations`. Four fitting entries were read (one project, one
coordination, two reliability); retrieval again reported missing Jev credentials and cross-encoder fallback.
These entries are stated, unverified guidance, not benchmark proof:

| Code / precise source | Design use |
|---|---|
| `PH002C98729071570904F3-S1-FOREIGN_ENV_BACKLOG_LOOKUP`, project incident BF-MV3K4HKXAPYN, commit `140c898c48f1b492a6b922cc19cca3a083195808`, task lines 31–37 | Validate canonical repository identity before inheriting backlog/plan facts; discard foreign fact groups. Parent/child and restoration tests include this failure. |
| `LLMF-06A-IDEMPOTENCY_AND_UNCERTAIN_OUTCOMES`, *Large Language Models in Finance*, §6.5, lines 24214–24235 | Separate logical dispatch key, transport request and execution ID; reconcile uncertain child launches. Applying the side-effect mechanism to launches is this design's inference. |
| `AAEG-06C-BUDGET_BOUND_REFUSAL`, *AI Agent Engineer's Guide*, ch.6, Trade-offs and Alternatives, line 3854 | Hard constraints require visible hold/refusal instead of a normal-looking lower-quality result. The operator has chosen quality priority; no degraded tier is authorized. |
| `BAAA-03B-GRACEFUL_FAILURE_STRUCTURE`, *Building Applications with AI Agents*, ch.3, Failing Gracefully, lines 2045–2055 | Independent operator decision packet: brief explanation, qualified recommendation or explicit gap, and actionable next step. |

Additional exact queries:

- Project: “Why were durable plan ownership, native child sessions and shared observations separated, and what
  failed when parent-child work was restored or dispatched?”
- Coordination: “Persist parent-child task identity and versioned dependencies; require idempotent launches,
  leases and independently verified completion before releasing dependent work”
- Reliability: “On routing failure preserve a qualified fallback and surface actionable recommendations;
  distinguish advisory resource budgets from hard limits without silently degrading quality”

The direct sources in the effort/native tables and the dated local census extend the evidence within this
specification. Their consequences are integrated into contracts, ACs and gates rather than issued as a second
set of design instructions. No corpus or memory mutation is needed.

## Architecture evidence and remaining exit

G0 is approved and the reconciled baseline landed in #1017. The separately authorized
[architecture protocol](../../research/model-routing-probes.md) records exact builds, v1 grant, cases, usage,
raw-evidence manifest and native results: eight narrow case passes, three control failures, remaining variations
inconclusive. Fresh Claude non-fork command-hook controls are promising; forks ignored the assigned low effort.
Codex exposed delegation that escaped the configured deny hook and remained available in a managed worker with
native multi-agent disabled. Both managed CLIs and fresh parents transferred the marker, which cannot establish
confinement, recovery or evaluator adequacy. No complete child boundary is adopted.

D3's logical interface above is settled and unchanged by these findings. The store (#1022) and ledger (#1021)
tasks have merged under their own implementation/acceptance ownership; store atomicity is their evidence and
native restoration remains with the Claude and Codex adapter tasks; EN-MVZ2GQPWX1P7 owns final dispatch/recovery qualification. D6 requires
an independent launcher supervisor to produce durable holds and retain uncertain reservations, without depending
on predictor or worker success. Fixture evidence does not qualify native resource enforcement or cancellation.

**Protocol v2 selected the launch boundary (2026-11-03).** The
[route inventory](../../research/model-routing-probes.md#delegation-route-inventory) found every exposed delegation
route without a model call, and the bounded v2 matrix qualified the revision on the pinned builds:

- Claude: native children through a fail-closed `PreToolUse` guard. It denies forks, `isolation: remote`,
  `Workflow`, `Skill` and `SendMessage`; rewrites other children to the assignment; and blocks if it crashes or
  times out. Depth is capped by `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`; shell relaunch is blocked by a sandbox
  with no allowed network domains.
- Codex: Orbit-managed children only. Every launch removes the delegation namespace (`agents.enabled=false` with
  `features.multi_agent_v2=false`), because Codex hooks fail open. Any writable sandbox writes project trust into
  its `CODEX_HOME` config, so routed Codex workers use a dedicated, separately logged-in home (v2.1).

The [v2.1 continuation](../../research/model-routing-probes.md#recorded-v21-result--2026-11-03) then qualified writable
Codex workers under a dedicated, separately logged-in `CODEX_HOME`, Codex resume, and managed D2 write containment
and parent integration on both harnesses. Still unqualified: remote cancellation, TUI clear/compact and concurrent
writers (fixture-only). These are held surfaces, not a narrowed requirement; parent-only completion remains excluded.
[RS-MVZSKHQ8INAX](../../../backlog/archive/rs-mvzskhq8inax.md) owned this work.

The Router owner's combined delivery plan is [`docs/plans/model-routing.md`](../../plans/model-routing.md): foundation
dependencies, R01–R21/T01–T46 mapping, per-slice validation/rollback and separate G1–G7 gates, grouped as
authority/eligibility, persisted assignments, launch adapters, receipts/accounting, independent acceptance,
failure reporting and operator controls. D4/D5/D7 protocols stay prepared, with budgets, quality margins and
statistical decisions attached to approval/evidence gates. No production assignment, automatic dispatch or
runtime activation follows from this work.

## Amendments

These win over the text above. Each records an operator decision with its date; everything they do not name stands.

### 2026-11-05: implement without the remaining experiments

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what happens
after we implement."

The existing architecture is kept. Slices S10–S17 of the [delivery plan](../../plans/model-routing.md#slices) build what
this amendment describes; until each lands, the code keeps the behaviour the text above describes.

1. **What is skipped.** A second D5/E1 run, D4, D7, E2–E7 and the G3 and G4 trials are not run. Their protocols stay
   where they are, in case the operator reopens one. [D5's result](../../research/router-d5-results.md) stays on record
   as evidence: one flaw of 20 was accepted and clean changes were rejected. It no longer blocks implementation, and
   its consequence ("weaker-worker and cascade designs stay no-go") is lifted only for weaker workers inside an
   operator grant (item 3); cascades stay off (item 4). No gate is recorded as passed on the strength of this decision.
2. **Activation by operator exception (R18, T36, R22, T47).** `automatic` is available on a surface when G1 has a
   passing, unexpired record and each of G2, G3 and G4 has either such a record or a current **operator exception**.
   An exception names its gate, its surface, a reference to this amendment and an expiry, and only the operator records
   it, from their own terminal, as with a gate record. It is always shown and logged as `excepted`, never as `pass`:
   this is R12's rule for admission exceptions applied to gates. The latest record for a gate is the one that counts,
   so a later `fail` or `inconclusive` withdraws an exception. G1 cannot be excepted, because it is the proof that the
   controls work. The non-negotiable failures listed under "Go, no-go and inconclusive" still stop the affected
   automatic path.
3. **Qualification by operator grant (R12, R22, T48).** Qualification records, incumbents, admission exceptions,
   approved bounds, fallback records and child-boundary qualification records are written by operator commands, each
   with a reference and, where the record expires, an expiry. A child-boundary record cites the
   [v2 or v2.1 evidence](../../research/model-routing-probes.md) for its pinned build, and a build change still drops
   it (R15). A qualification granted without trial evidence is labelled `operator-exception`, and that label stays
   with the decision, the inspection and the launch log. It is never reported as qualified by a gate.
4. **Scope.** The exception covers what the skipped steps would have decided and nothing else. An
   `operator-exception` qualification may cover `high` consequence only for an incumbent, a configuration the operator
   already runs; any other configuration is granted for named roles at `low` consequence. So ambiguous or consequential
   work stays on the trusted capable configuration, as "Outcomes and workload boundaries" says, and a cheaper
   configuration takes only work whose declared fields are all low. Recovery routing (G5, R09, R10) stays manual. The
   mode order `fixed` → `shadow` → `automatic` stays: shadow runs no extra model, so it is kept as a short stop before
   automatic.
5. **Predictor (R23, T49).** Simple rules fill the predictor slot by this decision, not by E4. This supersedes the
   operator decision of 2026-11-04 that no predictor task is minted. The rules are a matrix over the role and the
   declared characterization (`consequence`, `ambiguity`, `reversibility`, `verifiability`), kept as project
   configuration. They choose only from the eligible set, keep the incumbent when any field is undeclared or high, and
   are not the kind/points-to-model table that "Conditional pivots and exclusions" rejects. An adapted or bought
   predictor can still replace them behind the same slot.
6. **Evidence comes from use.** The launch log, `orbit router report` and the routing ledger replace E3, E4 and E6 as
   the source for G4 and G6. The operator states those verdicts from what they show; until then G4 is at most
   `excepted` and child routing is not declared complete. Nothing in a report claims product benefit or that an unchosen
   configuration would have succeeded.
7. **When a parent should delegate** is settled by
   [when a parent hands work to a child](#2026-11-05-when-a-parent-hands-work-to-a-child) below. A parent may request a
   child and the controller chooses its configuration (R16, R19); no prompt is treated as enforcement.

### 2026-11-05: when a parent hands work to a child

Operator decisions (2026-11-05): forced hand-off protects independence, where a parent should not judge its own
work, at a gate Orbit owns. Cost savings stay guidance, judged from the launch log. **No mid-session delegation is
compelled.** A parent may request a child, but the controller chooses its configuration; S14 applies that child's
recorded decision. Concurrent children and depth are capped at launch on every supported child launch path, per
harness. A prompt is neither a cap nor enforcement.

This is the settled policy for the [five delivery tasks](../../plans/model-routing.md#parent-handoff-and-independent-review),
not a claim that their behavior has shipped. The seat, classifier, expanded launch caps, guidance delivery and outcome
reporting are **planned implementation**. S14 and S15 retain the native and managed child contracts. This amendment
does not change Router activation gates or the independent acceptance contract (R08, R17).

**Review follows the type of work, for every model.** A cheaper or newly introduced model gets no extra seat merely
because of its identity or novelty. Severity is a review signal from the diff and backlog graph, kept separate from
Router characterization (`consequence`, `ambiguity`, `reversibility`, `verifiability`) and worker eligibility. It does
not grant a cheaper worker consequential work or replace the declared fields used by the predictor.

| Tier | Signal | Initial treatment |
|---|---|---|
| High: control surfaces | Guards, hooks, CI and gates; Router authority; acceptance-check commands changed in a task file; a test deleted | Automatic independent seat, hidden report, no hold; first tier to hold if outcomes support it |
| Medium: hard to undo or wide reach | Migrations; install and update paths; defaults and contracts adopters depend on; a new package; a task with 3+ direct dependents | Automatic independent seat, hidden report, no hold |
| Routine | Everything else, any model | CI and contract checks only |

The highest matching tier wins. A task with 3+ `depends_on` prerequisites is logged only; it does not raise the tier.
That differs from 3+ direct dependents, which measures how much other work rests on the task. Unreadable inputs are
unknown, never Routine. Build High and Medium together; High-first applies to a later holding switch, not to building
only High and parking Medium.

**Automatic review initially holds nothing.** When enabled by project configuration, Orbit launches a High or Medium
seat independently of the parent, against an immutable PR-head snapshot and the task's contract, with repository and
raw-source access but no parent-written framing. It makes one read-only pass on another provider, edits nothing and
does not re-run the author. The implementation task settles the launch trigger across Claude, Codex and Mirror,
reviewer pairing, and spend/time/concurrency bounds. An unavailable reviewer or incomplete review is recorded as
unavailable, never accepted. The record binds the PR head, contract, tier, reviewer, verdict and stable finding identifiers.

During report-only operation every seat report stays hidden from the author, with **no exception**, including a
High-tier finding with a reproduced failing test. Reports are stored privately against the PR; only aggregate totals
are exposed, with no finding text in stdout, PR comments or checks. No operator reads individual reports. Private
storage prevents disclosure through Orbit's channels, not access by another process running as the same user.
Neither the verdict nor an unavailable seat holds work. A flagged change can still land on CI alone, subject to its
existing contract checks. **At first the seat gathers evidence and prevents no defect.** A real guard hole could stay
unseen until a repair; automatic review must not be described as independent-seat enforcement during this phase.

**Holding requires outcome evidence and an operator record.** Repair work must record `defects` links identifying
the task, PR and head, extended with finding identifiers. Compare later-repair rates between PRs the seat rejected
and PRs it accepted **within the same tier**, rather than counting flagged PRs later repaired. This comparison was an
agent decision (2026-11-05, yolo) after Socrates, under the operator's choice of outcomes without report reading; the
operator was told. A reviewer that rejects everything has no accepted comparison group and cannot qualify.

Report rejected, accepted and unavailable counts, incomplete observation windows and unobserved work. Existing
14-day defect-window coverage gaps must be joined or reported, never silently dropped. No linked defect is not proof
of no defect; a rejection without a later repair is not proof of a false alarm, and outcomes alone measure
over-rejection poorly. The outcomes task proposes minimums before evidence is read; the operator chooses them.
A tier moves to holding only on that outcome evidence, High first, through a later operator record. The switch is
not part of these five tasks, and neither elapsed time nor an operator reading the first ten reports enables it.

**One guidance text, delivered per harness.** Every model receives the same short guidance through its harness's
delivery path, recorded with its available child route in the harness registry. Claude, Codex and Mirror receive it;
a harness without a child route says to stay inline. The guidance is: default to staying inline; hand off big output
with a short conclusion when many turns remain; name the child's return and its evidence; the parent keeps the
writing; use one child at a time unless independent; send heavy runs through `orbit load run`; check claims you will
act on; script exact repeats. Guidance promises no cheaper model outside routed launches. Judge its effect from
child use, cost and elapsed time per harness and model in the launch report, with missing observations left unknown;
delivery of the text alone does not prove compliance.

**Departures recorded by the operator (2026-11-05).**

- `PH3C9DB0AD033D275CDCB2-S1-INDEPENDENT_REVIEW_GATED_BOUNDED`: the High and Medium signals compel an automatic
  seat when enabled, without first proving an executed-check miss. This departs from optional review gated on such
  evidence and operator calibration by reading reports; the one-pass, bounded, non-editing seat remains.
- `PH8E7DF347F89236ADEA99-S1-FIX_REVIEW_FINDINGS_BEFORE_LANDING`: keeping every report hidden during report-only
  operation departs from fix-before-landing. Even a reproduced guard defect is neither exposed nor held by this seat.
  This is a deliberate evidence-gathering limitation, not a claim of protection or permission to ignore defects found
  by existing visible checks and reviews.
