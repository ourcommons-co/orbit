# Router delivery plan

[Documentation index](../README.md)

## PR #1208 completion and rollout

The integration landed in #1208. This checklist records the handoff at that merge. Later records cover the
[operator activation](../../backlog/t-mw8jqaklwj1p.md) and the [first measured dispatches](../../backlog/t-mwijui0xqwfl.md#results).

- [x] Verify completed BATCH assignment/recovery, durable child lifecycle, shared retry accounting and paid usage integration against final acceptance checks.
- [x] Run the final affected tests and local criterion checks, resolve regressions, and reconcile current main.
- [x] Push fixes, obtain final-head `ci-ok`, record its SHA/run/result in the PR, mark ready, merge and confirm merge.
- [x] Exercise bounded native compatibility checks against the installed CLIs and record genuine observations; the final Claude check exposed a receipt fix awaiting final-head CI.
- [x] Record confirmed provider bounds: manual-only DeepSeek prepaid balance, Reflection free allowance, and the bounded TypeSafe advice request. Refresh evidence when billing arrangements change.
- [ ] Operator updates to the eligible release and activates from their terminal after the readiness check passes.
- [ ] Operator dispatches a few bounded tasks, reviews actual assignments, receipts, usage and outcomes, then chooses whether to drain an initiative.

Native check results and remaining holds are recorded in [the handoff](model-routing-checkpoint-handoff.md#landed-implementation-and-rollout-reconciliation--2026-11-09).

Credential setup alone is not activation. Keep unfinished tasks open and interactive choices unchanged.
No task dispatch or drain is implied by this plan.

## Practical activation amendment, 2026-11-09

The [practical-routing amendment](../superpowers/specs/2026-11-02-model-routing-design.md#2026-11-09-practical-unattended-routing)
supersedes shadow-report waiting, comparative research gates and manual-only recovery in the historical plan below.
Complete unattended and child integration, focused tests, required CI and bounded native compatibility checks before
the operator activates the complete set. No new quality experiment or shadow observation quota is required.

| Owner | Updated delivery scope |
|---|---|
| CH-MW2S3MET7AS1 / CH-MW2S3PNR0GSW | Versioned policy configuration preview, then automatic configuration and activation |
| EN-MW33DCECIYFS / T-MW33LMXRX82X | Observed versus requested receipts and exception labels, including provider, effort and policy |
| T-MW1EB25ZHDKA | Unrestricted Mirror/Beam qualification evidence, launch regressions, unknown cost and ledger admission |
| T-MVX0S2Z3WX97 | Spend reporting, including direct DeepSeek and TypeSafe/Jev; no budget enforcement ownership |
| EN-MW2S3HLOBI8A / EN-MW2S3KTM8J06 / EN-MW2S3LG99DUC | Child requests, native children and managed children under unattended parents |
| T-MW30UAD8KCRF / T-MW3FTIYHY4LE | Child caps and Codex delegation removal at every unattended entry point |
| BF-MW33DBOAT759 / BF-MW33DDAQJSC8 | Malformed decision fallback and missing-input diagnostics |
| EN-MW1S8FDF8MPS | Preserve CI rerun versus code-repair distinction when connecting recovery |
| T-MW8JQ7VS1W2T | Requirements characterization and `orbit-best-guess-v1` |
| T-MW8JQ856E02N | Bounded Jev advice for unresolved complexity |
| T-MW8JQ8MQBBOG | DeepSeek profiles and dedicated Codex provider home |
| T-MW8JQ94TJESY | Complete unattended launcher coverage and run requests |
| T-MW8JQ9MQL0XF | Machine-wide paid admission and reconciliation |
| T-MW8JQA4QBE8S | Persisted bounded runtime recovery |
| T-MW8JQAKLWJ1P | Single operator activation transaction and read-only preview |

Ops pane tasks remain presentation work and do not gate activation. S16 is a configuration preview; S17 follows
complete implementation and verification. The old drain comparison and shadow-report reading are no longer S17
prerequisites. Technical eligibility, role restrictions, permissions, dedicated homes, active engine snapshots and
normal acceptance checks still hold. G2–G4 and the agreed bounded G5 policy may be explicitly excepted; G1 cannot.

Implementation evidence and remaining prerequisites are recorded in [Practical unattended routing](../ROUTER.md#practical-unattended-routing).
Orbit's own configuration selects `automatic` and `orbit-best-guess-v1`. Each machine needs current native
qualification and a ready preview before its operator can activate the policy.

**Plan owner: the Router owner; produced by [RS-MVZSKHQ8INAX](../../backlog/archive/rs-mvzskhq8inax.md).** The
[Router design baseline](../superpowers/specs/2026-11-02-model-routing-design.md) is authoritative for behavior,
requirements (R01–R23), proposed tests (T01–T49) and gates (G1–G7), including its
[2026-11-05 amendment](../superpowers/specs/2026-11-02-model-routing-design.md#amendments). This plan orders the work and names its evidence; it changes no requirement. The linked backlog files hold each slice's current state and acceptance.

## Outcome and boundary

Orbit's authorized caller resolves a scoped execution assignment at each supported dispatch boundary, for root
and child work alike. It reuses recorded choices and keeps operator override, independent acceptance and visible
holds. S16 previews the activation without changing the project mode. S17 covers Orbit's automatic configuration.
Unattended routing under that policy requires machine-local activation, a G1 pass for the surface, and a current
pass or operator exception for each of G2–G4.

The [v2 qualification](../research/model-routing-probes.md#recorded-v2-native-result--2026-11-03) covers Claude and
Codex. Later Mirror evidence covers the unrestricted root worker.

| Harness | Launch boundary | Qualified (pinned build) | Held until qualified |
|---|---|---|---|
| Claude Code 2.1.309 | Native children through a fail-closed `PreToolUse` guard: deny forks, `isolation: remote`, `Workflow`, `Skill`, `SendMessage`; rewrite other children to the assignment; depth capped; shell relaunch blocked by a sandbox with no allowed domains | Tuple application, fork denial, remote/`Workflow`/`SendMessage` denial, resume after revocation, depth two, guard crash/timeout, local cancellation, shell route; managed writable child and parent integration (v2.1) | TUI clear/compact; remote cancellation; concurrent writers (fixture only) |
| Codex CLI 0.166.0 | Orbit-managed children only; every launch removes the delegation namespace (`agents.enabled=false`, `features.multi_agent_v2=false`) because Codex hooks fail open; every routed launch uses a dedicated, separately logged-in `CODEX_HOME` so trust writes stay out of the operator's config | Removal under read-only sandbox, invalid-model refusal, untrusted project config, local cancellation, shell route; `codex exec resume`, writable worker, D2 write containment and parent integration under the dedicated home (v2.1) | TUI clear/compact; remote cancellation; concurrent writers (fixture only); a writable sandbox under the operator's own `CODEX_HOME` stays unsupported |
| Mirror 0.1.1 | Unrestricted root worker on Reflection | `Beam-1.0-501B-A23B` at low effort, fixture read and model continuation | Native and managed children, read-only and workspace-only Router assignments |

The [Mirror qualification](../research/model-routing-probes.md#mirror-qualification) documents unrestricted tool
reach. The hosted Work surface and other builds remain unqualified. A build change invalidates the affected
qualification ([S8](#s8)). Held surfaces stay unavailable to automatic routing; this holds them, it does not
narrow the child requirement. Parent-only completion remains excluded.

## Slices

Each slice is a backlog task with its own acceptance. "Gate" names the evidence its capability needs before it can
activate, which is separate from finishing the slice. Proposed test files are named in each task. This plan records
no slice's status: its backlog file holds that (`ops/backlog_cli.mjs show <id>`), and an initiative's members with
their live state come from `ops/backlog_cli.mjs delivery-map <EN-id>` (backlog/README.md, "delivery-map").

### S1

**Authority, eligibility, locks and admission** — [EN-MVZTVY7P16U3](../../backlog/archive/en-mvztvy7p16u3.md).
R01, R02, R03, R04, R12; T01–T08, T23, T24. A library with no launch changes. It reuses `chain/harnesses.mjs` rows
and the routing ledger's gate, and missing refusal evidence stays insufficient. The refusal research
([BF-MVZ65CMGYVZM](../../backlog/archive/bf-mvz65cmgyvzm.md), #1028) found no refusal source for Ops or headless
dispatch. [Decided 2026-11-03](../research/dispatched-refusal-evidence.md#decisions-recorded-2026-11-03): gate-backed
trials run as dispatched work. Superseded 2026-11-04: trials use objective outcomes; dispatched rows without
complete observations stay unknown, and operator reviews are optional annotations. [BF-MVZTJ9DSYON3](../../backlog/archive/bf-mvztj9dsyon3.md) closes the lint
hole that would let a hand-edited dispatched block count as an observation. Validation: pure-function tests over fixture tasks and
qualification records. Rollback: revert; nothing calls it yet. Gate: G1; admission stays at G3.

### S2

**Persisted assignments: select, revalidate, revise** — [EN-MVZTVYHNURUE](../../backlog/archive/en-mvztvyhnurue.md). R19;
T39, T40. Uses the shipped store's routing extension ([T-MVYYJF7KPA26](../../backlog/archive/t-mvyyjf7kpa26.md));
adds no store. It exposes the revalidation [EN-MVZ2GQPWX1P7](../../backlog/en-mvz2gqpwx1p7.md) applies at dispatch.
Validation: tests against the real store, including stale revisions and revoked grants. Rollback: revert; stored
data is untouched. Gate: G1.

### S3

**Launch adapters and the delegation boundary** — [EN-MVZTVYU5937A](../../backlog/archive/en-mvztvyu5937a.md). R05, R16,
R20; T09, T10, T31, T32, T37, T38. Covers the Claude guard as a routed-launch hook, the Codex managed contract,
requested/applied receipts, dispatch keys and artifact-gated release, across `ops/dispatch_headless.mjs`,
`chain/launch-agent.sh`, `chain/codex-agent.mjs` and `_agent_launch`. Validation: subprocess hook tests over
real-shape payloads; argv tests; the `fixture-client` inventories re-run against shipped argv. Rollback: mode
`fixed` ([S7](#s7)) or revert; unrouted launches never load the guard. Gate: G1 per surface.

### S3b

**Qualify the held surfaces** — [EN-MVZTVZ53XMQO](../../backlog/archive/en-mvztvz53xmqo.md). The operator
logged in to a dedicated `CODEX_HOME`, and the [v2.1 run](../research/model-routing-probes.md#recorded-v21-result--2026-11-03)
qualified Codex resume, writable Codex workers under that home, and managed D2 write containment and parent
integration on both harnesses. S3 adopts the dedicated home for every routed Codex launch;
[BF-MVZTXGHN877Y](../../backlog/archive/bf-mvztxghn877y.md) applies the same answer to Orbit's existing Codex launches.

### S4

**Receipts, reservations and episode accounting** — [EN-MVZTVZHSROW1](../../backlog/archive/en-mvztvzhsrow1.md). R07, R11;
T13, T14, T21, T22, T43, T44. Builds on the routing ledger and plan-limit readers. Subscription capacity stays
separate from money, and advisory targets never downshift quality. Rollback: revert; receipts are append-only.
Gate: G1; its records feed G4.

### S5

**Independent acceptance** — [EN-MVZTVZSUZWOU](../../backlog/archive/en-mvztvzsuzwou.md). R08, R17; T15, T16, T33, T34. Only
the contract and its records. Evaluator adequacy is D5/E1, which needs an operator-named acceptance owner and
tolerances. Rollback: revert. Gate: G1 for the contract; G2 stays inconclusive until E1.

### S6

**Supervisor, guarded fallback and failure packets** — [EN-MVZTW05MBPU8](../../backlog/archive/en-mvztw05mbpu8.md). R06,
R21; T11, T12, T41, T42, T45, T46. The supervisor is a separate process that writes durable holds when the
controller, an interception event or the evidence store fails (D6). Validation: real-process crash tests.
Rollback: revert; routed launches stay unavailable without it. Gate: G1.

### S7

**Operator controls and modes** — [EN-MVZTW0ICBCYV](../../backlog/archive/en-mvztw0icbcyv.md). R13, R18; T25, T26, T35, T36.
Inspect, disable and roll back, with modes `fixed` (default), `shadow` and `automatic`; the key name is proposed.
This is adopter-visible: it gets a CHANGELOG line with the opt-out. Rollback: set `fixed`. Gate: each mode's
activation follows G1–G7.

### S8

**Data boundary and drift** — [EN-MVZTW0UVHSW5](../../backlog/archive/en-mvztw0uvhsw5.md). R14, R15; T27–T30. Disallowed
fields never leave; text claiming authority stays data; alias, harness or effort changes invalidate eligibility;
retirement keeps history. Rollback: revert. Gate: G1, then G7 monitoring.

### S9

**Bounded recovery (conditional)** — [EN-MVZTW17JH6LY](../../backlog/archive/en-mvztw17jh6ly.md). R09, R10; T17–T20.
S9 built the recovery contract. Practical activation later granted a scoped G5 exception for one stronger successor
after a verified implementation failure. [Bounded recovery](../ROUTER.md#bounded-recovery)

S10–S17 were added on 2026-11-05. They build what the baseline's [2026-11-05 amendment](../superpowers/specs/2026-11-02-model-routing-design.md#amendments)
describes: the operator skipped the remaining experiments, so the records, the predictor and child routing are
implemented now and judged from use.

### S10

**Operator grants: qualification, admission, fallback and boundary records** — [EN-MW2S37ACPR36](../../backlog/en-mw2s37acpr36.md).
R03, R06, R12, R15, R22; T05, T24, T45, T48. `orbit router grant` writes the four stores `orbit router request` reads,
plus fallback and child-boundary records, only from the operator's terminal. A grant without trial evidence is labelled
`operator-exception` through the decision, the inspection and the log. Validation: the command as a child process over
a scratch project, then `orbit router request` over what it wrote. Rollback: revert; with no records the Router refuses
as before. Gate: G1.

### S11

**Gate exceptions and the mode rule** — [EN-MW2S3GG0CVO0](../../backlog/en-mw2s3gg0cvo0.md). R13, R18, R22; T35, T36,
T47. `orbit router gate except` lets the operator cover G2, G3 or G4 on a surface with an expiring exception, shown as
`excepted` and never as `pass`; G1 cannot be excepted. This is adopter-visible: it gets a CHANGELOG line with the
opt-out. Validation: the command and each launch site against the store it wrote. Rollback: set `fixed`, or record
`fail` for the gate. Gate: G1.

### S12

**Rules predictor** — [EN-MW2S3H09VYVJ](../../backlog/en-mw2s3h09vyvj.md). R04, R06, R23; T07, T08, T11, T12, T49. A
matrix over role and declared characterization, kept as project configuration (`router.rules`), fills the controller's
predictor slot. It chooses only from the eligible set and keeps the incumbent when any field is undeclared or high;
Orbit ships no matrix. Validation: the rules module over hand-built requests, and `orbit plan route` over a scratch
project. Rollback: unset `router.rules`. Gate: G1.

### S13

**A parent's child request through the controller** — [EN-MW2S3HLOBI8A](../../backlog/en-mw2s3hlobi8a.md). R05, R06,
R07, R19, R20; T02, T13, T37, T38, T40, T45. `orbit router request --boundary child` and `orbit router child request`
give each child its own assignment, a recorded decision, a reservation against the parent's grant, a dispatch key, and
a qualified fallback or a hold. It launches nothing. Validation: both commands as child processes over a scratch
project with a durable plan. Rollback: mode `fixed`, or revert. Gate: G1 per surface.

### S14

**Claude native children under their own decision** — [EN-MW2S3KTM8J06](../../backlog/en-mw2s3ktm8j06.md). R05, R08,
R16; T09, T15, T31, T32. The delegation guard applies S13's decision for each child, denies a child that has none,
records what the harness applied, and releases a successor only on accepted work. Validation: the guard as a subprocess
hook over real-shape payloads. Rollback: mode `fixed`; unrouted launches never load the guard. Gate: G1 for Claude.

### S15

**Orbit-managed children on other harnesses** — [EN-MW2S3LG99DUC](../../backlog/en-mw2s3lg99duc.md). R16, R20, R21;
T31, T32, T37, T38, T41, T42. `orbit router child run` launches a child on another harness from an Orbit process
outside the parent's session, once per dispatch key, with the supervisor running. Codex has a managed child
boundary. Mirror children remain held pending their own qualification. Validation: the command over stub harness binaries, and
real processes for the supervisor. Rollback: mode `fixed`, or revert. Gate: G1 per surface.

### S16

**Configuration preview for Orbit's own repository** — [CH-MW2S3MET7AS1](../../backlog/ch-mw2s3met7as1.md). R13, R18;
T35. The proposed switch to `shadow` was superseded by the read-only activation preview on 2026-11-09.
S16 changes no mode. It closes on the preview's tests (`tests/router-practical.test.mjs`) and the operator's
activation, evidence, report and rollback steps in [Practical unattended routing](../ROUTER.md#practical-unattended-routing),
including the rollback triggers. Rollback: set `fixed`. Gate: none; the preview writes nothing.

### S17

**Orbit's own repository in automatic** — [CH-MW2S3PNR0GSW](../../backlog/ch-mw2s3pnr0gsw.md). R18, R22; T36, T47.
The [2026-11-09 amendment](#practical-activation-amendment-2026-11-09) superseded the shadow-report and drain-comparison
prerequisites. After integration, required CI, native compatibility checks and a ready preview, the operator
records the machine-local activation. This repository has selected `automatic` since 2026-11-09. Set `fixed`
in the main checkout to stop new automatic decisions.

## Parent handoff and independent review

Settled by the [2026-11-05 parent-handoff amendment](../superpowers/specs/2026-11-02-model-routing-design.md#2026-11-05-when-a-parent-hands-work-to-a-child),
recorded in [T-MW30UA5A22JX](../../backlog/t-mw30ua5a22jx.md). No mid-session delegation is compelled: S13–S15 serve
children under the controller's decision, and cost stays guidance. High and Medium work gets an automatic independent
seat when enabled, initially hidden and holding nothing. It gathers evidence and prevents no defect during report-only
operation. Severity stays separate from Router characterization and worker eligibility.

These five sibling tasks implement the amendment; their backlog files hold current status. Interfaces and behavior
listed here are planned implementation, not shipped commands.

| Task | Scope | Depends on |
|---|---|---|
| [T-MW30UA9DTRKH](../../backlog/t-mw30ua9dtrkh.md) | One delegation guidance text for every model, delivered per harness through the registry | Baseline amendment |
| [T-MW30UAD8KCRF](../../backlog/t-mw30uad8kcrf.md) | Concurrent-child and depth caps at interactive and headless launch boundaries, per harness | Baseline amendment |
| [T-MW30UAH95DFY](../../backlog/t-mw30uah95dfy.md) | High, Medium and Routine classification from the diff and task graph. Shipped as `orbit router severity` ([ROUTER.md](../ROUTER.md#severity-tiers)) | Baseline amendment |
| [T-MW30UALEB0FT](../../backlog/t-mw30ualeb0ft.md) | Hidden independent one-pass seat on an immutable PR head, with bounded resources and no hold | Baseline amendment and severity classifier |
| [T-MW30UAPFFGWB](../../backlog/t-mw30uapffgwb.md) | Repair-to-finding links, rejected versus accepted later-repair rates per tier, and child use per harness/model | Hidden seat and launch log ([T-MW1QPL50NFJN](../../backlog/t-mw1qpl50nfjn.md)) |

Build High and Medium together. A tier can move to holding only on outcome evidence, High first, through a later
operator record; the holding switch is outside these tasks. The outcomes task proposes minimums before evidence is
read, for the operator to choose. A reviewer that rejects everything has no accepted comparison group and cannot qualify.

## Dependency graph

Arrows point from prerequisite to dependent. No durable-plan component depends on the Router; only the umbrella's
dispatch application (its AC2) waits for S2.

```mermaid
flowchart LR
  store[T-MVYYJF7KPA26 store] --> S2
  ledger[EN-MVXJ2FMF7G4P ledger] --> S1
  refusal[BF-MVZ65CMGYVZM refusal evidence] -.G3.-> S1
  lint[BF-MVZTJ9DSYON3 actuals lint] -.G3.-> S1
  seat[EN-MVZW9H8PAOFH review seat] -.G3.-> S1
  coverage[EN-MVZW9HCUX6J7 stage-2 coverage] -.G3.-> S1
  S1 --> S2 & S3 & S5 & S8
  S3 --> S4 & S6
  S1 --> S6
  S4 & S6 --> S7
  S5 & S6 --> S9
  trust[BF-MVZTXGHN877Y Codex trust write] -.answer.-> S3b
  S3b[S3b held surfaces] -.dedicated CODEX_HOME.-> S3
  claude[T-MVYYJSE8WK8D Claude restore] --> view[T-MVYYJT2CVD48 view]
  codex[T-MVYYJSM9XOZF Codex restore] --> view
  view & handoff[T-MVYYJTA9GABW handoff] & S2 --> umbrella[EN-MVZ2GQPWX1P7 umbrella]
  S1 --> S10 & S12
  S7 --> S11
  S10 --> S13
  S13 --> S14 & S15
  S3 & S5 --> S14
  S3 & S6 --> S15
  log[T-MW1QPL50NFJN launch log] --> decide[T-MW1QPLHR3EW7 dispatch decisions]
  S10 & S11 & S12 & log & decide --> S16
  S16 --> S17
```

Order: S1 first, with BF-MVZTXGHN877Y, BF-MVZTJ9DSYON3 and the durable-plan components independent of it; S3 after
S1; S4 and S6 after S3; S7 last among the control slices. Which of these have landed is the backlog's to say, not
this page's.

Order from 2026-11-05: S10, S11 and S12 are independent of each other; S13 after S10; S14 and S15 after S13; S16 after
S10–S12 and the two launch tasks. The amended [S17](#s17) follows verification and a ready preview.

## Requirement-to-test traceability

| Requirement | Tests | Slice |
|---|---|---|
| R01 | T01, T02 | S1 |
| R02 | T03, T04 | S1 |
| R03 | T05, T06 | S1 |
| R04 | T07, T08 | S1 |
| R05 | T09, T10 | S3 |
| R06 | T11, T12, T45, T46 | S6 |
| R07 | T13, T14, T43, T44 | S4 |
| R08 | T15, T16 | S5 |
| R09 | T17, T18 | S9 |
| R10 | T19, T20 | S9 (native evidence in S3b) |
| R11 | T21, T22 | S4 |
| R12 | T23, T24 | S1 |
| R13 | T25, T26 | S7 |
| R14 | T27, T28 | S8 |
| R15 | T29, T30 | S8 |
| R16 | T31, T32, T37, T38 | S3 (held surfaces: S3b) |
| R17 | T33, T34 | S5 |
| R18 | T35, T36, T47 | S7, S11 |
| R19 | T39, T40 | S2 |
| R20 | T37, T38 | S3 |
| R21 | T41, T42 | S6 |
| R22 | T47, T48 | S10, S11 |
| R23 | T49 | S12 |

S10–S15 also apply rows above to the records and to child requests: R03, R06 and R12 in S10, R18 (with T47) in S11,
R04 in S12, R05–R07, R19 and R20 in S13, R05, R08 and R16 in S14, and R16, R20 and R21 in S15. Each task names its tests.

Implementation tests prove the contract; they do not pass G2–G7. Integration verification must exercise complete
request → decision → native settings → artifact → acceptance → outcome flows.

## Gates and activation

| Gate | Evidence | Owner of the evidence | Until it passes |
|---|---|---|---|
| G1 Technical eligibility | S1–S8 acceptance plus v2/v2.1 native qualification per surface | Router owner | Surface unavailable |
| G2 Evaluation adequacy | [D5](../research/router-d5-protocol.md) blinded correct/flawed pairs, false acceptance/rejection, every label proven by running it | A frozen test oracle, named by the operator on 2026-11-04 | No weaker-worker or cascade qualification |
| G3 Admission/data | Current gate; objective outcomes on dispatched trials: final-head required check, independent acceptance reruns, and a completed 14-day linked-defect window ([contract](../research/dispatched-refusal-evidence.md#evidence-contract-2026-11-04-objective-outcomes)); role qualification | Gate maintainer and operator | No gate-derived promotion; unobserved dispatched rows stay unknown |
| G4 Product benefit | D4/D7 then E3/E4 on held-out work, full costs, as dispatched trials judged by objective outcomes under the G3 evidence contract | Router owner under a separate grant | Fixed execution |
| G5 Recovery | E5 plus G1–G4 | Router owner | Only a scoped activation grant permits a retry after verified implementation failure |
| G6 Child coverage | E6 parent-level quality and graph correctness through the selected boundary | Router owner | Child routing not declared complete |
| G7 Continuing validity | Drift monitoring and defect observation (S8) | Router owner | Affected routes quarantined |

A gate passes when the operator records it: `orbit router gate record <G1..G7> pass|fail|inconclusive --evidence <ref>
--expires <date> [--surface <s>]` appends to the private `.orbit/router/gates.jsonl` in the main checkout, and refuses
inside an agent session. The evidence owner above supplies the evidence; only the operator states the verdict. To
withdraw a record, record `fail` or `inconclusive` for that gate: the later record replaces it and history stays.
Automatic selection checks the effective G1–G4 records. A recovery launch also checks G5 for the predecessor's
harness. See [Gate records](../ROUTER.md#gate-records).

**Operator exceptions (2026-11-05).** For G2, G3 and G4 the operator may record an exception instead of a pass: scoped to
a surface, expiring, with a reference, and always shown as `excepted` ([S11](#s11)). G1 always needs a pass.
Practical activation supplies the scoped G5 exception separately. The operator records a G2–G4 exception with `orbit router gate except <G2|G3|G4>
--reference <ref> --expires <date> --surface <s>`.

### Operator decision recorded 2026-11-05

"I dont want to do any experiments, I want to trust my gut and then see what happens after we implement."

- A second D5/E1 run, D4, D7, E2–E7 and the G3 and G4 trials are not run. [D5's fail](../research/router-d5-results.md)
  stays as evidence and no longer blocks this work; [T-MW2B00DOWRNF](../../backlog/t-mw2b00dowrnf.md) still triages its
  findings for the real defects among them.
- The baseline's [amendment](../superpowers/specs/2026-11-02-model-routing-design.md#amendments) records what changes: activation by operator exception, qualification by
  operator grant, a rules predictor, and evidence from use in place of E3, E4 and E6. S10–S17 build it.
- The G2 and G4 values under "Operator decisions recorded 2026-11-03" stay on record for a trial the operator may
  reopen. They no longer gate activation.
- G4 and G6 verdicts are the operator's, from the launch log, `orbit router report` and the ledger. Until the operator
  records one, G4 is at most `excepted` and child routing is not declared complete.

### Operator decisions recorded 2026-11-03 (G2, G4)

The operator approved these values. They are attached to their gates and are not built into the code. Each still
needs a grant before it runs.

- **G2 evaluator qualification (D5/E1), revised 2026-11-04.** [The protocol](../research/router-d5-protocol.md) holds
  the detail and the grant.
  - The acceptance owner is a frozen test oracle, not a person: the operator chose not to have their own judgment
    relied on to assess code. This departs from the design baseline's human requirements owner.
  - The set is 44 artifacts: four pairs for each flaw class (omitted acceptance criterion, misleading green tests,
    hidden regression, wrong child summary, stale dependency release), plus four known-good controls.
  - Tolerances: none of the 20 flaws accepted; at most 6 of the 24 clean artifacts rejected, including at most one of
    the four controls. These replace the severity-based limits recorded on 2026-11-03.
  - [Result, 2026-11-04: fail](../research/router-d5-results.md). One flaw of 20 was accepted, so weaker-worker and
    cascade designs stay no-go. A later run needs a new grant and new cases.
  - G3 and G4 use objective outcomes; optional operator reviews are reported separately
    ([T-MW1GHXV4PHD3](../../backlog/t-mw1ghxv4phd3.md)).
- **G4 product benefit (D4/D7, then E3/E4).** The trials are dispatched and judged by objective outcomes. Acceptance requires the final-head
  required check, independent reruns of every acceptance check, and the completed 14-day defect window. A failed check
  or an in-window linked defect refuses a unit; missing evidence stays unknown. Reports must state that green checks
  can miss the wrong problem, incomplete requirements, shared test blind spots, and unlinked or late defects.
  Operator reviews are optional and separate. The margins below are unchanged; any actual review minutes still count.
  - Quality margin (non-inferiority): routed first-pass acceptance no more than 5 percentage points below fixed, and
    no increase in high-severity defects observed within 14 days of landing.
  - Meaningful gain: at least 20% lower full cost (tokens or dollars plus operator review minutes) at that quality,
    or at least 15% shorter cycle time.
  - Statistical method: routed and fixed paired on the same held-out tasks, with at least 20 pairs per surface, and
    a one-sided 90% bootstrap interval on the difference. An interval that crosses the margin is inconclusive, and
    fixed stays.

The original rollout order was `fixed` → `shadow` → `automatic`. Under the [practical amendment](#practical-activation-amendment-2026-11-09),
`shadow` is optional and still records disagreement and cost while executing fixed. Budgets, quality margins,
observation windows and statistical methods stay attached to their
gates as explicit operator decisions ([prerequisites](../superpowers/specs/2026-11-02-model-routing-design.md#prerequisites-and-decisions-still-needed));
they never become implementation defaults. D4, D5 and D7 protocols are prepared in the
[probe protocol](../research/model-routing-probes.md#later-d4-d5-and-d7-protocols--prepared-not-executed) and
need their own grants.

## Conditional pivots

- Fixed or simple rules match routing after full costs: keep them; the slices still deliver evidence, override
  and holds.
- A held surface fails requalification: it stays unsupported for automatic routing, and Codex child work uses
  read-only managed workers or fixed execution. Narrowing the child requirement needs an operator decision.
- A client build changes: S8 invalidates the affected qualification; re-run the `fixture-client` inventories
  first, then a bounded native protocol.
- Codex gains a fail-closed interception: re-open native Codex children through a new protocol; the managed path
  stays the fallback.
- Use shows a non-negotiable failure, or outcomes worse than fixed: set `fixed`, withdraw the exception or the grant,
  and reopen the skipped comparison for that surface if the operator wants one.
