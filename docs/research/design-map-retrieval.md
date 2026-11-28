# Design-map retrieval evaluation

RS-MV7QZUNAGBTT. Preregistered 2026-10-14, before any evaluation search. This measures retrieval only;
it does not measure generation quality, embedding quality, or the effect of a critic on delivered work.
The map was distilled by Claude/Sonnet; Codex authors the queries and relevance judgments from repository
records and entries, independently of that authoring model. An independent agent reviews the label substance.

## Query set

Forty questions: ten each from recorded brainstorm, review, plan and mint artifacts. These are paraphrases of
concerns in the records, not verbatim transcript questions or questions generated from books. Each source path,
section and artifact commit is in [queries.json](design-map-retrieval/queries.json). The brainstorm record names
the original 2026-10-06 turn; review findings name the review item; plan rows and task criteria identify preserved
planning/mint concerns. Artifact commits identify the cited versions, not necessarily the original mint date.
The questions were written before inspecting held-out entries, with no search results available.

[labels.json](design-map-retrieval/labels.json) records the labelling date, author, relevance codes and rationales,
query digest, full held-out membership, and tooling identity. Binary relevance requires a concrete principle or
mechanism answering a substantive part of the question. Transfer across implementations is allowed; topic
similarity alone is not. Title screening covers the held-out catalog, followed by directive, applicability, rationale and
check inspection of plausible candidates. Empty relevance sets are retained as coverage gaps, not filled with
weak matches. The labels are judgments for PR review, not facts established by structural tests.

### Frozen questions and relevance

| ID | Question | Source artifact / section | Relevant held-out entries |
|---|---|---|---|
| q01 | How should we divide concurrent delivery lanes so agents do not fight over the same files? | [brainstorm](../../docs/research/program-brainstorm.md) — Agreed direction 2 | BAAA-02B-MULTIAGENT_COORDINATION_OVERHEAD, BAAA-08A-PRINCIPLE_TASK_DECOMPOSITION_SPECIALIZAT, PP-06-SHARED_RESOURCES_BEYOND_MEMORY |
| q02 | When requirements change during a running batch, where should we stop and revise the plan? | [brainstorm](../../docs/research/program-brainstorm.md) — Agreed direction 3-4 | ADP-20-DYNAMIC_REPRIORITIZATION, DAI-06B-SURFACE_PLAN_CHANGES_WITH_REASONS, SDAE-29-MIDWORK_AMBIGUITY_CHECKPOINT, SDAE-29-TESTS_BEFORE_SCOPE_IMPLEMENTATION |
| q03 | Which delivery decisions should automation make, and which need the operator? | [brainstorm](../../docs/research/program-brainstorm.md) — Agreed direction 6 | ADP-11-ESCALATE_WHEN_GOAL_UNMET, BAAA-13-CONFIDENCE_THRESHOLD_HANDOFF, LLMF-14B-TASK_SPECIFIC_AUTONOMY_LEVEL, LLMF-14C-BOUNDED_AUTONOMY_TARGET, SDAE-29-MIDWORK_AMBIGUITY_CHECKPOINT |
| q04 | How can a manager ask workers for context without starting message loops or two writers in one session? | [brainstorm](../../docs/research/program-brainstorm.md) — Agreed direction 8 | BAAA-02B-MULTIAGENT_COORDINATION_OVERHEAD, EAIS-15-DESIGN_MULTI_AGENT_INTERACTIONS, PP-06-SHARED_RESOURCES_BEYOND_MEMORY |
| q05 | How should we arrange repeated instructions and changing run state to reuse cached context? | [brainstorm](../../docs/research/program-brainstorm.md) — Cost and latency / Text volume | None found |
| q06 | How do we prevent agents discovering tasks from creating an endless self-feeding work queue? | [brainstorm](../../docs/research/program-brainstorm.md) — Loops and runaway behaviour / Found-work feedback loop | BAAA-05B-GRAPH_COST_LATENCY_CAPS, RI-S003-CONTROL_PLANE_SAFEGUARDS |
| q07 | What should a coordinator do when repeated retries only encounter the same unhealthy dependency? | [brainstorm](../../docs/research/program-brainstorm.md) — Loops and runaway behaviour / Retry storms | ADP-12-THREE_STAGE_FAILURE_HANDLING, RI-S002-POOL_CHECKOUT_TIMEOUTS, RI-S003-CONTROL_PLANE_SAFEGUARDS, RI-S005-BACK_PRESSURE_PATTERN |
| q08 | How should several lanes share one limited external API allowance? | [brainstorm](../../docs/research/program-brainstorm.md) — Shared state and concurrency / GitHub API rate limits | BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE, JCIP-07-IMPLICIT_RESOURCE_POOL_LIMITS, LEH-05B-RATE_LIMIT_BOUNDED_PARALLEL_GENERATION |
| q09 | How do we keep instructions hidden in task descriptions from taking control of the planning agent? | [brainstorm](../../docs/research/program-brainstorm.md) — Authority and safety / Prompt injection through the backlog | ADP-18-LAYERED_GUARDRAIL_DEFENSE, BRAS-S022-HARNESS_SANDBOX_SECURITY_BOUNDARY, EAIS-15-GUARDRAILS_AT_ALL_IMPACT_INTERFACES, LLMF-11A-TOOL_CALLS_POLICY_ENGINE |
| q10 | What observations should we collect before trusting estimates of agent delivery cost? | [brainstorm](../../docs/research/program-brainstorm.md) — Planning quality / Estimation without actuals | AIE-09A-THROUGHPUT_COST_MEASUREMENT, MDD-02-AUTOMATION_TWO_BENEFITS, PLEP-08C-MULTI_METRIC_AGENT_EVALUATION |
| q11 | How do we pass user-controlled command arguments without accidentally executing them? | [review](../../docs/REVIEW.md) — R1 | None found |
| q12 | How do we ensure a configured relative path cannot escape its allowed directory through a symbolic link? | [review](../../docs/REVIEW.md) — R3-R4 | None found |
| q13 | How can concurrent workers update shared state without losing changes or exposing a half-written file? | [review](../../docs/REVIEW.md) — R5 | CLAG-09A-UNEXPORTED_REPO_TYPE_WITH_MUTEX, JCAP-S002-THREAD_SAFETY_LAYERS, PP-06-SHARED_RESOURCES_BEYOND_MEMORY |
| q14 | Should a malformed configuration be treated as empty defaults or as a failed operation? | [review](../../docs/REVIEW.md) — R6 | POSD-10-PROMOTE_ERRORS_TO_CRASHES |
| q15 | Should work be dispatched when the checks for dependencies or live owners cannot be read? | [review](../../docs/REVIEW.md) — R7 | None found |
| q16 | How can cleanup avoid deleting another worker’s temporary files or work in progress? | [review](../../docs/REVIEW.md) — R8 | PP-06-SHARED_RESOURCES_BEYOND_MEMORY |
| q17 | What prevents stale-lock recovery from taking ownership away from a new live writer? | [review](../../docs/REVIEW.md) — R9 | PODS-20-GENERATION_CLOCK_FOR_PARTITION_SPLITS |
| q18 | How do we ensure the content being published is exactly what was approved? | [review](../../docs/REVIEW.md) — R9 | LLMF-06A-INFORMATIVE_HUMAN_REVIEW |
| q19 | How should an event-log reader distinguish an interrupted final append from corruption in earlier records? | [review](../../docs/REVIEW.md) — R10 | None found |
| q20 | How can diagnostic logs remain useful without leaking credentials from session prompts? | [review](../../docs/REVIEW.md) — R12 | BRAS-S033-SENSITIVE_DATA_SANITIZATION_BEFORE_LLM, SDAE-22-NEVER_LOG_SECRETS, SDAE-28-SAFE_AUDIT_LOGGING |
| q21 | How should CI cancel superseded work while still checking the combined changes before merge? | [plan](../../batches/program-plumbing/PLAN.md) — units / ci-concurrency | EFE-S004-TEST_INTERACTION_COMBINATIONS, RI-S012-SAFETY_NOT_COMPOSABLE, SEAG-22-TAP_TRAIN_BATCH_TESTING |
| q22 | How should a scheduler treat a dependency that an earlier step of the same plan will complete? | [plan](../../batches/program-plumbing/PLAN.md) — units / in-plan-deps | BAAS-S007-DEPENDENCY_ANALYSIS_BEFORE_WORKFLOW_CHOI, LEH-02A-ORCHESTRATOR_DEFINITION |
| q23 | How should a multi-agent workflow attribute token consumption and cost to individual work units? | [plan](../../batches/program-plumbing/PLAN.md) — units / unit-usage | EAIS-11-CORRELATE_REQUESTS_WITH_TRACING, FDSD-10B-STRUCTURED_EVENTS_HIGH_CARDINALITY |
| q24 | How can all workers stop retrying together when their shared account allowance is exhausted? | [plan](../../batches/program-plumbing/PLAN.md) — units / usage-limit-hold | BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE, RI-S005-BACK_PRESSURE_PATTERN |
| q25 | How should we bound the number of helper processes an agent can launch? | [plan](../../batches/program-plumbing/PLAN.md) — units / agent-caps | BAAA-05B-GRAPH_COST_LATENCY_CAPS, JCIP-07-IMPLICIT_RESOURCE_POOL_LIMITS, LEH-05B-RATE_LIMIT_BOUNDED_PARALLEL_GENERATION, RI-S003-CONTROL_PLANE_SAFEGUARDS |
| q26 | Which resource measurements should decide whether another parallel worker can be admitted? | [plan](../../batches/program-plumbing/PLAN.md) — units / headroom | BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE, FDSD-10A-FOUR_GOLDEN_SIGNALS, JCIP-07-IMPLICIT_RESOURCE_POOL_LIMITS |
| q27 | How should blocked work explain whether it needs a product decision, an operational repair or irreversible approval? | [plan](../../batches/program-plumbing/PLAN.md) — units / route-classes | ADP-11-ESCALATE_WHEN_GOAL_UNMET, DAI-06B-ERRORS_WHAT_RECOVERABLE_ACTION |
| q28 | How often should workers check an external CI service without exhausting its API budget? | [plan](../../batches/program-plumbing/PLAN.md) — units / check-polling | BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE |
| q29 | How should we order tasks that modify overlapping modules or the tooling used by later tasks? | [plan](../../batches/program-plumbing/PLAN.md) — Order | BAAS-S007-DEPENDENCY_ANALYSIS_BEFORE_WORKFLOW_CHOI, PP-06-SHARED_RESOURCES_BEYOND_MEMORY |
| q30 | How can a task schema gain a field without breaking older tasks and their consumers? | [plan](../../batches/program-plumbing/PLAN.md) — Traps / optional route field | DDIA-01B-SERVICE_API_EVOLUTION_CONTRACTS, DDIA-05A-API_COMPAT_DIRECTIONS, DDIA-05A-AVRO_WRITER_READER_SCHEMA, RI-S012-MESSAGES_AS_DATA_NOT_OBJECTS, SAHP-13-LOOSE_CONTRACT_TRADEOFFS |
| q31 | How do we bind acceptance evidence to the exact revision that was tested? | [mint](../../backlog/archive/rs-muy1i3r9sntp.md) — AC1 / Evidence contract | MSAD-12B-STRUCTURED_TEST_CASE_RECORDS, PLEP-01B-RERUN_FROM_RUN_ID_TEST, PLEP-01B-VERSION_DATA_NOT_JUST_CODE |
| q32 | How can two changes that each pass their own tests still fail when combined? | [mint](../../backlog/archive/rs-muy1i3r9sntp.md) — AC2 / Verification cases | EFE-S004-TEST_INTERACTION_COMBINATIONS, RI-S012-SAFETY_NOT_COMPOSABLE, SEAG-14-FIDELITY_DRIVES_LARGER_TESTS |
| q33 | When is an extra independent reviewer worth its cost compared with existing deterministic checks? | [mint](../../backlog/archive/rs-muy1i3r9sntp.md) — AC3 / Recommendation | AIE-03A-FUNCTIONAL_CORRECTNESS_FIRST, PLEP-01A-GRANULARITY_FOLLOWS_RISK, PLEP-01A-LAYERED_EVALUATOR_SELECTION, PLEP-10C-GENERATOR_VERIFIER_SPLIT |
| q34 | How do we allow unfinished task drafts while preventing them from being dispatched unattended? | [mint](../../backlog/archive/rs-muy1i3fg2h1y.md) — Summary / readiness contract | SDAE-10-NARROW_AGENT_FRIENDLY_TASKS, SDAE-29-MIDWORK_AMBIGUITY_CHECKPOINT |
| q35 | What can structural checks prove about acceptance criteria, and what needs a judgment of meaning? | [mint](../../backlog/archive/rs-muy1i3fg2h1y.md) — AC2 / static checks | LLMF-05B-SCHEMA_VALID_NOT_BUSINESS_VALID, PLEP-01A-LAYERED_EVALUATOR_SELECTION, PLEP-06A-AUTOMATED_DATA_TOOLS_FALSE_CONFIDENCE |
| q36 | Where should we reject low-quality memory entries so they do not accumulate until a later cleanup? | [mint](../../backlog/archive/en-mv3g8qwswhjz.md) — Summary / capture gate | PLEP-03-DETERMINISTIC_INTAKE_NORMALIZATION, PLEP-07B-INFERENCE_INPUT_VALIDATION_BEFORE_ROUTIN |
| q37 | How can we warn about nearly duplicate memory entries without a model call or blocking useful additions? | [mint](../../backlog/archive/en-mv3g8qwswhjz.md) — Agent decision 2026-10-12 / duplicates | AIE-08B-DEDUPLICATE_TRAINING_DATA |
| q38 | What evidence should justify interrupting a fixed delivery plan for newly discovered work? | [mint](../../backlog/archive/en-mv3g8peku47s.md) — Summary / admission | ADP-20-DYNAMIC_REPRIORITIZATION, ADP-20-PRIORITIZATION_PATTERN_CORE, SDAE-01-REQUIREMENTS_LIMIT_SCOPE |
| q39 | How should we compare the cost of admitting a false blocker with the cost of missing a real one? | [mint](../../backlog/archive/en-mv3g8peku47s.md) — Rationale | EFE-S003-ASYMMETRIC_ERROR_LIMITS |
| q40 | How do we verify a reported blocker without executing arbitrary commands supplied in its description? | [mint](../../backlog/archive/en-mv3g8peku47s.md) — Agent decision 2026-10-13 / command evidence | AIE-06B-SANDBOX_CODE_INTERPRETER, BRAS-S022-HARNESS_SANDBOX_SECURITY_BOUNDARY, LLMF-11A-TOOL_CALLS_POLICY_ENGINE |

## Decision rule (pre-registered)

Build the hybrid layer NF-MV7QZURPHQJ9 when macro context recall at 10 is below 0.8 on answerable held-out queries,
or at least a fifth of missed relevant query/entry pairs at 10 are paraphrases the term index cannot reach.
A miss is one frozen relevant entry absent from that question's top ten. Zero misses makes the second trigger
false. Use unrounded numbers. The rule precedes results and labels are frozen in git before search.

Classify every miss as **vocabulary**, **paraphrase**, or **label error**. Vocabulary includes lexical mismatch,
phrase-analysis mismatch and ranking competition despite shared terms. Paraphrase requires both a semantic
rewording of the relevant principle and zero shared analyzed index terms (no positive lexical score possible).
A label error is a relevance judgment found wrong on inspection; retain it in the frozen primary result and
list it explicitly rather than repairing the denominator after seeing results. This conservative definition
makes the second trigger auditable; low ranking alone is not proof that embeddings will fix a miss.

## Frozen inputs and measurement contract

- Full map hash: `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`.
- Split seed: `20261014`; ten percent, 1,099 of 10,991 entries, from the build's `map.json`.
- Retriever tooling commit: `bea6bd574881da98a883cca327686e17e2cf8f5c`; exact `ops/design_map.mjs` SHA-256 is in labels.
- The external corpus remains outside Orbit. Replay needs that frozen map directory; no model or network is used.
- Candidate universe is the 1,099 held-out entries. Build the shipped term index on those entries, with no
  full-map distractors and no filtering after ranking. This measures held-out retrieval, not full-map production
  ranking: IDF and phrase membership differ on the subset. Full-map precision needs additional relevance labels.
- Context precision at k = relevant hits in the first k / k (empty slots count against precision).
  Context recall at k = relevant hits / number of frozen relevant entries. Use k = 5 and 10.
- Reciprocal rank = 1 / first relevant rank in the entire positive-score lexical ranking, or zero when none is
  retrieved. MRR is the macro mean. It is not truncated to ten.
- Empty relevance sets have precision zero, recall and reciprocal rank null; exclude them from primary macro
  metrics and report their count separately. This separates corpus coverage from retriever recall. Also report
  precision across all forty questions. Do not generalize a curated forty-question set to traffic prevalence.

## Reproduction and review

The independent entry-only review is recorded in `labels.json.review`, including accepted additions and
remaining limitations. It did not consult search results. Preregistration commit `77c0fa3` freezes the rule, questions, reviewed labels and evaluator before the first search.
The first measurement was run on 2026-10-14. No labels were changed after that run.

The offline evaluator is [evaluate.mjs](design-map-retrieval/evaluate.mjs). It calls `searchEntries` and
`buildTermIndex` from `ops/design_map.mjs`, the implementation behind `design_map.mjs search`. A fixture test
compares its ranking with the actual CLI over identical candidate files. It refuses a changed corpus hash,
split, query bytes or ranker bytes. From the repository root, after `npm ci`:

```sh
node docs/research/design-map-retrieval/evaluate.mjs /path/to/frozen-map > /tmp/retrieval-results.json
```

The map path is an explicit input; this command does not rebuild or write the source map.
`tests/design-map-retrieval.test.mjs` checks metric arithmetic, stale-input refusal and CLI equivalence.
The fixture checks establish measurement behavior, not relevance truth.

## Results

Answerable: 35/40; candidates: 1099.

| Population | P@5 | R@5 | P@10 | R@10 | MRR |
|---|---:|---:|---:|---:|---:|
| Answerable macro | 0.0457 | 0.0714 | 0.0429 | 0.2152 | 0.1492 |
| All queries | 0.0400 | — | 0.0375 | — | — |

| Query | Relevant | P@5 | R@5 | P@10 | R@10 | RR |
|---|---:|---:|---:|---:|---:|---:|
| q01 | 3 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 0.3333 |
| q02 | 4 | 0.2000 | 0.2500 | 0.1000 | 0.2500 | 1.0000 |
| q03 | 5 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0500 |
| q04 | 3 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0417 |
| q05 | 0 | 0.0000 | — | 0.0000 | — | — |
| q06 | 2 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q07 | 4 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0333 |
| q08 | 3 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 0.2000 |
| q09 | 4 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0074 |
| q10 | 3 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 0.2000 |
| q11 | 0 | 0.0000 | — | 0.0000 | — | — |
| q12 | 0 | 0.0000 | — | 0.0000 | — | — |
| q13 | 3 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0769 |
| q14 | 1 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q15 | 0 | 0.0000 | — | 0.0000 | — | — |
| q16 | 1 | 0.0000 | 0.0000 | 0.1000 | 1.0000 | 0.1250 |
| q17 | 1 | 0.0000 | 0.0000 | 0.1000 | 1.0000 | 0.1000 |
| q18 | 1 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q19 | 0 | 0.0000 | — | 0.0000 | — | — |
| q20 | 3 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0135 |
| q21 | 3 | 0.4000 | 0.6667 | 0.2000 | 0.6667 | 0.3333 |
| q22 | 2 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0175 |
| q23 | 2 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q24 | 2 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q25 | 4 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q26 | 3 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0370 |
| q27 | 2 | 0.0000 | 0.0000 | 0.1000 | 0.5000 | 0.1429 |
| q28 | 1 | 0.0000 | 0.0000 | 0.1000 | 1.0000 | 0.1250 |
| q29 | 2 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0196 |
| q30 | 5 | 0.0000 | 0.0000 | 0.1000 | 0.2000 | 0.1000 |
| q31 | 3 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q32 | 3 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 1.0000 |
| q33 | 4 | 0.2000 | 0.2500 | 0.1000 | 0.2500 | 1.0000 |
| q34 | 2 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0417 |
| q35 | 3 | 0.0000 | 0.0000 | 0.1000 | 0.3333 | 0.1111 |
| q36 | 2 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q37 | 1 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q38 | 3 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| q39 | 1 | 0.0000 | 0.0000 | 0.1000 | 1.0000 | 0.1111 |
| q40 | 3 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |

Missed relevant pairs at 10: 77; unreachable paraphrases: 32 (0.4156).
Pre-registered hybrid decision: **build**.

### Every miss at 10

| Query | Relevant entry | Rank | Class | Reason |
|---|---|---:|---|---|
| q01 | BAAA-08A-PRINCIPLE_TASK_DECOMPOSITION_SPECIALIZAT | 153 | vocabulary | Shared indexed terms (do not) leave the relevant entry below the cutoff at rank 153. |
| q01 | PP-06-SHARED_RESOURCES_BEYOND_MEMORY | 42 | vocabulary | Shared indexed terms (files) leave the relevant entry below the cutoff at rank 42. |
| q02 | ADP-20-DYNAMIC_REPRIORITIZATION | 134 | vocabulary | Shared indexed terms (change) leave the relevant entry below the cutoff at rank 134. |
| q02 | SDAE-29-MIDWORK_AMBIGUITY_CHECKPOINT | 39 | vocabulary | Shared indexed terms (stop) leave the relevant entry below the cutoff at rank 39. |
| q02 | SDAE-29-TESTS_BEFORE_SCOPE_IMPLEMENTATION | 123 | vocabulary | Shared indexed terms (change) leave the relevant entry below the cutoff at rank 123. |
| q03 | ADP-11-ESCALATE_WHEN_GOAL_UNMET | 20 | vocabulary | Shared indexed terms (operator) leave the relevant entry below the cutoff at rank 20. |
| q03 | BAAA-13-CONFIDENCE_THRESHOLD_HANDOFF | unreachable | paraphrase | Operator intervention is expressed as uncertainty-triggered human handoff. |
| q03 | LLMF-14B-TASK_SPECIFIC_AUTONOMY_LEVEL | unreachable | paraphrase | Delegating delivery decisions is expressed as autonomy versus control cost and risk. |
| q03 | LLMF-14C-BOUNDED_AUTONOMY_TARGET | 69 | vocabulary | Shared indexed terms (decisions) leave the relevant entry below the cutoff at rank 69. |
| q03 | SDAE-29-MIDWORK_AMBIGUITY_CHECKPOINT | 151 | vocabulary | Shared indexed terms (decisions) leave the relevant entry below the cutoff at rank 151. |
| q04 | BAAA-02B-MULTIAGENT_COORDINATION_OVERHEAD | unreachable | paraphrase | Manager-worker questions and conflicting writers are expressed as orchestration protocols and contention. |
| q04 | EAIS-15-DESIGN_MULTI_AGENT_INTERACTIONS | unreachable | paraphrase | Manager-worker communication is expressed as agent connectors and interaction contracts. |
| q04 | PP-06-SHARED_RESOURCES_BEYOND_MEMORY | 24 | vocabulary | Shared indexed terms (can, two) leave the relevant entry below the cutoff at rank 24. |
| q06 | BAAA-05B-GRAPH_COST_LATENCY_CAPS | unreachable | paraphrase | Self-feeding work is expressed as graph depth and branching limits. |
| q06 | RI-S003-CONTROL_PLANE_SAFEGUARDS | unreachable | paraphrase | An endless discovery queue is expressed as capped spawning and deceleration of automation. |
| q07 | ADP-12-THREE_STAGE_FAILURE_HANDLING | 30 | vocabulary | Shared indexed terms (retries) leave the relevant entry below the cutoff at rank 30. |
| q07 | RI-S002-POOL_CHECKOUT_TIMEOUTS | unreachable | paraphrase | Repeated unhealthy dependencies are expressed as troubled integrations needing circuit breakers. |
| q07 | RI-S003-CONTROL_PLANE_SAFEGUARDS | unreachable | paraphrase | Repeated recovery attempts are expressed as control-plane sanity checks and action limits. |
| q07 | RI-S005-BACK_PRESSURE_PATTERN | unreachable | paraphrase | Stopping futile retries is expressed as throttling producers at downstream capacity. |
| q08 | JCIP-07-IMPLICIT_RESOURCE_POOL_LIMITS | 122 | vocabulary | Shared indexed terms (one) leave the relevant entry below the cutoff at rank 122. |
| q08 | LEH-05B-RATE_LIMIT_BOUNDED_PARALLEL_GENERATION | 33 | vocabulary | Shared indexed terms (api) leave the relevant entry below the cutoff at rank 33. |
| q09 | ADP-18-LAYERED_GUARDRAIL_DEFENSE | 217 | vocabulary | Shared indexed terms (keep) leave the relevant entry below the cutoff at rank 217. |
| q09 | BRAS-S022-HARNESS_SANDBOX_SECURITY_BOUNDARY | 135 | vocabulary | Shared indexed terms (keep) leave the relevant entry below the cutoff at rank 135. |
| q09 | EAIS-15-GUARDRAILS_AT_ALL_IMPACT_INTERFACES | unreachable | paraphrase | Hidden task instructions taking control are expressed as independent guards at action interfaces. |
| q09 | LLMF-11A-TOOL_CALLS_POLICY_ENGINE | unreachable | paraphrase | Instructions in task descriptions are expressed as untrusted inputs constrained by a policy engine. |
| q10 | AIE-09A-THROUGHPUT_COST_MEASUREMENT | 58 | vocabulary | Shared indexed terms (cost) leave the relevant entry below the cutoff at rank 58. |
| q10 | MDD-02-AUTOMATION_TWO_BENEFITS | 31 | vocabulary | Shared indexed terms (delivery) leave the relevant entry below the cutoff at rank 31. |
| q13 | CLAG-09A-UNEXPORTED_REPO_TYPE_WITH_MUTEX | unreachable | vocabulary | Written and writes differ; file-update language also differs from mutex-protected slice access. |
| q13 | JCAP-S002-THREAD_SAFETY_LAYERS | 74 | vocabulary | Shared indexed terms (shared) leave the relevant entry below the cutoff at rank 74. |
| q13 | PP-06-SHARED_RESOURCES_BEYOND_MEMORY | 13 | vocabulary | Shared indexed terms (can, shared, state) leave the relevant entry below the cutoff at rank 13. |
| q14 | POSD-10-PROMOTE_ERRORS_TO_CRASHES | unreachable | vocabulary | Failed versus failure and malformed versus corrupt do not match the indexed terms. |
| q18 | LLMF-06A-INFORMATIVE_HUMAN_REVIEW | unreachable | vocabulary | Approved versus approval is not normalized; publication is indexed as review and execution. |
| q20 | BRAS-S033-SENSITIVE_DATA_SANITIZATION_BEFORE_LLM | unreachable | paraphrase | Credential leakage in prompts is expressed as sensitive-input detection and typed placeholders. |
| q20 | SDAE-22-NEVER_LOG_SECRETS | unreachable | vocabulary | Logs versus log/logging does not match; credentials are indexed as passwords, tokens and secrets. |
| q20 | SDAE-28-SAFE_AUDIT_LOGGING | 74 | vocabulary | Shared indexed terms (without) leave the relevant entry below the cutoff at rank 74. |
| q21 | RI-S012-SAFETY_NOT_COMPOSABLE | 34 | vocabulary | Shared indexed terms (combined) leave the relevant entry below the cutoff at rank 34. |
| q22 | BAAS-S007-DEPENDENCY_ANALYSIS_BEFORE_WORKFLOW_CHOI | 69 | vocabulary | Shared indexed terms (dependency) leave the relevant entry below the cutoff at rank 69. |
| q22 | LEH-02A-ORCHESTRATOR_DEFINITION | 57 | vocabulary | Shared indexed terms (dependency) leave the relevant entry below the cutoff at rank 57. |
| q23 | EAIS-11-CORRELATE_REQUESTS_WITH_TRACING | unreachable | paraphrase | Attributing unit consumption is expressed as joining events through trace and span identifiers. |
| q23 | FDSD-10B-STRUCTURED_EVENTS_HIGH_CARDINALITY | unreachable | paraphrase | Per-unit attribution is expressed as dimensions on structured events. |
| q24 | BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE | unreachable | paraphrase | Spent shared allowance is expressed as external quotas, throttling and backpressure. |
| q24 | RI-S005-BACK_PRESSURE_PATTERN | unreachable | paraphrase | Workers stopping together is expressed as downstream slowdown propagating upstream. |
| q25 | BAAA-05B-GRAPH_COST_LATENCY_CAPS | unreachable | paraphrase | Helper process counts are expressed as graph branching and depth limits. |
| q25 | JCIP-07-IMPLICIT_RESOURCE_POOL_LIMITS | unreachable | paraphrase | Helper process bounds are expressed as sizing thread pools against scarce downstream pools. |
| q25 | LEH-05B-RATE_LIMIT_BOUNDED_PARALLEL_GENERATION | unreachable | vocabulary | Bound versus bounded and helper processes versus worker count do not match. |
| q25 | RI-S003-CONTROL_PLANE_SAFEGUARDS | unreachable | paraphrase | Limiting launched helpers is expressed as a cap on resource spawning. |
| q26 | BAAS-S007-MANAGE_RESOURCES_AND_BACKPRESSURE | unreachable | paraphrase | Admission measurements are expressed as load, quotas and adaptive parallelism. |
| q26 | FDSD-10A-FOUR_GOLDEN_SIGNALS | 64 | vocabulary | Shared indexed terms (resource) leave the relevant entry below the cutoff at rank 64. |
| q26 | JCIP-07-IMPLICIT_RESOURCE_POOL_LIMITS | 27 | vocabulary | Shared indexed terms (resource) leave the relevant entry below the cutoff at rank 27. |
| q27 | ADP-11-ESCALATE_WHEN_GOAL_UNMET | unreachable | paraphrase | Explaining blocked work is expressed as unresolved goals and escalation with context. |
| q29 | BAAS-S007-DEPENDENCY_ANALYSIS_BEFORE_WORKFLOW_CHOI | 51 | vocabulary | Shared indexed terms (tasks) leave the relevant entry below the cutoff at rank 51. |
| q29 | PP-06-SHARED_RESOURCES_BEYOND_MEMORY | unreachable | paraphrase | Overlapping modules and tools are expressed as shared files and process-wide resources. |
| q30 | DDIA-01B-SERVICE_API_EVOLUTION_CONTRACTS | 57 | vocabulary | Shared indexed terms (field) leave the relevant entry below the cutoff at rank 57. |
| q30 | DDIA-05A-API_COMPAT_DIRECTIONS | unreachable | vocabulary | Older versus old does not match; schema consumers are indexed as clients and services. |
| q30 | RI-S012-MESSAGES_AS_DATA_NOT_OBJECTS | 69 | vocabulary | Shared indexed terms (schema) leave the relevant entry below the cutoff at rank 69. |
| q30 | SAHP-13-LOOSE_CONTRACT_TRADEOFFS | 92 | vocabulary | Shared indexed terms (schema) leave the relevant entry below the cutoff at rank 92. |
| q31 | MSAD-12B-STRUCTURED_TEST_CASE_RECORDS | unreachable | vocabulary | Tested versus test is not normalized; revision is expressed as version. |
| q31 | PLEP-01B-RERUN_FROM_RUN_ID_TEST | unreachable | vocabulary | Tested versus test is not normalized; evidence binding is expressed as a frozen rerun configuration. |
| q31 | PLEP-01B-VERSION_DATA_NOT_JUST_CODE | unreachable | vocabulary | Tested versus test is not normalized; exact revision is expressed as versioned suites and data. |
| q32 | RI-S012-SAFETY_NOT_COMPOSABLE | 53 | vocabulary | Shared indexed terms (combined) leave the relevant entry below the cutoff at rank 53. |
| q32 | SEAG-14-FIDELITY_DRIVES_LARGER_TESTS | 95 | vocabulary | Shared indexed terms (tests) leave the relevant entry below the cutoff at rank 95. |
| q33 | AIE-03A-FUNCTIONAL_CORRECTNESS_FIRST | unreachable | paraphrase | Deterministic checks versus review is expressed as executable functional correctness. |
| q33 | PLEP-01A-GRANULARITY_FOLLOWS_RISK | unreachable | paraphrase | When extra review is worthwhile is expressed as verification depth following failure severity. |
| q33 | PLEP-10C-GENERATOR_VERIFIER_SPLIT | unreachable | paraphrase | Independent review is expressed as a separate verifier; cost justification is in applicability fields outside the index. |
| q34 | SDAE-10-NARROW_AGENT_FRIENDLY_TASKS | unreachable | vocabulary | The shared unigram task is absorbed into corpus phrases; draft admission is otherwise expressed as concrete tasks without guessing. |
| q34 | SDAE-29-MIDWORK_AMBIGUITY_CHECKPOINT | 24 | vocabulary | Shared indexed terms (task) leave the relevant entry below the cutoff at rank 24. |
| q35 | LLMF-05B-SCHEMA_VALID_NOT_BUSINESS_VALID | unreachable | paraphrase | Structural presence versus meaning is expressed as well-formed calls versus policy validity. |
| q35 | PLEP-01A-LAYERED_EVALUATOR_SELECTION | 19 | vocabulary | Shared indexed terms (checks) leave the relevant entry below the cutoff at rank 19. |
| q36 | PLEP-03-DETERMINISTIC_INTAKE_NORMALIZATION | unreachable | paraphrase | Rejecting memory cruft early is expressed as deterministic required-field and size checks at intake. |
| q36 | PLEP-07B-INFERENCE_INPUT_VALIDATION_BEFORE_ROUTIN | unreachable | paraphrase | Rejecting poor entries early is expressed as completeness and semantic gates before routing. |
| q37 | AIE-08B-DEDUPLICATE_TRAINING_DATA | unreachable | vocabulary | Duplicate versus duplicates and near versus fuzzy do not match; the hashing methods are absent from the question. |
| q38 | ADP-20-DYNAMIC_REPRIORITIZATION | unreachable | vocabulary | Plan versus planning and discovered versus new incidents miss the indexed vocabulary. |
| q38 | ADP-20-PRIORITIZATION_PATTERN_CORE | unreachable | paraphrase | Evidence for interrupting delivery is expressed as explicit ranking criteria before execution. |
| q38 | SDAE-01-REQUIREMENTS_LIMIT_SCOPE | unreachable | paraphrase | Interrupting a fixed delivery plan is expressed as rejecting functionality outside current requirements. |
| q40 | AIE-06B-SANDBOX_CODE_INTERPRETER | unreachable | vocabulary | Executing versus execute is not normalized; evidence commands are indexed as generated code. |
| q40 | BRAS-S022-HARNESS_SANDBOX_SECURITY_BOUNDARY | unreachable | paraphrase | Untrusted evidence commands are expressed as model-generated code and tool attack surfaces. |
| q40 | LLMF-11A-TOOL_CALLS_POLICY_ENGINE | unreachable | paraphrase | Checking supplied evidence commands is expressed as structured policy-validated tool calls. |

## Interpretation and limits

Both triggers support building NF-MV7QZURPHQJ9. The labels contain 92 relevant query/entry pairs; only 15 appear
in the top ten. This is evidence that the current lexical layer is insufficient for these held-out questions,
not evidence that any particular embedding model is better. Compare a proposed hybrid on the same frozen set
and include cost and latency; do not tune it on these labels and call the resulting score a fresh held-out test.

The five coverage gaps are q05, q11, q12, q15 and q19. They are retained in the report and all-query precision,
but excluded from recall and MRR because the relevance denominator is zero. The judged corpus is only ten
percent of the map; neither a gap nor a miss proves the full map lacks the principle. No generation or embedding
quality was measured, and no claim is made about delivery outcomes.

The 40 questions cluster around coordination, safety and delivery. Several share sources or principles, and
partial answers count as relevant. Macro averages weight questions equally; they are not traffic-weighted and
no confidence interval or population-generalization claim is warranted. The independent review found omitted
labels before search, illustrating annotation uncertainty. No post-search label error was identified; that is
a review judgment, not proof the labels are complete. Every miss classification is recorded in
[misses.json](design-map-retrieval/misses.json), with ranks and analyzed term overlap in
[results.json](design-map-retrieval/results.json). Shared generic terms can make a semantically reworded question
lexically reachable, so the conservative paraphrase trigger undercounts such cases. Inflection mismatches and
phrase-token absorption are classified as vocabulary rather than credited to embeddings.

The report’s Results section is generated by the evaluator’s `--markdown` option using the frozen labels and
miss classifications. To verify the offline replay and report section:

```sh
node docs/research/design-map-retrieval/evaluate.mjs /path/to/frozen-map > /tmp/retrieval-results.json
cmp docs/research/design-map-retrieval/results.json /tmp/retrieval-results.json
node docs/research/design-map-retrieval/evaluate.mjs /path/to/frozen-map --markdown
node --test tests/design-map-retrieval.test.mjs
```

The tests recompute metrics from saved ranked codes and labels and pin the rendered Results section to these
artifacts. Replaying retrieval itself requires the external frozen corpus; CI deliberately uses small fixtures
and the committed rankings. Heading checks establish presence only. The independent label review and this
limitation belong in the PR’s substantive review.

## Frozen hybrid comparison registration

RS-MV82KBJH6R1B. The development set selected **intfloat/e5-base-v2 hybrid plus
cross-encoder/ms-marco-MiniLM-L-6-v2 reranking of the top fifty fused candidates**
([development selection](design-map-dev.md)). This configuration is fixed before the frozen run.
The hybrid-only row is a predeclared diagnostic ablation of that same run, not another model-selection round.
The BM25 comparator is the original recorded result above; it is not recomputed with newer ranker bytes.

The [comparison freeze](design-map-retrieval/comparison-freeze.json) records the model revisions and cached
asset hashes, Python/package versions, query and label bytes, original baseline bytes, and the evaluator and
retrieval dependencies. It extends the original freeze without replacing any original artifact or result.
E5 uses `query: ` and `passage: ` prefixes; fusion remains reciprocal rank with k=60. Only the original 1,099
held-out entries are candidates, so BM25 term statistics and vector ranking use the same judged universe.
The source map remains at `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`.

The existing evaluator's `--compare` mode copies only held-out entry bytes to scratch storage and builds one
float32 index there. It uses the production resident search and rerank functions, refusing stale inputs,
fallback, scoring errors and provider restarts. The source map and its live index are never written. Runtime
and input identities are checked before and after inference; an output directory within the source map is
refused. The exclusive output directory records the attempt and each completed query before final metrics.
A failed or interrupted attempt must be reviewed, not restarted automatically.

CPU inference uses one thread, matching the adopted resident deployment's thread policy. One synthetic
warmup query, `Offline retrieval warmup.`, precedes measurement. Each frozen question then produces one
fused ranking and one reranked version of that ranking. Reranking changes only its top fifty; the tail remains
available for untruncated reciprocal rank. Embedding/index wall time, cold warmup, and all forty per-query
hybrid and combined timings are recorded separately. Model inference is offline with no billed provider
requests; local hardware and electricity costs are not estimated. Timing on this shared machine is descriptive.

The one authorized measurement uses the cached Python environment and a **new output directory outside the
source map**, from the repository root:

```sh
node docs/research/design-map-retrieval/evaluate.mjs --compare "$MAP_DIR" "$PYTHON" "$NEW_OUTPUT_DIR"
```

`PYTHON` is the executable in the prepared environment; `HF_HUB_CACHE` may identify its cached model directory
(default: the standard Hugging Face hub cache). Other cache overrides and Python injection settings are not
inherited. This command is a recorded experiment, not an invitation to tune against repeated held-out runs.
For future replay, check out the comparison registration's exact implementation; the original baseline replay
above still requires its original tooling bytes. CI verifies saved metrics without loading external models.

## Frozen hybrid comparison results

Registration commit `520adac` precedes the single run on 2026-10-15 (Australia/Sydney;
2026-10-14 17:07–17:08 UTC). **No labels or settings changed after this run.**
The chosen configuration remains e5 hybrid with MiniLM reranking; the hybrid-only row does not select a new
configuration. All forty questions completed, with 35 answerable and the same five coverage gaps as BM25.
[comparison.json](design-map-retrieval/comparison.json) preserves both complete rankings, metrics, misses,
per-query timings and artifact identities; [the attempt record](design-map-retrieval/comparison-attempt.json)
binds the start time to the freeze. The evaluator and original baseline, query and label files remain unchanged
after registration.

### Frozen comparison metrics

| Ranker / population | P@5 | R@5 | P@10 | R@10 | MRR |
|---|---:|---:|---:|---:|---:|
| BM25 (recorded), answerable | 0.0457 | 0.0714 | 0.0429 | 0.2152 | 0.1492 |
| BM25 (recorded), all forty | 0.0400 | — | 0.0375 | — | — |
| hybrid, answerable | 0.0800 | 0.1819 | 0.0686 | 0.2867 | 0.2515 |
| hybrid, all forty | 0.0700 | — | 0.0600 | — | — |
| hybrid + rerank (chosen), answerable | 0.1086 | 0.2595 | 0.0857 | 0.3700 | 0.3066 |
| hybrid + rerank (chosen), all forty | 0.0950 | — | 0.0750 | — | — |

| Query | hybrid P@5 | R@5 | P@10 | R@10 | RR | rerank P@5 | R@5 | P@10 | R@10 | RR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| q01 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 0.5000 | 0.6000 | 1.0000 | 0.3000 | 1.0000 | 1.0000 |
| q02 | 0.2000 | 0.2500 | 0.2000 | 0.5000 | 1.0000 | 0.4000 | 0.5000 | 0.3000 | 0.7500 | 1.0000 |
| q03 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0476 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0435 |
| q04 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0294 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0217 |
| q05 | 0.0000 | — | 0.0000 | — | — | 0.0000 | — | 0.0000 | — | — |
| q06 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0095 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0095 |
| q07 | 0.0000 | 0.0000 | 0.1000 | 0.2500 | 0.1250 | 0.0000 | 0.0000 | 0.1000 | 0.2500 | 0.1000 |
| q08 | 0.2000 | 0.3333 | 0.2000 | 0.6667 | 1.0000 | 0.2000 | 0.3333 | 0.2000 | 0.6667 | 1.0000 |
| q09 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0213 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0909 |
| q10 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 0.5000 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 0.3333 |
| q11 | 0.0000 | — | 0.0000 | — | — | 0.0000 | — | 0.0000 | — | — |
| q12 | 0.0000 | — | 0.0000 | — | — | 0.0000 | — | 0.0000 | — | — |
| q13 | 0.2000 | 0.3333 | 0.2000 | 0.6667 | 0.5000 | 0.2000 | 0.3333 | 0.2000 | 0.6667 | 0.5000 |
| q14 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0080 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0080 |
| q15 | 0.0000 | — | 0.0000 | — | — | 0.0000 | — | 0.0000 | — | — |
| q16 | 0.2000 | 1.0000 | 0.1000 | 1.0000 | 0.5000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0357 |
| q17 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0833 | 0.2000 | 1.0000 | 0.1000 | 1.0000 | 0.2500 |
| q18 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0227 | 0.2000 | 1.0000 | 0.1000 | 1.0000 | 0.2500 |
| q19 | 0.0000 | — | 0.0000 | — | — | 0.0000 | — | 0.0000 | — | — |
| q20 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0667 | 0.4000 | 0.6667 | 0.2000 | 0.6667 | 0.5000 |
| q21 | 0.4000 | 0.6667 | 0.2000 | 0.6667 | 0.2500 | 0.2000 | 0.3333 | 0.2000 | 0.6667 | 0.5000 |
| q22 | 0.0000 | 0.0000 | 0.2000 | 1.0000 | 0.1429 | 0.2000 | 0.5000 | 0.2000 | 1.0000 | 0.2500 |
| q23 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0019 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0019 |
| q24 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0370 | 0.2000 | 0.5000 | 0.1000 | 0.5000 | 1.0000 |
| q25 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0093 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0093 |
| q26 | 0.0000 | 0.0000 | 0.1000 | 0.3333 | 0.1250 | 0.0000 | 0.0000 | 0.1000 | 0.3333 | 0.1667 |
| q27 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0526 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0256 |
| q28 | 0.2000 | 1.0000 | 0.1000 | 1.0000 | 0.5000 | 0.2000 | 1.0000 | 0.1000 | 1.0000 | 1.0000 |
| q29 | 0.0000 | 0.0000 | 0.1000 | 0.5000 | 0.1429 | 0.0000 | 0.0000 | 0.1000 | 0.5000 | 0.1667 |
| q30 | 0.2000 | 0.2000 | 0.1000 | 0.2000 | 0.5000 | 0.0000 | 0.0000 | 0.1000 | 0.2000 | 0.1000 |
| q31 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0217 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0303 |
| q32 | 0.2000 | 0.3333 | 0.2000 | 0.6667 | 1.0000 | 0.2000 | 0.3333 | 0.1000 | 0.3333 | 0.5000 |
| q33 | 0.2000 | 0.2500 | 0.1000 | 0.2500 | 1.0000 | 0.2000 | 0.2500 | 0.1000 | 0.2500 | 1.0000 |
| q34 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0625 | 0.0000 | 0.0000 | 0.1000 | 0.5000 | 0.1250 |
| q35 | 0.2000 | 0.3333 | 0.2000 | 0.6667 | 0.2500 | 0.0000 | 0.0000 | 0.1000 | 0.3333 | 0.1429 |
| q36 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0088 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0088 |
| q37 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0066 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0066 |
| q38 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0032 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0032 |
| q39 | 0.2000 | 1.0000 | 0.1000 | 1.0000 | 0.2500 | 0.2000 | 1.0000 | 0.1000 | 1.0000 | 0.5000 |
| q40 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0227 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0526 |

### Measured cost

Candidate embedding and float32 index write: **26.205 s**; 3420053 bytes; 768 dimensions.
Cold warmup (separate synthetic query): hybrid 3349.7 ms; reranker 3040.5 ms.

| Query path | Total, forty (ms) | p50 (ms) | p95 (ms) |
|---|---:|---:|---:|
| hybrid | 1236.8 | 30.2 | 33.3 |
| hybrid + rerank | 12679.9 | 317.2 | 346.6 |

Measured on an Apple M1 Pro CPU, using Python 3.13.14, sentence-transformers 6.1.0, transformers 5.19.0 and
torch 2.14.1, with one compute thread. Cold model loading is excluded from warm query percentiles and
reported separately above. Combined timings add the reranker to that query's single hybrid retrieval;
the two rows are not separate timed sweeps. All forty queries, including the five coverage gaps, contribute
to the timing samples. Provider charges are **$0**; electricity and machine amortization are unpriced.

### Interpretation of the held-out comparison

The chosen hybrid + rerank configuration improves answerable macro R@10 from **0.2152 to 0.3700**
(+0.1548 absolute) and MRR from **0.1492 to 0.3066** (+0.1575). Hybrid alone reaches R@10 **0.2867**
and MRR **0.2515**; reranking improves both on this fixed comparison. Recall nevertheless remains far below
the original 0.8 adequacy threshold. This supports the development choice relative to the lexical baseline
on these labels, without establishing that retrieval is sufficient or that generation/delivery quality improves.

Do not generalize the development set's known-item scores to this multi-relevance result. The same
annotation uncertainty, clustered source questions, ten-percent candidate universe and lack of a traffic
sample described above still apply. No new hypothesis test, tuning, model choice or label correction is made
from this run. Future tuning needs development data and a new independently frozen test set.

### Source integrity and verification

The evaluator's source-map hash, split, query, label, baseline, runtime/model and ranker-byte checks all passed.
The broader [directory audit](design-map-retrieval/source-integrity.json) found **21,003 unchanged regular
files**, including all entries, `map.json` and live indexes. One other file changed: the coordinating dispatcher's
existing `codex-runs/RS-MV82KBJH6R1B/exec.jsonl` transcript, which records this running session. The audit
therefore does **not** claim byte-for-byte identity for the entire directory. The Python environment was
excluded from that directory snapshot; providers disable bytecode writes. No retrieval input changed, no
index was built in the source folder, and the audit observation did not trigger a second run.

Verify the committed arithmetic and generated report without querying the frozen set again:

```sh
node --test tests/design-map-retrieval.test.mjs
grep -q 'hybrid' docs/research/design-map-retrieval.md
```

These tests recompute every metric from the saved codes, check candidate membership and unchanged
reranked tails, and bind the rendered table and costs to the artifacts. Fixture tests exercise stale-input
refusals, production hybrid retrieval/reranking and failed-provider behavior; they do not use frozen queries.
