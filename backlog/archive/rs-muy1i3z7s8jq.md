---
id: RS-MUY1I3Z7S8JQ
title: Evaluate bounded model routing for factual work without losing quality or cache reuse
type: RS
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - RS-MUY1I3NC2TOF
  - RS-MUY1I3VASYM1
  - RS-MUW7E1HTO828
  - NF-MUW7E3BY1O7Q
  - EN-MUXKKWN33GG3
blocked_reason: null
created: 2026-10-07
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Classify artifact lookup, factual summarization and judgment/escalation tasks with examples and expected handling. Preserve authority for questions, freezes, scope decisions and grants; compare code-only handling with separate bounded sessions and session-start routing. Do not downgrade a running reasoning conversation by default. The report contains a \"Eligible work\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/bounded-model-routing.md && grep -q '^## Eligible work$' docs/research/bounded-model-routing.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Define a model/brief comparison using RS-MUY1I3NC2TOF outcomes and RS-MUY1I3VASYM1 cache costs, including accuracy, abstention/escalation, repair/retry cost, latency and cold-cache penalties. Recheck current provider facts only when needed; record dates and distinguish emulated research savings from observed outcomes. The report contains a \"Evaluation\" section."
    check:
      command: "test -f docs/research/bounded-model-routing.md && grep -q '^## Evaluation$' docs/research/bounded-model-routing.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Produce enable/disable/no-evidence recommendations and a bounded future experiment with caps and fallbacks. Missing baseline is a valid documented limitation. No automatic routing change, new provider purchase, paid comparison or grant widening is authorized. The report contains a \"Recommendation\" section."
    check:
      command: "test -f docs/research/bounded-model-routing.md && grep -q '^## Recommendation$' docs/research/bounded-model-routing.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/bounded-model-routing.md && node --test tests/chain-usage.test.mjs tests/plan-limits.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Explore the deferred cheaper factual-answer experiment and model-aware use of Orbit's guidance. Distinguish existing quota steering from routing based on demonstrated task quality; deterministic artifact reads remain the first option.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/bounded-model-routing.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

docs/PROGRAM.md:1548,1554; docs/research/program-caching.md:164-180,257-276; chain/transports/run-dir.mjs; https://huggingface.co/blog/is-it-agentic-enough ; https://arxiv.org/html/2609.28919v2 .

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

RS-MUY1I3NC2TOF, RS-MUY1I3VASYM1, RS-MUW7E1HTO828, NF-MUW7E3BY1O7Q, EN-MUXKKWN33GG3. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.

## Exploration findings recorded 2026-10-08

The operator asked whether Orbit could add and remove models so its project managers can delegate substantial,
low-complexity work to inexpensive open-weight models, including endpoints hosted on rented GPUs. The findings
below preserve that exploration for this task. They are research inputs and proposed follow-ups, not a completed
report, a routing-policy decision or authorization to implement, rent infrastructure or run a paid experiment.
The task's scope, dependencies and acceptance criteria still apply.

### Repository observations

Inspected revision: `3d7c779612ad4afd02f926c915f75d1d1d640484`. Paths and behavior in this subsection refer to that
revision; recheck them before implementation.

| Observation | Repository evidence | Implication |
|---|---|---|
| Dispatch already checks ownership, dependencies and competing work. | `ops/hand_out.mjs`, `handOut`; `docs/ADAPTER.md`. | Reuse this eligibility gate before model selection; model routing must not bypass it. |
| Batch plans have strict validation, scope and budgets, but their engine block accepts only `model`. | `chain/plan-check.mjs`, `checkPlanObject`. | Adding provider or worker selection requires a deliberate schema extension; an arbitrary extra config key is currently rejected. |
| Automated batch workers explicitly launch `claude -p`; interactive task dispatch has separate Claude and Codex paths. | `chain/launch-agent.sh`; `ops/agents.zsh`, `_task_pick`. | Changing a batch model name alone does not create a general inference backend. |
| Batch readiness selects Claude quota, and headroom supports the named Claude/Codex accounts. | `chain/ready.mjs`; `chain/headroom.mjs`, `judgeHeadroom` and `modelAdvice`. | A new backend needs capacity and budget accounting for the actual inference provider, independent of the CLI running it. |
| Chain usage reads Claude transcript records and estimates cost from a model-price table; unknown prices remain null. | `chain/usage.mjs`; `chain/prices.json`. | Add normalized provider usage and separate GPU rental accounting; missing prices must not become zero. |
| The program design already separates cheaper factual answering from capable-model decisions and defers self-hosted routing until an engine exists. | `docs/PROGRAM.md`, paragraphs beginning "The research's self-hosted engine row" and "Which messages take the cheaper model"; `docs/research/program-caching.md`, "Protocol/model selection". | A bounded helper is compatible with the existing design; authority over scope, architecture and grants stays with the capable program/operator. |

The exploration ran `node --test tests/plan-check.test.mjs tests/headroom.test.mjs tests/chain-usage.test.mjs`:
36 tests passed. These existing fixtures establish current validation, headroom and accounting behavior. They do
not measure live-model quality, endpoint compatibility or savings, and do not fulfill this task's report criteria.

### Proposed integration

Recommendation to evaluate: retain the capable PM and introduce a model registry plus a bounded worker interface.
Start with a hosted open-weight API; allow a rented vLLM endpoint behind the same interface later if measurements
justify it. A first worker can receive a fixed input bundle and return a structured artifact or proposed patch,
without a general shell or an autonomous coding session. Claude and Codex PMs could invoke it through Orbit while
keeping their own model and session unchanged.

Keep three identities distinct: the model, its hosting provider/account, and its execution runtime. For example,
Codex running against a rented vLLM server uses the server's inference capacity, not the Codex subscription quota.
A registry entry would record an exact model identifier, endpoint, credential reference, API capabilities,
context and concurrency limits, pricing basis and enabled state. Project configuration would name permitted
entries and task routes. Keep secrets outside committed configuration, and apply endpoint/credential settings
only to the intended worker rather than globally changing the PM's environment.

An `orbit models` interface with `add`, `list`, `check`, `disable` and `remove` is proposed, not shipped. A capability
check should exercise the features required by the worker contract, not merely list model names. Disabling should
stop new dispatches. Removal should reject unresolved references from active work or routing configuration;
historical runs should retain their resolved model and routing snapshot. Removing a model entry must not be
confused with shutting down a billed GPU instance: infrastructure lifecycle management is a separate capability.

The proposed flow is: capable PM plans -> Orbit validates scope and budget -> code routes -> bounded worker
returns an artifact -> Orbit checks the result -> PM reviews and integrates it. Existing eligibility, worktree,
grant and publication rules continue to govern the parent work. A worker result does not itself grant permission
to push, merge, change scope or dispatch additional work.

| Candidate work | Initial handling to evaluate |
|---|---|
| Formatting, known transformations, status lookup | Existing deterministic tools first. |
| Extracting facts from supplied artifacts | Workhorse model, with evidence references checked against the inputs. |
| Generating fixtures or boilerplate from an explicit specification | Workhorse model, restricted output paths and approved acceptance checks. |
| Architecture, unclear bugs, security-sensitive changes | Capable model. |
| Missing specifications, contradictory evidence, unknown task types | `needs_review`; no automatic execution. |

Backlog categories such as `CH`, `BF` and `DO` are too broad to establish eligibility. Define specific delegation
operations and version their routing table in project configuration. The PM supplies the task type; deterministic
code checks that the requested operation, paths and capabilities are permitted. Do not initially add another
model just to choose the worker. If fuzzy classification is later evaluated, self-reported confidence must not
serve as the sole execution gate; measure incorrect acceptance and escalation on labeled cases.

Each task contract should bind the parent task, operation, permitted inputs/output paths, acceptance-check
identifiers, budget and deadline. Validate results at runtime, reject unexpected fields and out-of-scope changes,
and independently run the approved checks. Cap attempts and output size; exhausted retries or unavailable
providers should produce an explicit failure/review outcome, with any paid fallback covered by recorded policy
and budget. Accept `completed`, `no_change`, `needs_review` and `failed` outcomes; an empty delegation list is also
valid and should simply launch no helper.

Schema conformance is not semantic correctness. A valid patch can still make an architectural change or introduce
a defect inside an allowed file. The routing function is deterministic, but the PM's task label can be wrong.
Inspect actual artifacts/diffs, retain PM review and use an isolated execution boundary for any future worker
that runs tools. Orbit's existing JavaScript can perform runtime JSON Schema validation; neither a Python service
nor a TypeScript migration is required, and TypeScript types alone would not validate incoming model responses.

### External facts checked 2026-10-08

These are dated documentation observations, not measured Orbit performance. Recheck versions, prices and model
availability before a pilot.

| Question | Finding and primary source |
|---|---|
| Can gpt-oss-120b fit an A100 80 GB? | Current vLLM documents that it fits using its Ampere/Marlin implementation. Throughput, usable context and concurrency still need measurement. [vLLM GPT-OSS recipe](https://docs.vllm.ai/projects/recipes/en/latest/OpenAI/GPT-OSS.html). |
| Does "Qwen 3.5" identify a suitable single-GPU model? | Select an exact variant: the family includes [Qwen3.5-35B-A3B](https://huggingface.co/Qwen/Qwen3.5-35B-A3B) and [Qwen3.5-397B-A17B](https://huggingface.co/Qwen/Qwen3.5-397B-A17B). Calculating four-bit storage for 397 billion parameters gives roughly 199 GB before overhead; active parameter count is not total weight storage. |
| Do Claude Code and Codex use the same wire protocol? | Claude Code uses Anthropic Messages; the current Codex custom-provider reference specifies Responses. [Claude gateway documentation](https://code.claude.com/docs/en/llm-gateway), [Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference). An "OpenAI-compatible" label alone is insufficient. |
| Is LiteLLM mandatory? | No. vLLM documents direct [Codex](https://docs.vllm.ai/en/latest/serving/integrations/codex/) and [Claude Code](https://docs.vllm.ai/en/latest/serving/integrations/claude_code/) integrations. LiteLLM can supply [Anthropic Messages translation](https://docs.litellm.ai/docs/anthropic_unified) and a [Responses-to-Chat-Completions bridge](https://docs.litellm.ai/docs/response_api); its custom-endpoint bridge may require explicit configuration. Test the exact server/model/runtime combination. |
| Is Claude Code with non-Claude models officially supported? | Anthropic explicitly says it does not support routing Claude Code to non-Claude models through gateways. Third-party integration instructions do not change that support boundary. [Anthropic documentation](https://code.claude.com/docs/en/llm-gateway). |
| Can inference constrain structured output? | vLLM documents JSON Schema constrained output. Orbit must still validate the returned data and its meaning against the task. [vLLM structured outputs](https://docs.vllm.ai/en/latest/features/structured_outputs/). |

### Economics and evaluation

Published prices checked on that date, in USD:

- Hosted gpt-oss-120b on Groq: $0.15 per million input tokens and $0.60 per million output tokens.
  [Groq model/pricing table](https://console.groq.com/docs/models).
- RunPod lists A100 80 GB instances at $1.59/hour, with storage charged separately.
  [RunPod pricing](https://www.runpod.io/pricing).
- Vast prices depend on marketplace offers; interruptible instances can be reclaimed. A quoted $1/hour is not
  a guaranteed rate or availability commitment. [Vast pricing](https://vast.ai/pricing).

Illustrative arithmetic, not a benchmark: 10 million input tokens plus 2 million output tokens costs $2.70 at the
listed Groq rates, equivalent to approximately 1.7 A100 rental hours at RunPod's listed rate. Self-hosting must
finish equivalent work within the affordable rental time after startup, idle time, storage and retries are
accounted for. A low hourly GPU price alone does not establish savings. Compare cost per accepted task, including
planning, cache effects, review, repair and fallback. Where premium usage is subscription-based, delegation may
buy headroom and throughput while adding a new cash expense rather than reducing an existing bill.

Suggested follow-up sequence, subject to this task's evidence and a separately authorized implementation/pilot:

1. Implement a registry and one bounded API worker with strict contracts, capability checks, cancellation and
   usage/budget accounting. Keep the existing PM workflow as the source of authority.
2. Compare approximately 30-50 representative tasks with current handling, including ambiguous and no-work
   cases. Set spend, attempts, concurrency and time caps before starting. Measure first-pass acceptance,
   incorrect acceptance, escalation, scope violations, latency and total cost including premium repair; do not
   claim savings from token price alone.
3. Expand to sandboxed coding workers and rented vLLM infrastructure only after evidence supports particular
   task categories and sustained demand. GPU provisioning, interruption recovery and shutdown need their own
   lifecycle design and limits.

No live-model comparison, GPU rental or paid request was performed during this exploration. Orbit-specific
quality, throughput and savings remain unmeasured. The 36 fixture tests above do not close those evidence gaps.

## Agent decisions

Agent decision (2026-10-08, yolo): the open-weight and rented-GPU facts recorded above were not rechecked; the
report cites them as recorded and rests its recommendation on Orbit's own evidence (no factual question asked in
any local run; code-first and warm-fork costs). Why: the decision comes before any backend choice, and AC2 asks to
recheck provider facts only when needed. Alternatives: recheck every listed price and integration page (cost
without effect on the recommendation).

Agent decision (2026-10-08, yolo): local run and program logs were read for event names and fields only, no
transcript text. Why: the volume of `question` and `answer` events is the evidence the recommendation needs, and
the privacy rule excludes transcripts. Alternatives: no local evidence (the volume claim would be unsupported).
