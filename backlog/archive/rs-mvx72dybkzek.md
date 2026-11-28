---
id: RS-MVX72DYBKZEK
title: "Research the Router question: evidence, model pools and build-or-buy fit for Orbit"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-01-do-we-have-an-intelligent-model-router-we-are-ad.md" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-routing.md has a 'Investigation plan' section. One agent owns a shared evidence matrix and all four research phases: first survey academic evidence and leading approaches/products without filtering for current Orbit fit; then investigate model pools and learning; then assess build/buy/adapt under Orbit unchanged, targeted adjustment and substantial rework; finally reconcile findings into research conclusions and specification inputs. Define search/stop rules and candidate objectives without fixing weights prematurely. The Coverage map must account for every detailed question below. Preserve primary sources, versions, access gaps and current/proposed distinctions. Do not require a final specification, runnable experiment brief or implementation/delivery plan; those follow completed research and specification design. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Investigation plan$' docs/research/model-routing.md && grep -q '^## Coverage map$' docs/research/model-routing.md && test -f chain/harnesses.mjs && test -f ops/backlog_ledger.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Orbit boundary' section. After the external landscape and pool evidence are established, map manual/headless dispatch, BATCH and native subagent selection against current code. Identify control of host/model/effort, tools, context, resume, credentials and quota; distinguish API request routing from whole-agent selection. For each leading alternative, assess three explicit scenarios: Orbit unchanged, targeted adjustments, and substantial rework. State what would change, expected benefits, integration/maintenance costs and uncertainties. Distinguish true external constraints, replaceable technical choices and prior operator policy decisions that would need reconsideration; current incompatibility alone must not remove a strong alternative from the research. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Orbit boundary$' docs/research/model-routing.md && test -f chain/harnesses.mjs && grep -q 'The registry chooses nothing' chain/harnesses.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Options and economics' section. Compare a bounded shortlist covering hosted quality routing, open-source quality routing, operational gateways, minimal custom policy and hybrid. Cite official docs/source/releases and access dates. Compare pool/effort control, override, decision visibility, feedback/export, failure behaviour, maintenance, licence and data handling. Distinguish advertised claims from verified capabilities. Verify quoted current prices; separate metered spend from subscription quota, and include router/judge/training/retry/cache costs. Estimate build/integration/maintenance in relative effort, not time. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Options and economics$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Recommendation and sensitivity' section. Use the landscape, empirical and pool findings to compare build/buy/adapt/hybrid/defer under each Orbit-fit scenario. Give conditional rankings, strongest alternatives, disqualifiers, lock-in/exit path and sensitivity to workload, volume, quality requirements and prices. Identify integration boundaries, feasibility evidence and qualification questions at design level. No architecture choice, runnable qualification protocol or delivery sequence is required. Do not treat vendor benchmarks as Orbit evidence or assume the least disruptive option is best. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Recommendation and sensitivity$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC5
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Evidence and integration' section. Provide a claim/source table with dates/versions, unresolved questions for synthesis and conflicts with prior native-harness/admission decisions. A product that requires owning inference cannot be described as a drop-in session selector without proof. Incomplete evidence can justify defer; a paid trial is not required to complete the report. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Evidence and integration$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC6
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Search and coverage' section. Begin with the academic and solution landscape before applying Orbit compatibility filters. Record date, queries, inclusion/exclusion rules and the paper-index revision/date. Read original papers/source for decisive claims. Cover static rules, learned pre-generation routing, post-generation escalation/cascades, online/contextual-bandit learning, reasoning-budget/effort control and agent/role/trajectory routing. Identify leading published approaches and available hosted/open-source implementations on their own merits. Include representative empirical studies and contradictory/negative evidence per family; state missing evidence. Distinguish peer-reviewed work, preprints, vendor studies and production maturity. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Search and coverage$' docs/research/model-routing.md && test -f ops/backlog_ledger.mjs && grep -q 'const groupKey' ops/backlog_ledger.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Evidence matrix' section. For each included study record exact model pool/versions/efforts, routing unit/workload, training/label needs, held-out splits, objectives/baselines, effects and reported uncertainty, full cost accounting, and live versus replay/simulation evidence. Verify sample definitions and reproducibility assets; flag leakage, judge/selection bias, workload shift and excluded router/training costs. Identify best-supported alternatives by workload and quality/cost/latency trade-off; do not invent a single best-in-class winner from incomparable benchmarks. Keep external merit distinct from later Orbit-fit rankings. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Evidence matrix$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC8
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Transfer to Orbit' section. Assess transfer to long tool-using repository tasks, native harnesses, manual dispatch and subagents. Distinguish model choice from effort/token-budget choice and session-start from mid-trajectory decisions. Assess accepted work and repair costs versus call-level scores. Label supported conclusions, hypotheses and unknowns. Compare simple static rules and current defaults/quota guidance before recommending learned selection. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Transfer to Orbit$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC9
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Research conclusions' section. Identify evidence-backed leading approaches, unsupported claims, contradictory results and unresolved comparisons, with primary URLs and precise sections/tables. Carry pool/admission questions into phase 2 and defer Orbit-fit exclusions to phase 3. Revisit these conclusions after all phases, explicitly identifying evidence that changed them. A justified finding that no winner can yet be selected is acceptable. Identify what evidence would discriminate alternatives without producing an executable experiment plan. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Research conclusions$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC10
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Pool evidence' section. Review primary evidence on pool size, capability/error complementarity, correlated failures, dominated candidates, specialist coverage and unseen-model generalisation. Separate pool identity, size and algorithm effects. Explain assumptions under which an oracle can ignore an added candidate versus finite-data learned routing. Do not claim a universal optimum or equal importance of pool and algorithm without evidence. Record counts, workloads, costs, limits and citations. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Pool evidence$' docs/research/model-routing.md && test -f ops/backlog_cli.mjs && grep -q 'ACTUALS_FIELDS' ops/backlog_cli.mjs"
      expected_exit: 0
  - id: AC11
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Configuration and compatibility' section. Define proposed comparison units across harness, hosted provider, exact model/version and reasoning effort, distinguishing labels from applied settings and unknown/default effort. Assess whether effort choices improve coverage or fragment sparse evidence. Separate hard tool/context/resume/permission requirements from learned suitability. Treat Jev's decision/reranking role separately from Beam's execution role; distinguish registration from qualification. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Configuration and compatibility$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC12
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Admission and learning' section. Compare prequalification, offline calibration, shadow recommendations, bounded online exploration and combinations. Analyse cold start, delayed/noisy acceptance/CI feedback, abandoned/rejected work, missing counterfactual outcomes, selection bias and exploration regret. Propose admission, promotion, per-kind eligibility, budgets/stops, fallback, drift checks and retirement options. Explain what can transfer to a new model versus requiring direct tests. Reconcile Orbit's current gate rather than silently weaken it. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Admission and learning$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC13
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Pool evaluation questions' section. Identify how later evaluation could separate portfolio gains from selector gains: workload/split/budget control, nested versus complementary pools, fixed versus retrained selectors with training data/cost accounted for, static and best-single baselines, and oracle ceilings only where full outcomes exist. State required data, uncertainty, held-out/time-split controls and the evidence needed for promotion/stopping decisions. Compare small and broader roster alternatives without prescribing an unevaluated model list. Preserve these as design/evaluation requirements and unresolved methodological choices; do not freeze exact arms, budgets or a runnable protocol during research. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Pool evaluation questions$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC14
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Decision and conflicts' section. After the research phases, reconcile conflicting findings across methods, pool and build/buy fit. Give conditional research recommendations or no-change/defer, with evidence/limitations, alternatives, sensitivity and relative integration/maintenance effort under all three Orbit scenarios. Identify any prior native-harness/admission decisions a stronger design would require revisiting. Record unresolved questions for specification design. Distinguish synthesis of evidence from synthesis into a delivery plan: the latter is deferred until research and specification design are complete. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Decision and conflicts$' docs/research/model-routing.md && test -f chain/plan-check.mjs && grep -q 'reasoning_effort' chain/plan-check.mjs"
      expected_exit: 0
  - id: AC15
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Evaluation design requirements' section. Document what a defensible later evaluation must specify and why: eligible work and granularity for manual/BATCH versus native subagents; baseline/candidate configurations; train/calibration/test or time splits; task/role strata; assignment, labels and independent outcomes; separation of algorithm/pool effects. Retain comparison with current defaults/quota, best fixed eligible configuration and simple rules. Identify accepted-work quality, defects, repairs/retries, abstentions, cost/quota, latency and router/judge/training/context/cache overhead measures. Assess data and sample-size/power or sequential-method requirements and uncertainty. State what can be supported now versus what specification work or further research must settle; do not fabricate exact configurations, sample sizes, thresholds or an execution-ready experiment. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Evaluation design requirements$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC16
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Controls and observability' section. Identify design requirements and evidence-backed alternatives for budgets, quality/non-inferiority/promotion criteria, failures/stops, fallback, override and rollback. Keep unresolved numeric thresholds open rather than selecting them to complete a plan. Identify requested/actual harness/host/model/version/effort, reason/policy version, override/outcome data and unknown historical fields. Assess selective feedback, counterfactual gaps, drift, cache/context continuity and subagent authority. Mark any record/schema changes as proposed design questions; no launch stages or implementation sequence are required. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Controls and observability$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC17
    done: true
    text: "Review item: docs/research/model-routing.md has a 'Specification handoff' section. Produce a coherent research handoff for subsequent specification design: supported requirements, alternatives, conflicts, unknowns and the evidence/decisions needed to resolve them. Preserve the automatic-with-override direction. Explain whether research is sufficient to begin specification or what consequential gaps remain, without forcing a go decision. Preserve experiment, validation, pass/fail/inconclusive, budget and rollback questions in a deferred-planning checklist. Do not produce a runnable experiment brief, implementation task breakdown, dependency plan or delivery roadmap here. One combined delivery plan belongs after the research and specification design are complete; do not mint or dispatch follow-ups automatically. Mark proposed interfaces/policies as proposed and pair current repository claims with code evidence. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Specification handoff$' docs/research/model-routing.md"
      expected_exit: 0
  - id: AC18
    covers: suite-green
    text: "The whole suite passes, including tests/scan.test.mjs and tests/operator-docs.test.mjs. Keep suite-green pending until final PR head required ci-ok passes; record run id, head SHA and result in the PR body under AGENTS.md."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a19adf-7a7a-7b92-ad43-1530dbcf206b, usage: { input: 294016, cache_read: 4664960, output: 31379 } }
---

One agent owns the overall Router question: how should Orbit automatically select an appropriate harness, hosted provider, model and reasoning effort, with operator override, for manual/BATCH work and native subagents? Investigate before choosing an architecture. Preserve a coherent argument across build/buy, empirical routing methods, the candidate pool and design/evaluation requirements. Do not dispatch these as independent studies or delegate ownership of the four phases to separate agents.

Deliver one integrated report at `docs/research/model-routing.md`. It contains research conclusions, Investigation plan, Coverage map, source/evidence register, specification inputs and every criterion-named section. A research investigation plan is required; a final specification or implementation/delivery plan is not. Supporting tables can live in the same report. The four phases below are a sequence within this task, not subtasks or prerequisites. The owner revisits earlier findings when later evidence changes their assumptions. No paid experiments or implementation are included.

## Integrated investigation plan

**Set up a neutral research frame.** Start from the problem and candidate objectives: accepted-work quality, defects, repair effort, spend, subscription quota and latency. Record current Orbit facts as context, not an eligibility filter. Do not fix the architecture, pool size, effort policy or objective weights. Maintain one question/claim/evidence/implication table, search protocol and explicit uncertainty register. Existing policy decisions remain in force operationally, but research may compare the consequences of revisiting them.

**1. Survey the field and establish leading options (AC6–AC9, landscape portion of AC3).** Read the survey and primary studies, trace references and examine available implementations/products. Cover the complete method families listed in AC6, including effort and multi-agent routing. Compare on each study's own workload and quality/cost/latency frontier, reproducibility and maturity; record contradictory and negative evidence. Identify best-supported alternatives by use case rather than a universal champion. Do not reject an approach because Orbit cannot currently run it. This phase produces the external evidence matrix and candidate landscape, not a purchase or architecture decision.

**2. Investigate the pool and learning problem (AC10–AC13).** Study size, composition, complementary capabilities, correlated errors, effort configurations and data requirements jointly with the leading methods. Compare prequalification, calibration, shadow evaluation, bounded online learning and combinations; examine cold start, incomplete feedback/counterfactuals, exploration regret, drift and retirement. Separate specialised decision models from execution workers. Identify evaluation controls needed to distinguish pool gains from algorithm gains without freezing experiment arms or thresholds. Feed the findings back into the landscape and expose any unresolved empirical questions.

**3. Assess Orbit fit and build/buy/adapt choices (AC2–AC5, AC8).** Apply the accumulated evidence to three explicit scenarios for each serious candidate: Orbit unchanged, targeted adjustments, and substantial rework. Re-check launch/ledger code at this point. Identify what changes and why, prospective benefits, integration/maintenance burden, pricing/licence/data constraints, override/observability and risks/unknowns. Distinguish technical constraints from reversible design choices and operator policy decisions. Preserve strong external candidates even if they require rework; equally, do not assume rework is justified. Give conditional rankings and sensitivities, including no change/defer. Outline boundaries at design level without choosing implementation steps.

**4. Reconcile research and prepare specification inputs (AC14–AC17).** Resolve contradictions, revisit conditional rankings and document supported requirements, alternative architectures/behaviours, evaluation needs and remaining decisions. Address all retained measurement, budget, override, fallback, observability and validation questions as research findings or specification requirements. Do not force missing data into exact thresholds or a runnable experiment brief. The output is a coherent basis for specification design, with an explicit sufficiency/gap assessment. Specification work comes after this research; the single combined implementation/delivery plan comes only after both research and specification design are complete. Keep those later phases visible as the destination without drafting their execution plan now.

**Completion and scope control.** The Coverage map must map each operator question and each cross-cutting question to a report section, evidence and conclusion or explicitly unresolved gap. Cover success metrics, routing granularity, joint model/effort selection, harness/tool constraints, incomplete feedback and counterfactuals, full operating costs, drift/admission/retirement, override/fallback and maintenance. Stop expanding the survey once method families and decision-relevant alternatives are addressed and additional sources are not changing the shortlist or uncertainty; record the stop rationale. Inaccessible evidence must be named with its likely decision impact. A justified negative/inconclusive conclusion is acceptable; an unprioritised reading list is not completion.

## Sources and paper acquisition

Start with these sources; they are discovery seeds, not endorsements or a complete bibliography:

- https://github.com/MilkThink-Lab/Awesome-Routing-LLMs — record the revision/date; verify its labels and claims against originals.
- https://arxiv.org/abs/2603.04445 — routing/cascading survey, for scope and backward/forward citation tracing.
- https://arxiv.org/abs/2406.18665 and https://github.com/lm-sys/RouteLLM — preference-based routing and implementation.
- https://arxiv.org/abs/2502.11133 — multi-agent collaboration/role/model selection.
- https://docs.litellm.ai/docs/routing and https://github.com/OpenRouterTeam/docs/blob/main/guides/routing/routers/auto-router.mdx — operational/hosted candidates to qualify.
- https://openreview.net/forum?id=ka82fvJ5f1 — UniRoute link from the index; inaccessible behind browser verification during initial reconnaissance. No conclusion is inherited from its title or index listing.

The operator need not pre-download the index or populate a corpus before work begins. The executing research agent should obtain accessible full text via official HTML/PDF or an author-hosted copy as needed, recording title, authors, URL, version/date, relevant sections/tables and limitations. If retaining local copies is allowed by the execution environment, keep them in a local research cache outside committed source, with a manifest; otherwise cite/read remotely. This brainstorm itself permits Markdown only and downloads no PDFs. Ask the operator for a particular paper only when legitimate access fails and it could change the conclusion, naming the exact title/version and the unresolved question.

Do not bulk-ingest papers into the design map or make corpus preparation a prerequisite. Recommend a small set of durable findings for later curation only after reading and reconciliation, with primary citations and limits; corpus mutation is outside this task. Full-text source material and validated reusable design guidance serve different purposes. Do not claim a paper's headline savings transfer to Orbit.

## Current code and related evidence

Re-read chain/harnesses.mjs, chain/plan-check.mjs, chain/batch_plan_brief.mjs, chain/briefs/AGENT.md, ops/dispatch_headless.mjs, ops/mirror_dispatch.mjs, lib/mirror-adapter.mjs, ops/backlog_cli.mjs ACTUALS_FIELDS, ops/backlog_ledger.mjs and ops/design_map_jev.mjs. The brainstorm found selection plumbing and quota guidance, no common task-aware selector, and no effort dimension in the outcome ledger; verify current state rather than treating those findings as timeless.

Reuse docs/research/bounded-model-routing.md, routing-evidence.md, program-caching.md and delivery-evaluation-baseline.md, distinguishing historical from current claims. Related foundations: RS-MUY1I3Z7S8JQ, RS-MUW7E1HTO828, NF-MVHOH10JWQDR, EN-MVHPYZ2OF657, NF-MVHPYZ7FAHYF, NF-MVOJ06M8FWHS and T-MVTDP8C3CBRK. Beam trials CH-MVHREO6SD9QN and CH-MVUG4YU8AOQI can supply evidence when available but are not prerequisites to this research, and their grants do not authorise a routing experiment. Task status alone does not establish absence of uncommitted local work.

## Operator decisions carried from the idea note

Operator decision (2026-11-01): approve minting the consolidated Router research task with the revised research-first sequence, one owning agent and preserved detailed questions; specification design and delivery planning follow the research.

Operator decision (2026-11-01): the intended direction is automatic model-and-effort selection with an operator override, ideally; research the optimal approach before making design choices. This is a direction for research, not approval of an implementation or live experiment.

Operator decision (2026-11-01): research build versus buy: what already exists, whether it fits Orbit, and the feasibility and relative effort of building or adapting a solution ourselves.

Operator decision (2026-11-01): research the academic literature and empirical studies, using https://github.com/MilkThink-Lab/Awesome-Routing-LLMs as a discovery source and verifying conclusions against the original papers.

Operator decision (2026-11-01): research model-pool composition and size alongside selection strategy, including whether too many or too few models hurt, whether each model needs prior testing, and the merits and costs of learning suitability through trial and error.

Operator decision (2026-11-01): combine all four research drafts into one Router task owned by one agent, preserving their detailed questions and acceptance requirements. The task must contain a clear, integrated plan for build versus buy, academic evidence, model-pool composition and admission, and synthesis/evaluation; do not run these as separate workstreams in different directions.

Operator decision (2026-11-01): survey the academic evidence and leading routing options before filtering by Orbit fit; compare Orbit as it is, with targeted adjustments, and with a substantial rework. Complete the research and specification design before synthesising a delivery plan. Preserve one owner and the detailed questions, but do not rush this research task into preparing an execution plan.

Operator decision (2026-10-21): the data half is uplifted from financial/cost accounting to routing evidence: model effectiveness, errors and bugs, missed work, loops and other functional signals; a routing ledger and a model evaluation gate before a model joins the roster; a flow policy shaped around adding models; benchmarks weighted properly, with primary reliance on Orbit's own experience.

Operator decision (2026-10-21): no resident Chief-of-Staff agent. The coordinating roles are point-in-time (BAAS-S006's coordinator oversight, delegator dispatch, worker execution), and individual agents never discern their own routing.

Operator decision (2026-10-21): frontier models are called through their vendors' own harnesses; the thin CLI/harness layer is kept and iterated.

## Boundaries

Source research and report authoring only; no final specification, runnable experiment brief or implementation/delivery plan in this task. No account/subscription purchases, credential/config inspection, paid model experiments, model downloads, production dispatch, router implementation or schema migration. No corpus/design-map writes. Identify evidence needed from potential trials and the questions a later protocol must settle; leave exact protocol design until the relevant research/specification choices are resolved and any trial grant to the operator. Date/version unstable external claims; preserve uncertainty. Existing native-harness/admission decisions can be challenged with evidence, but not silently superseded. Research spans all four phases under this one agent's ownership.

## Consolidation and traceability

This task retains RS-MVX72DYBKZEK and its original origin. It replaces the four uncommitted drafts under the operator's consolidation instruction. Their sixteen substantive question areas are retained with stable criteria IDs. The latest operator instruction revises their ordering and replaces premature execution-plan deliverables with research/design requirements: original build/buy AC1–AC4 become AC2–AC5; literature RS-MVX72F9CDLDA AC1–AC4 become AC6–AC9; pool RS-MVX72FNWTE0K AC1–AC4 become AC10–AC13; synthesis RS-MVX72FUDYJUZ AC1–AC4 become AC14–AC17. Shared suite-green is AC18; AC1 requires integrated ownership, coverage and the revised research-first sequence. AC13 and AC15–AC17 preserve evaluation/planning questions as specification inputs and a deferred checklist, not an executable plan. The three redundant draft files are removed, not separately dispatchable. Eight points marks a large coherent research task on the supported relative scale; consolidation does not imply the underlying scope shrank.

## Tests that prove it

- Non-suite checks verify report sections exist; inherited code anchors verify current source touchpoints. They are structural only. PR review assesses claim/source mapping, current/proposed distinctions, preserved question coverage and integrated conclusions.
- Run `orbit test affected` and the listed files under AGENTS.md. Relevant checks include `node --test tests/operator-docs.test.mjs tests/operator-help.test.mjs tests/scan.test.mjs`; add or adjust operator-doc tests only if operational instructions change.
- Heading greps and green CI do not establish research quality. Keep suite-green pending for final-head CI evidence. No paid evaluation is required to complete this task.

Agent decision (2026-11-02, yolo): Treat EN-MVXJ2FMF7G4P as a dependency for trusting gate-backed dispatch promotion, while completing research and specification inputs now. Why: attribution repair does not determine when a selector runs, and current refusal-null handling remains a qualification gap. Alternatives: block research until the enhancement lands (rejected: source research is independent); implement the gate repair or router here (rejected: this task authorizes research only).

Operator instruction (2026-11-02): Redraft the report throughout around whole-pipeline quality, complexity/role routing and conditional cascading. Integrate the additional design-map guidance, propose an architecture shape for specification to fill out, communicate a clear recommendation and explicitly exclude or defer unproductive directions. This authorizes an architectural research recommendation, not a final specification or implementation/delivery plan.

Agent decision (2026-11-02, yolo): Recommend an Orbit-owned workflow/configuration controller with native execution, independent evaluation and conditional recovery; keep suitability prediction replaceable. Why: the expanded design-map and cascade-applicability evidence support these boundaries while leaving exact model/effort assignments unproven. Alternatives: select cheap-first rules as the production policy (rejected: no demonstrated whole-pipeline quality advantage); replace native execution with a gateway router now (rejected: added control and continuity burden lacks a demonstrated benefit).

Operator instruction (2026-11-02, after research landed in PR #1016): Conduct a Socrates pass with Claude Opus 5.5, fold in constructive feedback, then move into specification. Use design-map guidance for specification and acceptance criteria, fill the research architecture, and include proposed tests, go/no-go conditions, pivots, experiments and prerequisites. Prepare a draft for operator review. This subsequent authorization does not turn the research ACs into implementation criteria or authorize live experiments.

Agent decision (2026-11-02, yolo): Integrate verified Opus corrections into the research and prepare docs/superpowers/specs/2026-11-02-model-routing-design.md as a separate review draft, preserving automatic-with-override as the operator's intended direction and making activation conditional on evidence. Why: review identified real baseline, native-control and acceptance gaps, while the operator explicitly requested specification after research; preserve the original local report edits and publish the continuation as a draft pull request for review. Alternatives: drop automatic selection as the reviewer suggested (rejected: conflicts with the operator's stated direction); activate a router or write a delivery roadmap now (rejected: specification review and qualification remain outstanding).


Operator instruction (2026-11-02, draft review): make the specification one design authority, integrating feedback throughout. Investigate real parent-child usage and native control, design an alternative delegation path if necessary, research provider effort comparisons, enforce qualified fallback, relate all five durable-plan tasks to persisted routing intent, specify pre-design validation, preserve quality when spending targets are tight, and surface actionable router failures. This authorizes read-only investigation and related task/specification edits, not paid experiments or router implementation.

Agent decision (2026-11-02): design parent-child routing with native interception as the preferred path and Orbit-managed native launches as its explicit alternative; preserve stable plan-step intent separately from launch receipts. Why: retained project data confirms active children, provider docs expose promising controls but leave bypass/resume proof open, and durable-plan research supplies a compatible authority boundary. Alternatives: declare parent-only routing complete (rejected: does not satisfy the operator's core child-routing goal); create separate backlogs for every parent now (rejected: introduces distributed identity and acceptance overhead without a demonstrated requirement).

Operator instruction (2026-11-02, reconciliation): approve the Router design baseline, reconcile and land
PR #1017 including #1019, preserve original local report edits, and investigate architecture before freezing
implementation boundaries. D1/D3/D6 and conditional D2 precede one combined delivery plan. Native probes need
a separate bounded grant; research and unrelated trials confer none. Foundation tasks retain their own
acceptance/closure; no automatic dispatch, model promotion or production routing is implied.
