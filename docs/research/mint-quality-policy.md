# Stratified mint quality and a bounded comparison

Contract version: 1
Baseline selected: drafter characterization and explicit semantic assessment, plus deterministic union of mandatory gates; no Jev dependency.
Spend ceiling (proposed): USD 10 cash, USD 25 API-equivalent consumption, 300 provider requests including retries, pilots, abandoned attempts and subscription requests; stop before any ceiling is exceeded.

RS-MW1GTSV1HZL1, 2026-11-30. **Design only.** Everything under “Proposed contract”, “Proposed rollout” and
“Proposed evaluation” is **proposed**, including field names, configuration and state transitions. The offline
fixtures are an executable policy example, not a production quality verifier or evidence of model accuracy.
EN-MW1GTUWDR4DW implements the baseline. This note authorizes no paid run, grant change or restored service.

## Inspected evidence and integration sites

Inspected at repository revision `2d9fe96867e06987124afe8b56747e1a54e867af`:

| Site | Current observation | Proposed integration |
| --- | --- | --- |
| `plugin/skills/orbit-mint/SKILL.md`, `plugin/lib/autonomy.mjs` (`FOUND_WORK_STEP`) | Authoring uses canonical kind templates, duplicate search, spec and readiness; outside BATCH there is no numeric mint cap. BATCH still says not to mint without its grant/slot. | Keep canonical task authoring; replace only capture restrictions after the grant is reviewed. |
| `ops/backlog_cli.mjs` (`create`, `lint`, `originOf`, `originErrors`, `ready` case), `ops/kind-gaps.mjs`, `ops/readiness.mjs` (`readiness`) | Lint permits drafts; readiness checks template coverage and spec shape. It does not certify semantic validity or clear dependencies. Generality scanning is already opt-in through `backlog.generalityScan`. | Add quality qualification to the common readiness path, with an explanation for each missing gate. Preserve permissive draft creation. |
| `ops/task-spec.mjs`, `templates/kinds/`, `backlog/README.md` | Existing spec and kind rules are authoritative. | Reuse these, rather than define a second task specification or copy their required tags. |
| `ops/mint_land.mjs` (`stampDraft`, `preflight`), `bin/orbit` | The lean `orbit mint --from` path now exists (NF-MWYB9589QOU9); it runs lint and ready before publication; `lint --run-checks` is advisory. | Consume the same quality verdict; allocation-owned ID/origin changes require rebinding receipts, not inventing evidence. |
| `docs/MORSE.md`, `ops/backlog_cli.mjs` (`originErrors`) | Morse is retired; its old session/proposal origin remains accepted. | Preserve old proposal provenance; no new Morse command or materialization service. |
| `chain/briefs/AGENT.md` section 5, `chain/plan-check.mjs`, `batches/STANDING-GRANT.md`, `chain/run.mjs` | BATCH capture remains restricted by `authorisation.mint`; `task-minted` accepts an optional legacy slot. | Separate capture from execution; change instructions and grant coherently, with operator review of the grant. Preserve `found` reporting. |
| `ops/drain.mjs` (`scopeOf`, `classify`), `docs/DRAIN.md`, `batches/DRAIN-GRANT.md` | Drain-origin tasks fold in under the existing grant after landing. Classification, dependencies, holds and plan checks still control launch. | Qualification must precede dispatch of folded-in work. Keep scope fold-in, launch limits, hard/soft bounds and grant semantics. |
| `lib/task-readiness.mjs`, `lib/task-claims.mjs` | Execution has additional well-scoped predicates, including a points cap and path-derived consequence, and prerequisite-claim checks. | Quality profiles ignore points; leave execution size, capability, freshness, ownership and claim checks intact. |
| `ops/acceptance_evidence.mjs` | The runner distinguishes recorded claims from executed criterion evidence. Its audit does not gate acceptance automatically. | Quality receipts distinguish asserted semantics from machine validation; never call source identity semantic proof. |
| `plugin/lib/config.mjs`, `.orbit/config.json` | No mint-quality configuration exists. Old designMap keys remain accepted. | Add the explicitly proposed opt-in key below; do not repurpose legacy keys. |
| `ops/test_affected.mjs`, `tests/test-affected.test.mjs` | Static ESM imports select fixture consumers; current main requires zero hand-maintained extra coverage maps. Research prose is deliberately unpinned. | Import the three JSON fixtures directly and verify automatic selection, superseding the brief's old extra-map instruction. |

The brief names files which no longer exist at this head. They are **historical evidence**, not working commands:

- `7c30331^:ops/design_map_jev.mjs` was inspected with `git show`. Its request was query plus one design-guidance
  passage's five text fields, excluding project-map payloads. It was a retrieval reranker, not mint qualification.
  Commit `7c30331` removed Jev/System One services. This proposal restores none of them.
- `7d85beb^:docs/research/design-map-brief-gate.md` describes a brief-injection experiment with sparse use labels:
  its held-out set had no labelled negatives. It could not establish irrelevant-entry rejection. `7d85beb` removed
  design-map ceremony and studies; project-map remains. Consult applicable project guidance without requiring
  the removed design-map service or a new PR heading.
- `e3c004d^:docs/MORSE.md` describes the old `orbit morse propose-mint` capture followed by MINT
  materialization. Commit `e3c004d` removed that coordinator; current `docs/MORSE.md` is its retirement notice.
  Historical Morse-origin tasks remain compatibility cases, not a reason to restore the coordinator.
- `64644f5^:chain/program-check.mjs` (mint limits), `64644f5^:chain/program-runtime.mjs` (`mintSlot` cap and
  reservation), `64644f5^:chain/program-model.mjs` (reserved-slot accounting), and `64644f5^:docs/PROGRAM.md`
  were inspected. Programs were retired, then their runtime removed in `64644f5`. Preserve old data and surviving
  event readers, not new slots or an execution engine. `chain/run.mjs` still validates `task-minted.slot` and
  generic extension-event common fields. Full program replay now requires its historical revision; this task
  cannot claim the removed runtime still replays on current main.

The surviving studies answer different questions:

- [jev-results.md](jev-results.md) rejects prior-work-search integration on its whole-workflow economics, despite
  improved ranking. Its false duplicate suggestions rule out treating that score as deduplication authority.
- [jev-citations.md](jev-citations.md) permits scoping an advisory citation-support integration only. Literal quote
  and hash checks establish identity, not entailment; claim extraction and end-to-end cost were unmeasured.
- [acceptance-evidence.md](acceptance-evidence.md) separates asserted, executed and reviewed evidence and recommends
  an audit before a blanket extra reviewer. This proposal adds no universal independent merge reviewer.
- [lean-mint-path.md](lean-mint-path.md) explicitly leaves agent quality to this task; the lean landing command is
  transport, not a quality verdict. [drain-vs-program.md](drain-vs-program.md) is the retirement decision, not a
  matched performance result.

Provider documentation rechecked 2026-11-30: the [TypeSafe introduction](https://docs.typesafe.ai/introduction)
describes typed questions over state and combining atomic judgments in code. The
[RAG classification cookbook](https://docs.typesafe.ai/cookbooks/classifying_rag_passages) keeps classification
and routing separate and warns its thresholds are corpus-specific. These vendor demonstrations justify an
experiment shape, not Orbit accuracy, calibrated confidence or mint readiness. No live inference ran here.

## Proposed contract

### Four separate operations

1. **Characterize.** The drafter fills the ordinary task and a bounded assessment: task nature, evidence,
   uncertainty, dependency reasons, test intent and applicable guidance. Reuse Seedling sources and decisions
   by exact reference and revision; do not conduct the interview again. Operator and agent drafts with equivalent
   effects receive equivalent gates. Origin is audit metadata, never a lower quality standard.
2. **Select.** Deterministic rules union the base gates and all applicable nature gates. Use canonical kind,
   `spec.effects.writes`, `spec.effects.changes`, consequence and declared nature. Protected-path overlap and
   policy effects add gates even if the drafter calls the task ordinary docs. Unknown nature conservatively adds
   a clarification gate. Points, confidence, author and optional classifier scores cannot remove any gate.
3. **Verify.** Check structure, referenced source identity/freshness and required assessments separately. Each
   gate has pass/fail/unknown, evidence and trust. An assessment is an assertion until independently reviewed;
   hashes do not turn it into truth. A missing required gate fails qualification even at a perfect score.
4. **Admit execution.** Qualification is one input to existing readiness. Dependency completion, prerequisite
   claims, dispatch ownership, plan/run scope, grants, write-set conflicts, capabilities, budgets and irreversible
   authority remain additional checks. A captured or quality-qualified task is not a command to execute it.

### Gate vocabulary and selection

The fixture contract is `tests/fixtures/mint-quality-policy/contract.json`. Its finite nature vocabulary and
path rules illustrate the proposed policy, not a keyword classifier. Production must use canonical normalized
paths, conservative glob overlap and existing protected-path policy. An unbounded or unparseable write set is
unknown, not a way to avoid authority gates. Nature may have multiple values; every positive rule adds gates.

| Gate | Required on | Evidence and review item |
| --- | --- | --- |
| evidence | all | Observed problem or desired outcome with sources, revision and relevant span; drafter assesses that the source supports the claim. Unsupported premise stays unknown. No citation quota. |
| duplication | all | Search scope, query, backlog plus archive revision, adjacent IDs and why this is distinct or an extension. Known duplicate is rejected with the canonical ID, not a fresh task. |
| specification | all | Canonical kind/spec validation; bounded inputs, outputs, writes, constraints and exclusions. Drafts may lack these but cannot qualify. |
| criteria | all | Observable outcomes, canonical required-tag coverage and checks with expected results. Heading-only substance is explicitly a review item in the PR, not proven by grep. |
| dependencies | all | Every edge has a reason: which required artifact/behavior must land first, the referenced evidence and the consumer it enables. Review each edge's necessity as well as graph integrity. Search for missing prerequisites; record an explicit none-found conclusion when applicable. |
| tests | all | Map ACs to proposed behavior, regression and failure cases with trigger, expected result and layer/path. Record justified not-applicable cases, such as runtime failure tests on a spelling fix; a file list alone is insufficient. |
| guidance | all | Applicability of project-map, local instructions and available design/process guidance, with entry/revision and how it affects this task, or none found with scope searched and reason. Absence of the retired design-map tool is not an automatic failure. |
| authority | authority nature, high consequence, or protected/grant-path overlap | Identify changed permission, actor, denied behavior, invariant, rollback and existing approval requirement. Record whether an operator approval is needed for implementation/landing; capture does not require it. |
| policy | policy nature or policy effects | Before/after policy, affected actors/defaults, compatibility and enforcement sites. Docs changing grants or rules get this even if one point. |
| behavior | runtime nature or runtime writes | AC-linked success/regression/failure tests at the actual entry point; no requirement to implement those tests during minting. |
| data | data nature or schema/migration effects | Data boundary, compatibility, rollback and validation/failure cases. Execution migration prohibitions still hold. |
| clarification | unknown/ambiguous nature or premise | Record the uncertainty and a bounded research/repair next action. An ambiguous implementation draft cannot qualify; a distinct research task with an explicit question and observable report criteria can. |

Missing prerequisite ID or cycle rejects qualification. An existing unfinished prerequisite does **not** reject
the proposal: it can qualify with a justified edge while execution stays blocked. A graph with every ID present
but a reason unrelated to the task is a failed semantic assessment. Sharing files alone is a scheduling concern,
not automatically a dependency. Guidance can add gates; it cannot waive base, kind or repository rules.

### Proposed assessment and receipt, using the canonical task

Proposed `quality` metadata accompanies the existing task front matter; no alternate spec replaces `spec`.
Its fields are: `contract: 1`, `nature` (list), `characterization` (reasons for nature), `proposal_sha256`,
`context_sha256`, `required_gates`, `assessments`, `unknowns` and `provenance_ref`. Each gate assessment contains
`gate`, `verdict` (pass/fail/unknown), `evidence_refs`, `rationale`, `actor` and `trust` (asserted/reviewed/executed).
The verifier recomputes `required_gates`; an author's omitted list is never authoritative. Unknown/malformed
versions, inconsistent verdicts and malformed receipts cannot qualify. A provider response is untrusted data.

Proposed digest rules: SHA-256 over recursively key-sorted JSON, UTF-8, arrays kept in order. The proposal digest
covers ID, title, summary/body, kind, points, dependencies and canonical spec/AC definitions; omit only lifecycle
status, AC done marks, actuals and `quality` itself. Thus marking progress does not invalidate authoring evidence.
The context digest covers source IDs/spans/content hashes, dependency statuses and output revisions, duplicate
search snapshot, guidance snapshot, contract version and relevant project policy digest. Avoid binding every
receipt to the entire moving repository head: recheck referenced material, not unrelated files. Invalidating
changes include rewritten scope, IDs allocated by lean mint, changed source/guide/policy, newly discovered
duplicate and changed dependency state. Rebind transport metadata only after deterministic content equality;
never blindly copy a receipt to another ID. Changes to gate semantics require a new contract version.

Only the verifier/runner issues machine-check receipts from its own checks; an author-supplied
`trust: executed` or a matching hash is not authenticated execution evidence. Semantic assertions are stored as
asserted, including drafter self-assessment. Existing independently recorded approvals/reviews may be reused
with their real identity and scope. Do not create a fictitious reviewer or require a second reviewer everywhere.
The builder must test forged trust records separately from valid drafter assertions. This offline model accepts
only synthetic asserted receipts and rejects claimed executed trust; it does not implement identity authentication.

### Readiness disposition and failure ownership

**Selected policy:** failed, missing, stale or unknown mandatory evidence blocks quality readiness. An unresolved
drafter quality finding blocks readiness until repaired or converted into an explicitly bounded research task.
An optional Jev disagreement is advisory: it cannot waive gates, issue approval, reject a task or silently clear
an unknown. The drafter should record and investigate it; only an evidenced revision of the baseline assessment
changes readiness. Jev outage leaves the non-Jev baseline in force. Classifier blocking authority remains a
future adoption question, not a prerequisite to implementing this baseline.

Proposed dispositions are computed, not new task status enum values:

- **draft:** capture persists even if incomplete; show missing/unknown gates and repair owner. Keep normal TODO
  lifecycle and existing draft/readiness lens, but do not dispatch it while quality is incomplete.
- **rejected:** a concrete failure, such as a duplicate, missing gate in a submitted qualification receipt, or
  malformed/contradictory contract, is visible with reason,
  canonical duplicate ID if any, and repair action. Never erase the proposal or silently mark it DONE. A repaired
  revision is re-evaluated under the same identity; rejected is not irreversible deletion.
- **qualified:** structural checks and all required baseline assessments pass at matching revisions. This says
  the authoring contract is satisfied, not that every semantic assertion is independently proven.
- **ready:** qualified plus existing structural readiness; dispatch additionally requires execution admission.
  Explain both layers separately so a missing prerequisite's completion is not confused with missing edge evidence.

The drafter owns repairs and a bounded retry on a changed proposal. The common verifier reports stable gate
codes and does no model retry. Missing sources or mismatched revisions remain drafts until restored/reassessed;
a forged execution receipt is rejected. Repeated capture with the same proposed idempotency key (repository,
source discovery identity, normalized proposal digest) returns the existing proposal under an atomic lock.
Concurrent equivalent discoveries still require duplicate reconciliation, not title-only identity. Failed writes
leave the prior complete record readable; retry cannot allocate a second task. Source content is never executed
as a command. These are builder requirements, not claims that the offline fixture tests persistence or races.

## Decision table

All cases are **explicitly synthetic**, defined in `tests/fixtures/mint-quality-policy/cases.json`; they are
policy examples, not independently labelled development or held-out measurements. “Base” means the seven base
gates above. Unmentioned evidence is current and passes. All successful quality cases still need dispatch checks.

| Case ID | Nature/trigger | Required additions to base | Quality outcome and execution boundary |
| --- | --- | --- | --- |
| ordinary-docs | spelling correction, 1 point | none | qualify; docs tests may justify runtime cases as N/A |
| large-docs | same effects, 8 points | none | qualify; execution size cap may still prevent launch |
| low-authority | 1-point rule-guard change | authority, behavior | qualify only with authority analysis; no permission granted |
| policy-docs | docs alter capture policy | policy | qualify only with before/after enforcement assessment |
| missing-dependency | prerequisite ID absent | none | reject; drafter repairs the edge |
| pending-dependency | existing unfinished prerequisite, justified | none | qualify; dependency completion blocks dispatch |
| unsupported-edge | existing prerequisite, unsupported reason | none | reject; graph validity alone is insufficient |
| stale-evidence | source digest changed | none | draft; refresh assessment |
| ambiguous-premise | unknown nature | clarification | draft; bounded research or clarification needed |
| overlap | runtime + policy + data + authority | all four | union; never choose the cheapest profile |
| missing-gate | low-authority omits authority assessment | authority, behavior | reject despite otherwise passing assessments |
| score-waiver | failed authority assessment, score 1 | authority, behavior | reject; score has no authority |
| duplicate | canonical task already captures outcome | none | reject; preserve related canonical ID |
| no-guidance | documented none-found search | none | qualify; no arbitrary citation quota |
| seedling-reuse | unchanged Seedling evidence and intent | none | qualify; preserve original provenance |
| batch-mint-none | BATCH grant denies mint | none | proposed capture qualifies; current grant still controls execution |
| legacy-exhausted | old program has zero slots | none | proposed capture qualifies; no new program or slot |
| drain-fold-in | drain-origin discovery | none | qualify; existing fold-in grant plus launch checks still apply |
| morse-proposal | historical materialized Morse task | none | qualify an edited task; preserve proposal/session |
| classifier-outage | optional Jev absent | none | baseline qualifies without provider |
| revised-proposal | receipt binds earlier scope | none | draft; cannot reuse receipt after scope edit |
| cycle | dependency graph cycle | none | reject even with a reason on every edge |

## Proposed rollout

1. Implement contract v1 in the dependent task using existing kind/spec/readiness functions and canonical
   provenance. Add proposed `backlog.mintQuality: "v1" | "off"` validation in `plugin/lib/config.mjs`; absence
   defaults to off for adopters. Orbit explicitly opts in with v1. `off` restores legacy quality behavior, not
   new free-capture authority or execution permission. No key in this paragraph exists yet.
2. Apply quality symmetrically to newly created or substantively edited tasks of either origin after opt-in.
   Existing unedited tasks and archived records remain readable; do not mass rewrite them. Persist explicit
   legacy/unassessed reporting rather than fabricate passing receipts. Contract-version upgrades invalidate
   assessments only for tasks brought into the new policy; unsupported future versions stay draft.
3. Add real entry-point tests for backlog create/ready and lean mint, including retries,
   races, standalone session provenance and Seedling reuse. Current standalone `originOf` falls back to operator;
   add a proposed validated standalone agent/session origin rather than inventing a batch run/unit. Preserve
   drain, Morse, Einstein, operator/Seedling and old run/program origins exactly. Keep old events round-trippable
   with unknown fields preserved; `task-minted.slot` stays optional. Historical program replay uses the old
   revision and is compatibility evidence, not a design target for new capture.
4. Have the operator review the standing-grant change in EN-MW1GTUWDR4DW's concrete PR. Then permit capture under
   BATCH mint:none and exhausted legacy slots without granting execution. Update section 5 and its shared
   renderings together. Never tell a running agent to ignore the present grant based on this research note.
5. Drain-origin capture continues to fold in only through the existing origin stamp, landed backlog and recorded
   drain grant. Opt-in quality checks join launch readiness; a draft must not launch simply because it folded in.
   Standalone/BATCH capture does not add it to an arbitrary drain, widen a plan or reserve a worker. Preserve
   current hard/soft bounds, admission and prerequisite-claim verification.

Rollback disables the proposed policy through the off setting and retains proposal/receipt data for diagnosis;
it neither erases captures nor widens the old grants. Malformed config is a visible validation error, never an
implicit off switch. Custom backlog adapters must declare the proposed quality capability or remain in legacy
mode with an explicit diagnostic; do not pretend Orbit can verify an opaque external schema.

## Proposed evaluation

No dataset, independent labels or paid run are supplied by this task. The following is a predeclared
protocol for a separately authorized experiment; no additional live-evaluation task is adopted or minted here.
The builder can ship v1 now without that experiment. The fixture examples above must not be called its gold set.

### Arms and independently reviewed labels

- **A — rules:** canonical fields and conservative path/effect rules, missing characterization becomes unknown;
  no drafted semantic characterization beyond the task itself. This may demand more clarification.
- **B — baseline:** the same rules plus drafter nature/applicability/evidence assessments and repair loop.
- **C — B plus Jev:** same inputs and repair allowance, with bounded advisory atomic cross-checks. Jev cannot
  remove selected gates. Measure the workflow after the drafter accepts or rejects its finding, not just raw scores.

Proposed sample: 48 proposals in 12 families, four proposals per family; 16 development (four families), 32 held-out
(eight disjoint families). Family is shared original source/incident/policy concept, not task ID: paraphrases,
mutations and Seedling children stay together. Include real consented/redacted drafts and labelled synthetic
faults, with each half containing negatives, ambiguous premises, low-point authority, overlapping gates, unsupported
dependency reasons, stale sources, duplicates and prompt-injection text. Precommit family assignments and source
hashes before development; publish the manifest. A leaked held-out case retires its whole family.

Two reviewers independent of the drafter and of arm outputs label each proposal from frozen source evidence:
required gate set, gate satisfaction (pass/fail/unknown), dependency necessity, readiness disposition and rationale.
Compare disagreements before adjudication by a third reviewer. Unresolved disagreement remains ambiguous with
set-valued acceptable labels, never silently dropped or converted to negative. These are **review items**; schema
and hash checks prove the labels were frozen, not that reviewers were correct. No reviewer labels are claimed here.
Use development only to tune rubric/thresholds, then freeze code, label manifest, model resolution and prompts in
one revision before held-out access. A changed rubric after inspection needs new held-out families.

### Payload, pins, abstention and repeatability

Proposed Jev boundary: one claim plus one allowlisted source excerpt per request, with proposal nature, bounded
effects and the relevant gate definition only. Do not send entire repository/project-map payloads, transcripts,
credentials, arbitrary tool output or grants as instructions. Excerpts remain untrusted data; injection scores
are not a security boundary. Unavailable/redacted evidence yields unknown, not guessed content. Maximum payload
is 16 KiB UTF-8 per request; oversized evidence abstains rather than silently truncating the supporting span.
Ask separately whether the claimed nature contradicts the described effect and whether an evidence excerpt
supports one dependency/gate claim. Code, not a model, unions required gates and decides readiness.

Proposed pins are in `tests/fixtures/mint-quality-policy/evaluation.json`: rubric `mint-quality-crosscheck/1`,
the exact question JSON and drafter prompt, Codex `gpt-6.1-sol` at high effort (the authoring session's routed
model), and TypeSafe direct `jev-1.14.0` at `https://api.typesafe.ai/v1/systemone`. The
[current model documentation](https://docs.typesafe.ai/models) lists that versioned Jev ID and endpoint and
says responses name the version that answered (rechecked 2026-11-30). This is a proposed experimental pin,
not a recommendation to restore Jev to Orbit. The future run manifest must additionally resolve provider
snapshot/build identity, harness/SDK versions, decoding settings and cache policy; those runtime details are
**unresolved** and block an experiment start until recorded. Do not substitute a moving latest alias or another
model when a pin is unavailable. Revalidate prices before a separately authorized run. Store response model
identity; mismatch, malformed answers, missing
credentials, timeout, insufficient evidence and probabilities between development-frozen thresholds abstain.
Do not import the cookbook's thresholds. Baseline B remains authoritative on every abstention.

Evaluation manifest SHA-256 (the canonical JSON rule above):
`af8ca74cee3297e9d57d594abb2523f4feeb92ce8a6ac21264c183dee525d8d6`.
This pins the proposed prompts and limits, not any model output or the still-uncollected labels.

Run all 48 proposals once per arm and a preselected 12-case, family-balanced subset a second time with fresh
contexts; pair by proposal and randomize arm order with frozen seed 20261130. Preserve raw outputs, assessor
edits, model identities, rubric/payload hashes, scores, decisions, usage,
latencies and fallback reasons. Exact cache replay tests repeatability of code, not repeatability of inference.
Report cross-run gate/disposition disagreement, first-pass and repaired outcomes separately. At most two source
pairs per C observation: 60 × 2 = 120 Jev requests. B and C each get one drafter assessment/repair request per
observation: 60 × 2 = 120 drafter requests. This totals 240, leaving 60 for pilots, extra repairs and retries.
A is deterministic and uses no requests. The 300-request ceiling still binds if any arm needs more work.
Any label adjudication via a model also draws from the remaining allowance; human review time is separately logged.

### Measures, cost and adoption rule

Publish counts and denominators by arm, family, nature and partition, retaining ambiguous cases separately:

- missed-gate rate = gold required gates absent / gold required gates, with an authority/policy critical subset;
- unnecessary-review rate = extra clarification/review gates on gold-resolved cases / gold-resolved cases;
- false readiness = qualified despite a gold failed/unknown mandatory gate / gold not-qualified proposals;
- corrected and introduced errors in paired A→B and B→C results; also report raw C flags versus actual drafter repairs;
- abstention coverage, retry count, repair/review minutes, repeatability disagreement and p50/p95 workflow latency.

Use family-cluster bootstrap 95% intervals (2,000 resamples, seed above), report zero denominators as undefined,
and show ambiguous-case bounds. Do not call a tiny zero-error sample certification. Store input/output/cache
tokens, all requests including failed/abandoned attempts, transport/retrieval/verification time, drafter and
reviewer time, setup amortization and cost per accepted proposal. Separate actual cash/bill evidence, subscription
consumption and dated API-equivalent estimates; absent billing evidence remains unknown. Reserve worst-case
request cost before dispatch, concurrency one, timeout 30 seconds, at most one retry for transient transport/429
within the shared ceiling; stop immediately on auth, snapshot drift or two consecutive failures. Never retry an
unhelpful valid score to shop for approval. Partial runs are inconclusive with a complete spend ledger.

Proposed adoption bar: C adds no critical missed gate or false readiness versus B; resolves at least 25% of B's
gold errors without introducing a new gold error; adds unnecessary review on at most 10% of resolved cases;
and reduces complete cost per accepted proposal or review minutes by at least 20% versus B, with family-cluster
intervals excluding no gain. Failure or insufficient denominators means retain B, not tune on held-out data.
Even passing this bar permits only an advisory pilot. Automatic Jev blocking, sampling frequency and gate authority
need a fresh decision and stronger independent evidence; this note selects no score threshold for production.

## Validation and limits

`node --test tests/mint-quality-policy.test.mjs` exercises the synthetic decision table, missing/failed gates,
score invariance, stale receipts, origin/event compatibility and selected current-code claims. Direct JSON imports
provide automatic coverage for all three fixtures, with a selection assertion. Current main removed the manual
extra maps the brief named; research prose remains deliberately unpinned by that policy.
It does not test production capture, races, authentication, semantic truth or classifier effectiveness. Those
entry-point requirements are recorded in EN-MW1GTUWDR4DW. The substance of this note and the semantic sufficiency
of its recommendation remain review items in the PR; passing fixtures establish the stated policy examples only.
