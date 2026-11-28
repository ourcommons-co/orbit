# Morse: a dedicated conversation and a usable operator surface

[Documentation index](../README.md) · [Shipped Morse behavior](../MORSE.md)

Status: implementation authorized on 2026-11-16 after adversarial review.
The original specification below is retained as the design record; the
[implementation checklist and amendments](../plans/morse-operator-surface.md) govern implementation.
[The Socrates review](egm-morse.socrates-claude.md) records the readiness findings.
This document implements the approved documentation plan. It does not ship the panel, chat, guidance,
background service or comprehension adapter described below. Existing behavior was checked against Orbit
commit `aed2c48cd6f15d511b5c86d3e1ae3789b8f4c18f`; section 6 records six source-based assessments
and distinguishes observations from proposed changes. No model trial or independent review was run.

## 1. Outcome and boundaries

**Make Morse the place the operator talks to, sees what is happening, and answers questions—without requiring command memorization or interrupting workers.**

The first release must deliver a useful operator surface alongside the conversation. Visibility, setup, answering and connection status are primary requirements, not later polish.

Operator decisions (2026-11-16):

- Produce the detailed specification and plan first.
- Provide a dedicated Morse conversation.
- Reuse existing Orbit machinery and applicable EGM components.
- Do not mint tasks, run or propose experiments, change runtime code, push, or open a PR during this design work.

The reported installation—Morse running in observe mode with grant revision 1—is operational context, not a request to change that running host. The documentation changes stay on a dedicated research branch in the dev copy; the existing research worktree and running host are left untouched.

Preserve the underlying architecture: one question queue, durable decisions, host-enforced grants, asynchronous communication and delivery at supported worker boundaries.

## 2. The everyday experience

### One Morse destination in Ops

Add a **Morse** destination to Ops. Bare `orbit morse` opens the same terminal panel; existing subcommands remain available for integrations and troubleshooting.

The panel has four sections:

| Section | Purpose |
|---|---|
| **Needs you** | See questions, suggestions, reasons and blocked work; answer directly |
| **Talk to Morse** | Discuss the project, develop specifications and record guidance |
| **Activity** | Follow what Morse is doing and why |
| **Sessions** | See connected workers and what Morse can do with each |

Keep **FOR YOU** as the cross-project attention inbox. Its Morse rows open the same question detail and answer interaction. These are two views of one queue, not separate stores.

Use Orbit’s existing terminal design: shared colors, keyboard navigation, selection controls, narrow-terminal layouts and `NO_COLOR` support. Red means operator input is required; failures alone use amber. Technical identifiers and protocol fields belong under **Details**.

Illustrative default view:

```text
Morse · Running · Suggestions only
2 connected sessions · 1 question needs you
3 of 20 reasoning turns used this hour

Needs you
  Claude · T-ABCD · waiting for you 4 min
  Which parser should the importer use?
  Morse suggests yaml because the task specifies YAML configuration.

Talk to Morse
Activity
Sessions

Enter Open     Start/Stop Morse     Settings
```

Dollar figures must distinguish provider-reported estimates from actual billing and show unknown usage honestly.

### A visible host and readable activity

`orbit morse run` immediately prints a startup acknowledgment containing project, generation, effective stage and grant revision. It then shows meaningful changes, rather than raw tick outcomes or repeated idle messages.

The normal panel uses plain language:

- “Morse is ready. New sessions will connect automatically.”
- “Claude working on T-ABCD asked which parser to use.”
- “Morse is considering the question.”
- “Morse suggests yaml because …”
- “This needs your decision.”
- “Your answer is saved; waiting for the worker to collect it.”
- “The worker received your answer.”
- “Morse has reached its reasoning limit. You can still answer questions.”

Show completed recommendations and their recorded rationale, not hidden reasoning.

Build activity from journal events and durable operational state. Add bounded turn-start/finish records where necessary to distinguish queued work from active reasoning. Rendering, refresh and status checks must not invoke a model.

Preserve scroll position while reading history. New activity produces an unobtrusive indicator instead of moving the operator’s selection. Retain unresolved questions when the host stops or its connection fails.

A journal’s “running” field alone is insufficient health evidence: distinguish **Running**, **Starting**, **Stopped**, **Unresponsive** and **Status unavailable**, using owned-process identity and host progress.

### Answer without copying identifiers

Selecting a question opens its full wording, asker, task, wait time, blocked operation and Morse’s suggestion with rationale.

- Single-choice questions use a keyboard picker.
- A valid, current Morse suggestion is preselected, visibly labeled as a suggestion.
- Multi-select questions use checkboxes.
- Free-text questions use an editable answer field.
- Multiple items are collected into one reviewed submission.
- **Answer**, **Leave waiting** and **Close without answering** are explicit actions.

Opening the question never submits an answer. Enter confirms the visible selection; the operator need not type an option label or UUID.

Before submission, recheck the question revision and current options. If another surface answered it or the question changed, refresh the view and explain the change. Do not silently apply an answer to a different revision.

After submission, distinguish **Saved**, **Waiting for worker**, **Received**, and **Could not confirm receipt**. “Answered” must not imply the worker has already acted.

The existing `respond` path already supports accepting a recommendation with Enter. Replace its text-entry presentation with the shared picker; reuse broker decisions and receipts.

### Setup and start/stop

Expose one primary action: **Start Morse for this project**.

For first-time setup, show one concise setup sheet with:

- **Suggestions only** as the default behavior.
- Current reasoning limits, initially 20 turns per hour and $10 per day.
- A statement that Morse cannot approve permissions.
- An expandable authority/settings section.

Accepting that sheet authorizes the displayed configuration and grant together. The operator should not separately edit JSON, create a grant and launch a terminal.

Use the existing project configuration writer and grant functions behind this action. Preserve unrelated configuration, honor repository restrictions, and perform no direct file-edit workaround when the supported configuration path refuses. Make setup restartable: configuration saved, grant recorded and host started are explicit steps; a startup failure leaves an honest stopped state with a retry action.

Run the host as an Orbit-owned background process using existing process-management conventions. Starting twice must attach to/report the same host, not create a competing generation. The operator need not keep a terminal open. The panel can observe an already-running foreground host without replacing it.

**Stop Morse** stops coordinator decisions and new launches, returns waiting questions to the operator, and preserves workers and records. Closing the panel does not stop Morse. Restart uses the existing grant; it does not silently renew an expired or revoked grant.

Observe mode must remain suggestions-only. Advancing to answering or scheduling is a deliberate settings change with the changed authority shown.

### Connection and capability visibility

The Sessions section combines enrolled-session records with existing session discovery, without treating discovery as enrollment.

Show independent facts:

- **Connected to Morse**
- **Can ask and collect answers**
- **Can receive messages at turn boundaries**
- **Direct interactive answering unavailable**
- **Not connected—started before Morse was enabled**
- **Connection status unknown**

“Connected” must not imply that a provider’s interactive answer adapter is qualified.

For older sessions, show the supported recovery: start a new session, or use an explicitly supported connection mechanism. Do not inject credentials, restart workers or claim retroactive enrollment. New-session acknowledgment should plainly state connection success or failure.

## 3. Conversation, guidance and EGM reuse

### A dedicated conversation over durable records

The proposed `orbit morse chat` command is a direct entry point to **Talk to Morse**. It is not a shipped verb at the inspected revision.

Discussions are named and resumable through Orbit-held records. They never attach to a worker’s provider session. Each inference is bounded; the transcript and compact discussion summary provide continuity, while approved decisions and guidance remain separate authoritative records.

The conversation can:

- Explain status and existing decisions.
- Develop a specification.
- Propose or record standing guidance.
- Open and answer a particular pending question.

Ordinary discussion is not automatically execution authorization. Explicit operator actions use existing host operations; ambiguous requests produce a visible interpretation before applying anything. The model cannot attribute its own proposal to the operator.

A human-facing “elephant” therefore exists continuously as a durable project conversation, while reasoning remains bounded and recoverable.

### Standing guidance

Support guidance through the conversation and a **Guidance** settings view. Retain advanced command equivalents:

- `orbit morse note "<text>" [--task <id>] [--until <time>]`
- `orbit morse notes [--all]`
- `orbit morse note withdraw <id> --reason "<reason>"`

Records contain identity, operator provenance, scope, text, creation time, optional expiry and explicit supersession/withdrawal.

Defaults and safeguards:

- Project scope; active until withdrawn unless an expiry is supplied.
- All applicable active guidance reaches later reasoning turns.
- Maximum 4,000 characters of applicable guidance within the existing 24,000-character reasoning-data budget.
- Additions exceeding that budget require consolidation; active guidance is never silently omitted.
- Contradictory notes are surfaced; explicit replacement identifies what is superseded.
- Guidance cannot widen the grant, approve permissions or weaken repository rules.
- Guidance revisions invalidate affected pending proposals and repeated-answer reuse.
- Active guidance survives compaction independently of resolved-question retention.

Recording guidance does not broadcast an instruction to running workers. Explicit corrections use existing revision and delivery mechanisms.

### EGM and quality review

EGM’s goldfish review specifications; they do not execute tasks. Keep that distinction visible in documentation and interfaces. [Google’s article](https://opensource.googleblog.com/2026/10/introducing-elephant-goldfish-model-plugin.html).

Reuse:

- EGM’s comprehension persona and relevant design/readiness rubrics.
- Socrates’ structured read-only review boundary.
- Orbit’s task templates, typed specification block and readiness checks.
- Existing quality-gate work: **RS-MW1GTSV1HZL1** and **EN-MW1GTUWDR4DW**.

Provide two explicitly named modes:

1. **Document comprehension:** document alone, matching EGM stage 6.
2. **Linked-context readiness:** document plus an explicit evidence manifest.

Each review returns a paraphrase, findings and source locations, with a receipt identifying artifact revision, rubric, context and provider configuration. The author compares the paraphrase with recorded intent. Failed or stale reviews cannot count as successful reviews.

Use an eligible substantive-review model through Router. Comprehension findings remain advisory until integrated into the existing versioned quality-gate contract.

The complete EGM plugin is an optional human-led authoring tool. It is not a drop-in Socrates profile: EGM needs agents and resources beyond skills, while Socrates deliberately restricts profile contents. Automated integration uses a thin adapter with pinned upstream content and Apache-2.0 attribution. [EGM packaging and limits](https://github.com/google/elephant-goldfish-model/blob/main/docs/harnesses.md).

## 4. Internal contracts, evidence and compatibility

### Reuse the presentation boundary

Extend the existing attention projection into a shared operator-facing view model. Use it for the Morse panel, FOR YOU, human-readable CLI output and activity.

Primary integration points:

- `ops/morse.mjs`: startup output, status and response interaction.
- `ops/for_you.mjs`: queue rows, previews and question navigation.
- `lib/morse/attention.mjs`: shared projection of durable state.

Preserve stable identifiers internally and existing machine-readable output. Human labels must not become protocol values. Default views hide class, authority, generation, revision and delivery enums; Details and JSON retain them.

The question picker must hold the revision it displayed. Background refresh cannot silently change a selected answer.

### Isolation and bounded context

Keep separate profiles for:

- Tool-free Morse reasoning.
- Document-only comprehension.
- Linked-context readiness.
- Repository-aware Socrates critique.

Reuse map-distillation isolation mechanisms where applicable. Do not describe Socrates as zero-context: its prompt deliberately allows repository instructions and source inspection.

Claude’s documented `--bare` mode excludes ambient components but does not use subscription login. Do not silently change billing to obtain stronger isolation. Unsupported instruction exclusion must remain explicitly unsupported. [Claude programmatic mode](https://code.claude.com/docs/en/headless).

Assemble valid context sections rather than clipping an entire serialized payload. Preserve mandatory question and authority data. Order stable instructions, grant and guidance before changing task/question evidence, using deterministic serialization.

Retain usage and cache counters when available. Do not add cache keepalives, padding, forced TTL changes or unbounded resume. Historical Orbit caching evidence does not establish savings for Morse.

### Router evidence

Project Morse reasoning episodes into existing Router reporting with stable identifiers and idempotent export:

- Question class and artifact identity.
- Executed model/configuration and context revisions.
- Proposal, validation, escalation and operator decision.
- Delivery receipts and later outcome evidence.
- Full available cost, token and latency information.

Preserve evidence before journal compaction removes settled questions.

An override is disagreement evidence; delivery is not correctness; silence is not approval. Keep unknown labels and costs unknown. Do not require operators to grade every answer.

No automatic model promotion or invented sample-count threshold is included. Existing Router qualification, acceptance-owner and explicit-exception mechanisms remain authoritative.

### Lifecycle compatibility

Read existing journal records and preserve their meaning. New records need explicit version handling; old readers must fail clearly rather than ignore guidance or decisions.

Keep legacy CLI verbs for scripts. New UI controls delegate to the same validated operations. Do not create another scheduler, grant store, question queue or model router.

Programs remain retired for new work. Morse uses dispatch, drain and BATCH through their existing admission rules. SEEDLING retains exploratory design and approved splitting; enrollment alone grants no recursive spawning authority.

## 5. Delivery order, acceptance and evidence

### Ranked implementation sequence

| Priority | Deliverable | Relative effort |
|---|---|---|
| 1 | Shared plain-language view model, immediate startup acknowledgment and readable activity | Small–medium |
| 2 | Morse Ops destination, shared answer picker and session capability display | Medium |
| 3 | Unified setup/start/stop and background-host lifecycle | Medium |
| 4 | Standing guidance, bounded conversation state and dedicated conversation | Medium–large |
| 5 | EGM-informed comprehension adapter within existing quality-gate work | Medium |
| 6 | Router evidence projection and cache-friendly context refinements | Medium |

This sequence makes the existing host useful before adding more model behavior.

Presentation, setup, queue navigation, session visibility and activity rendering require no inference. Conversational requests and selected reviews add bounded turns. Preserve existing grant limits and show when conversation usage consumes them.

### Acceptance scenarios

Future implementation tests must cover:

- Immediate startup output, including an empty queue and zero enrolled sessions.
- Plain-language states for reasoning, suggestions, operator handoff and receipt.
- Answering every supported question shape without entering a UUID.
- Recommendation preselection without automatic submission.
- Concurrent answers, stale revisions and changed options.
- Stable selection and readable layouts while activity updates.
- Background startup, duplicate start, failed start, stale process identity and restart.
- Closing the panel without stopping Morse; stopping Morse without killing workers.
- Existing grants retained; expired/revoked grants never silently renewed.
- Enrollment distinguished from discovery and from answering capability.
- Guidance expiry, withdrawal, contradiction, budget limits and reuse invalidation.
- Conversation restart without losing authoritative decisions.
- Explicit context/isolation receipts and unknown provider usage.
- Evidence export across compaction and retries.
- Narrow terminals, keyboard-only use and `NO_COLOR`.
- Old CLI/JSON consumers and existing journals remain supported.

These are implementation acceptance checks, not proposed model trials.

### Design and source record

The approved plan's source ledger is retained below. Repository links identify the underlying records; the project-map codes and book references are carried from the plan, not freshly retrieved book evidence:

- `PHF63E4A917830B5882FB2-S1-TYPED_MESSAGES_NOT_CHAT` — [program brainstorm](program-brainstorm.md).
- `PH0391EAF2C003E30DBD1D-S1-FOUR_POINT_IN_TIME_SEATS` — [orchestrator legibility](orchestrator-legibility.md).
- `PHB1D64C685F85376B8B6B-S1-DEFER_PREFIX_ORDER_EDIT` — [prefix stability](prefix-stability-follow-up.md).
- `PH605E868EA6AB00C378B5-S1-EVAL_SEPARATE_SCORING_MODULE` — [archived task NF-MV3HDH7EKTWV](../../backlog/archive/nf-mv3hdh7ektwv.md).
- `PH3A6E419263E7FBE3A418-S1-OPERATOR_DECISIONS_DATED_IN_PLAN` — [archived task BF-MVEL4ZMG9VV5](../../backlog/archive/bf-mvel4zmg9vv5.md).
- `PH805BE61D7A42AE9C4324-S1-UNBLOCK_WRITES_TASK_BODIES_ONLY` — [archived task T-MUV5RY7D8T3N](../../backlog/archive/t-muv5ry7d8t3n.md).
- `PLEP-05A-EVIDENCE_BY_EVALUATION_MOMENT` — *Practical LLM Evaluation for Production Systems*, Table 5.1.
- `SAHP-11-ORCHESTRATOR_PER_WORKFLOW` — *Software Architecture: The Hard Parts*, chapter 11; architectural guidance, not Orbit policy.
- `DAI-06A-MULTIAGENT_ABSTRACT_UNTIL_FAILURE` — *Designing AI Interfaces*, chapter 6; supports simple normal views with actionable failure details.

The visual reference is Orbit’s existing Ops design system and `docs/STYLE.md`; the interaction requirements come from the operator’s six usability findings. Historical program-only restrictions are not generalized to the newly authorized Morse conversation.

This consolidation and its documentation-index entry are the current deliverable. The ranked runtime sequence
above is future work, subject to the operator's review. No tasks are minted, experiments proposed or run,
runtime code changed, or PR published by this documentation change. Validation uses the repository-prescribed
affected checks; no local `npm test` run supplies suite-green evidence.

## 6. Six research assessments

These assessments consolidate the approved plan's six concerns against inspected sources. Separate assessment
drafts were not supplied with the plan or found in the dedicated research worktree. These are source-based
analyses, not recovered transcripts, independent reviewer verdicts or evidence that the proposed features work.

### 6.1 EGM reuse and the quality boundary

**Finding:** EGM supplies useful review roles; Orbit already owns task authoring, execution admission and
review infrastructure. Reusing selected review material avoids introducing another execution workflow.

Google's [EGM introduction](https://opensource.googleblog.com/2026/10/introducing-elephant-goldfish-model-plugin.html)
describes a context-bearing author and fresh reviewers of design documents. The inspected
[comprehension persona](https://github.com/google/elephant-goldfish-model/blob/72d06f52a2482885d9a64bd24b291c6e8628942c/agents/comprehension.md)
requires the reader to paraphrase the proposal and its account of the existing system before listing clarity gaps.
That gives the author a concrete interpretation to compare with intent, beyond a list of undefined terms.
The [design critic](https://github.com/google/elephant-goldfish-model/blob/72d06f52a2482885d9a64bd24b291c6e8628942c/agents/design_critic.md)
examines assumptions and architectural risks; the
[readiness persona](https://github.com/google/elephant-goldfish-model/blob/72d06f52a2482885d9a64bd24b291c6e8628942c/agents/implementation_readiness.md)
checks whether the document gives an implementer actionable instructions. These are read-only reviewers,
not workers dispatched to execute the plan. Upstream identity for this inspection is
`72d06f52a2482885d9a64bd24b291c6e8628942c`; this is a source pin, not an installed integration.

The [harness packaging guidance](https://github.com/google/elephant-goldfish-model/blob/main/docs/harnesses.md)
requires the whole plugin because skills read personas and document standards outside `skills/`.
[Socrates](../SOCRATES.md) deliberately validates skills-only profile plugins and disables hooks. Installing
the whole EGM bundle as a Socrates profile would cross that boundary. The proposed automated adapter instead
copies only the selected, pinned rubric/persona material into its controlled input, with upstream attribution,
the [Apache-2.0 license](https://github.com/google/elephant-goldfish-model/blob/72d06f52a2482885d9a64bd24b291c6e8628942c/LICENSE)
and a record of local adaptations. No upstream content is vendored by this document.

| Proposed review | Material supplied | Meaning of success |
| --- | --- | --- |
| Document comprehension | Exact artifact revision and comprehension rubric; no conversation or linked documents | A valid paraphrase and findings were returned for that revision; the author still compares them with intent |
| Linked-context readiness | Artifact, rubric and an explicit manifest of evidence snapshots | Findings account for the named context; no claim of document-only comprehension |
| Existing Socrates critique | Repository instructions and permitted source inspection, plus profile | Repository-aware critique under its existing read-only boundary |

An evidence manifest identifies each source, revision or content hash, permitted scope and retrieval status.
Unavailable evidence is reported; it is not silently replaced with current repository contents. A review receipt
records review mode, artifact hash, rubric revision, manifest hash (or explicitly none), executed provider/model
configuration, isolation mechanism, start/finish, result validity, usage and cost availability. A timeout,
malformed reply, changed artifact or unsupported isolation cannot produce a successful receipt. A document-only
review may flag an unexplained reference, but must not follow it and then claim the document stood alone.

**Recommendation:** add the thin adapter behind Router's substantive-review eligibility and retain advisory
findings until the versioned quality contract incorporates them. Existing
[RS-MW1GTSV1HZL1](../../backlog/rs-mw1gtsv1hzl1.md) owns that contract and
[EN-MW1GTUWDR4DW](../../backlog/en-mw1gtuwdr4dw.md) owns implementation. Both are TODO at the inspected revision.
Their distinction between capture, applicable gates, verification and dispatch readiness remains intact.
Neither a good paraphrase nor a generic model score proves task readiness or execution authority. Use
[Orbit's templates](../TEMPLATES.md) and typed specification requirements instead of defining a second task format.
Upstream's preference for exhaustive instructions does not remove Orbit builders' discretion over routine choices.

**Evidence limit:** no EGM review was run on Orbit artifacts. Source inspection establishes compatibility
constraints and candidate review behavior, not review effectiveness. No new model trial is proposed here.

### 6.2 Dedicated conversation, standing guidance and authority

**Finding:** the durable coordinator can provide conversational continuity without keeping an unbounded
provider session alive or attaching to a worker. This is a proposed capability: the inspected
[CLI](../../ops/morse.mjs) has neither `chat` nor `note` verbs.

[Morse's broker](../../lib/morse/broker.mjs) already distinguishes operator decisions, model proposals,
session messages, revisions and delivery receipts. The conversation should reference those records, not
become another decision store. The historical [program brainstorm](program-brainstorm.md) requires typed
coordination messages and [orchestrator legibility](orchestrator-legibility.md) describes point-in-time
program roles. Those constraints apply to their program workflows; they do not prohibit the newly approved
human-facing Morse conversation. Programs remain retired for new work ([retirement decision](drain-vs-program.md)).

Proposed discussion records carry an identity, title, ordered speaker-attributed turns, compact summary revision
and references to authoritative decisions and guidance. A restart reloads these records, then makes a bounded
inference with selected history. Summary text is fallible conversational context; it cannot recreate, replace
or silently modify an operator decision. Interrupted turns remain visibly incomplete and cannot imply an
action succeeded. Each conversational inference consumes the same visible reasoning allowance as coordinator
turns; rendering and resuming the transcript consume none.

The action boundary is explicit: ordinary text can draft a specification or suggest guidance; an operator action
records the exact guidance or answers the selected pending question through validated host operations. If the
requested action is ambiguous, show the interpretation and obtain the operator's choice before writing it.
A model reply cannot stamp itself as operator-authored. Discussing a worker does not send it a message.

Guidance records have stable IDs and revisions, operator provenance, project/task scope, text, creation and
optional expiry times, plus explicit withdrawal or supersession with reasons. Applicability is evaluated for
each turn at its start and rechecked before applying a result. Project notes apply to every task; task notes
apply only to that task. No implicit priority between conflicting notes authorizes choosing one silently:
surface the conflict and require an explicit replacement or clarification. This does not promise perfect
automatic semantic contradiction detection.

The 4,000-character cap covers all applicable active guidance within the 24,000-character reasoning-data budget.
Check additions and replacements against project guidance plus each affected task's notes; count the complete
serialized guidance section, including record metadata. Refuse additions that do not fit and explain which
notes need consolidation. A consolidation is an operator-approved replacement naming superseded records,
not an invisible model summary. Keep old records for provenance. Expiry, withdrawal and supersession change
the effective guidance revision, invalidate affected pending proposals and prevent reuse of answers made
under different guidance. An already-applied answer remains historical; correction uses the existing revision
and delivery path rather than rewriting that history. Active guidance survives resolved-question pruning.

**Recommendation:** build guidance and discussion persistence together, after the usable operator surface.
Keep grant checks outside the model, and ensure instruction text cannot widen authority, approve permissions,
weaken repository rules or grant recursive spawning. SEEDLING's exploratory and approved splitting behavior
continues through its existing rules; enrollment creates no additional authority.

**Evidence limit:** durable discussion schemas, guidance migration and contradiction presentation are proposed,
not capabilities of today's journal. This document records product requirements, not a completed schema migration.

### 6.3 Operator visibility, answering and session capabilities

**Finding:** the journal already provides the durable input for a useful UI, but current human output exposes
protocol details and does not show enough lifecycle evidence. The first useful release needs no additional
model behavior for its presentation.

[attentionOf/readAttention](../../lib/morse/attention.mjs) project unresolved questions, transfers, failures
and unreadable-state errors for FOR YOU. [questionRow, printStatus and respond](../../ops/morse.mjs) supply
another presentation path. Extend the shared projection to preserve item shapes, options and revisions, then
let both surfaces consume it. At present attention rows omit `multiSelect`, and their recommendation is the
latest proposal rather than an explicitly checked current suggestion. These need attention before picker reuse.

The existing `respond` supports Enter to accept a suggested answer, but asks through line input. It eventually
calls `decide` without a displayed revision. In the broker, `expectedRevision` is checked in the Morse decision
branch; simply passing it from the operator form would not yet enforce operator concurrency. The future
operator submission must validate the displayed revision, options and decision state atomically under the
broker transaction. A read just before the write is insufficient. Reject stale submission with refreshed detail;
do not turn a concurrent answer into a silent correction. Deliberate correction remains available as its own
reviewed action. Close without answering needs the same stale-view protection.

| Evidence in the shared projection | Human presentation |
| --- | --- |
| Question queued, no active turn | Waiting for Morse, or waiting for you when operator-owned |
| Bounded turn-start without finish, within its deadline | Morse is considering the question |
| Current validated proposal | Morse suggests the answer, with recorded rationale |
| Escalation or exhausted reasoning allowance | This needs your decision; answering remains available |
| Durable decision, receipt not yet observed | Saved; waiting for worker |
| Adapter receipt showing collection/application | Received; Details identify what the adapter actually confirmed |
| Failed or uncertain delivery | Could not confirm receipt, with the recorded reason and available recovery |

Do not infer that a task is complete or an answer correct from a delivery receipt. Keep received/settled events
visible in Activity even when the unresolved queue removes their rows. The view model should retain stable
question/event identities, input-needed state, plain labels and separate technical Details. Preserve selection
by identity and history position while refreshing; append an activity indicator rather than scrolling.

New startup output precedes the first tick/model call and includes project, generation, effective stage and
grant revision, including zero sessions and an empty queue. Journal events plus bounded start/finish records
distinguish activity from waiting. A crash leaves an incomplete turn, not an invented completion. Retain existing
JSON shapes and keep new human banners out of machine-readable streams.

Session discovery is useful evidence of a worker's existence; enrollment and qualified capabilities are separate.
Join discovered workers to enrollment records only through established identity, not a tab label or PID guess.
Display unknown association honestly. The existing
[capability registry and provider boundaries](../MORSE.md#harness-capabilities) determine asking, collecting,
boundary notices and direct interactive answers independently. Historical or missing qualification never
becomes supported because the worker is connected. Show the start-new-session recovery for old unenrolled
workers; do not inject credentials or restart them. Enrollment acknowledgments must not expose credential values.

**Recommendation:** prioritize this projection and the shared picker, using [Ops style](../STYLE.md) and
existing [FOR YOU integration](../../ops/for_you.mjs). Full wording and actions must remain reachable by keyboard
when narrow layouts move detail below the list. Red is reserved for input; failure uses amber. Text labels and
selection markers carry meaning under `NO_COLOR`.

**Evidence limit:** source inspection identifies gaps; it is not a live terminal usability check or provider
adapter qualification. The future acceptance scenarios in section 5 cover those boundaries.

### 6.4 Setup, host ownership and lifecycle

**Finding:** existing grants and host operations can support a single setup action, but recorded host state
cannot yet establish health. [startHost](../../lib/morse/host.mjs) rejects another live PID and increments
generation; the reduced host record has no owned-process birth identity or progress heartbeat. PID liveness
alone is vulnerable to reuse, while a stalled process can remain alive.

| Proposed panel state | Required evidence |
| --- | --- |
| Starting | Owned launch has begun; readiness is not yet acknowledged |
| Running | Matching owned-process identity and recent host progress, accounting for a bounded in-flight turn |
| Stopped | Durable stop, or confirmed exit with no live owned host |
| Unresponsive | Matching process exists but progress/deadline evidence is overdue |
| Status unavailable | State or process evidence cannot be read reliably; never an empty healthy view |

Record process identity and readiness in the host lifecycle, with progress distinguishable from a long but
bounded reasoning call. Define freshness against the configured tick interval and active-turn deadline so an
allowed reasoning turn does not look hung. Starting twice must serialize through ownership acquisition:
attach to/report the existing host, including a foreground one, instead of replacing its generation. Never
signal a PID whose owned identity cannot be confirmed. Closing the panel only closes its observation session.

Setup is a resumable sequence: display configuration and grant together, save configuration through the
[supported config path](../CONFIG.md), record the displayed grant through existing functions, then start and
await host readiness. Preserve unrelated config and report the exact failing step. A failed launch leaves
configuration/grant progress visible with Stopped and Retry; retry does not issue another grant. If the config
writer refuses under repository rules, report that refusal without a direct-file fallback. Existing grants
are reused; an expired or revoked grant requires an explicit authority decision, not a restart side effect.

[DEFAULT_LIMITS](../../lib/morse/grant.mjs) already provides 20 reasoning turns per hour and $10 per day.
The first setup sheet uses Suggestions only and explains that permissions remain the operator's. Show both
effective stage and any broader recorded grant in expanded settings; stage changes that activate answering
or scheduling display the changed authority and require a deliberate action. A grant alone never enables
those stages. Cost-limit presentation must distinguish reported estimates and missing accounting from billing.

The existing stop operation records the stop and escalates waiting questions without killing workers.
The background-host wrapper must preserve that behavior, fencing results that return after stop or a new
generation. Shutdown may terminate only the verified coordinator process it owns. Workers, worktrees,
pending questions, transcripts and delivery records survive. No second scheduler or grant store is introduced.

**Recommendation:** reuse Orbit's process ownership conventions and validated config/grant operations behind
the panel. Make host readiness and retry deterministic before connecting conversation inference to it.

**Evidence limit:** the detached launcher, ownership receipt and health projection are future work. The
reported observe-mode installation with grant revision 1 was supplied context, not inspected or changed here.

### 6.5 Isolation, context assembly and caching

**Finding:** tool exclusion and instruction exclusion are different guarantees. The inspected
[reasoning adapter](../../lib/morse/reasoning.mjs) disables tools, MCP, setting sources and session persistence,
but inherits its environment and does not set an isolated working directory. That code alone does not prove
ambient repository instructions are excluded. Socrates intentionally permits repository awareness.

[Claude's programmatic-mode documentation](https://code.claude.com/docs/en/headless#start-faster-with-bare-mode)
states that `--bare` skips ambient components including CLAUDE.md, but does not use subscription login.
Do not silently switch to API billing to obtain isolation. An unsupported instruction-exclusion guarantee
must remain unsupported in the receipt; it cannot be upgraded by a prompt that asks the model to ignore context.
Reuse the empty-directory and environment isolation patterns described for
[map distillation](../DESIGN-MAP.md), while checking the actual provider/version guarantees for each profile.

Keep four explicit profiles: tool-free Morse reasoning, document-only comprehension, linked-context readiness
and repository-aware Socrates critique. Each has its own allowed context and receipt. Excluding tools prevents
tool actions; excluding ambient instructions needs independent evidence. Do not describe all four as zero-context.

`promptFor` currently serializes question, task, grant, decisions and evidence, then clips the string at 24,000
characters. A large task can therefore cut the JSON before authority data. Proposed assembly budgets valid
sections before serialization: stable instructions, grant and applicable guidance precede changing question,
task and evidence sections. Preserve complete mandatory authority/question data and all applicable active
guidance; trim only optional evidence at declared section boundaries, identifying omissions. If mandatory data
does not fit, return a visible context-limit failure and leave the question answerable by the operator.
Use deterministic field ordering and revision/hash references so identical context has stable bytes.

The current `reason` result retains provider cost but defaults missing cost to zero; it drops other available
usage counters. Future records retain input/output, cache-read/write counters and latency where reported, with
explicit unknowns and provenance. Old zero-valued records without provider evidence cannot be reinterpreted
as known-free turns. Retain their raw historical values while marking the accounting certainty unknown.

[Prefix stability research](prefix-stability-follow-up.md) rejected the earlier prefix-order follow-up on its
measured program workload. [Program caching research](program-caching.md) distinguishes serialized prefixes
from file-read order and session history from cache lifetime. These support careful attribution, not a Morse
savings estimate. Stable bounded input is useful for validity and reproducibility regardless of cache hits.

**Recommendation:** repair section assembly and usage fidelity without keepalives, padding, forced TTL changes
or unbounded resume. No cache-efficiency claim or new cache experiment is included in this plan.

**Evidence limit:** provider isolation and cache behavior can change by version and billing mode. The inspected
flags and upstream documentation are evidence for design constraints, not a live qualification of this host.

### 6.6 Router evidence, compaction and compatible delivery

**Finding:** Router already distinguishes execution, outcomes and unknown cost. Morse needs an idempotent
projection into that reporting, not its own promotion policy. See [Router's contract](../ROUTER.md) and
[report implementation](../../lib/router/report.mjs).

Use a stable episode identity rooted in project, artifact/question identity, question revision and reasoning
attempt. Export stages independently: proposal, host validation, escalation, operator decision, delivery and
later outcome evidence. Each stage has its own identity/revision so retries update or deduplicate the same
observation rather than adding another sample. Record actual executed model/configuration and context/grant/
guidance revisions; requested configuration is not proof of execution. Conversations and document reviews
need their own artifact identities rather than fabricated worker tasks or run membership.

An operator override is disagreement evidence. A received answer proves delivery at the adapter's supported
boundary. Neither is an automatic correctness label; a worker's silence supplies no approval. Unknown usage,
cost and outcomes remain unknown. Operators are not required to grade every response. Existing Router
qualification, acceptance-owner and explicit-exception rules govern any later selection change, with no new
automatic promotion or sample-count threshold.

[Journal pruning](../../lib/morse/store.mjs) currently removes settled questions after 30 days, delivered
messages and settled actions after 7 days, and usage after 2 days. A proposed exporter must durably preserve
needed episode evidence before those records become eligible for removal. Record export acknowledgment only
after the destination accepts the stable event; a crash after acceptance can safely repeat it. Compaction must
retain unexported required evidence or a durable export outbox, including later receipts, until acknowledgment.
An export failure is visible operational state, not permission to discard evidence or block human answers.

Current journal readers reject unknown versions and record types. Preserve that fail-clear behavior when adding
guidance, discussions and turn events. New readers must understand existing records with their original meaning;
new semantics need an explicit version/migration boundary so older readers cannot silently ignore them.
Do not rely on optional fields that an old host would skip for authoritative guidance. Downgrade against newer
records should report incompatibility rather than write over them. Replay and compaction must preserve both
operator provenance and decision/delivery separation.

**Recommendation:** implement evidence export with the context/usage refinements, before claiming retention-safe
Router reporting. Use existing dispatch, drain and BATCH admission for authorized launches. Preserve old CLI
verbs and JSON contracts while adding UI controls as clients of the same operations.

**Evidence limit:** no evidence export or migration is implemented here. The retained source ledger explains
design choices; it does not itself qualify a model, a review gate or a journal migration.

## 7. Implementation handoff and documentation validation

The implementation sequence in section 5 is a ranked delivery plan, not minted backlog tasks. Each slice must
preserve the earlier slice's behavior; slices 1–3 make the existing host usable before new conversation/review
model behavior. Guidance-aware context validation is required with slice 4 even though broader context and
Router reporting refinements finish in slice 6. Export preservation must be in place before new records are
compacted away. The EGM slice can remain advisory while the existing quality-gate contract is unfinished.

| Slice | Existing integration points | Required acceptance evidence |
| --- | --- | --- |
| 1. Projection and activity | `lib/morse/attention.mjs`, `ops/morse.mjs`, `lib/morse/host.mjs`, journal reducer | Empty startup acknowledges immediately; queued/active/finished states differ; reads invoke no model; JSON remains compatible |
| 2. Panel, answers, sessions | Ops navigation, `ops/for_you.mjs`, `lib/morse/broker.mjs`, capability and session discovery | Every question shape; suggestion requires submission; atomic stale-view rejection; retained selection; enrollment distinct from capabilities |
| 3. Setup and lifecycle | Supported configuration writer, `lib/morse/grant.mjs`, host ownership and process management | Restartable setup, duplicate start, failed start, stale/reused PID, foreground attach, preserved grant and workers, close versus stop |
| 4. Guidance and discussion | Broker/store/contracts, `lib/morse/reasoning.mjs`, `lib/morse/triage.mjs`, CLI/panel | Restart and compaction continuity; expiry/withdrawal/supersession; budget refusal; reuse invalidation; no model-attributed operator action |
| 5. Comprehension adapter | Socrates review boundary, Router eligibility, existing quality-contract tasks | Two distinct modes; pinned artifact/rubric/manifest; valid isolated output; failures and stale reviews never count as success |
| 6. Context and evidence | Reasoning adapter, journal compaction, Router reporting | Valid bounded context, unknown usage, cache counters, idempotent retry, evidence retained across compaction, old-journal replay and clear old-reader refusal |

Use deterministic provider/process fixtures for implementation acceptance; these checks are not model trials.
Terminal checks must cover narrow and normal widths, keyboard-only use and `NO_COLOR`. The document does not
assert those future acceptance checks have passed. The current change only creates this research record and
links it from the index; repository affected-test selection and local link/whitespace checks validate that
documentation scope. It supplies no suite-green or runtime qualification evidence.
