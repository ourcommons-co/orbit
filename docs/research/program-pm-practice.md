# Project-management practice for the program layer

Research checked 2026-10-06 for RS-MUW7E096YMB7; design input to [the program specification](../PROGRAM.md).
This audits the planning session's *Program manager agent team practices* and *Agent fleet resource and CI limits*
reports and their research notes, retaining the supported mechanisms and identifying recommendations that exceed
the evidence. It does not grant authority or implement the program layer.

**Verified** means the cited primary text supports the stated claim, not that Orbit has reproduced its result;
**inferred** means an explicitly identified transfer into Orbit or a proposed policy. Vendor case studies and
preprints have narrower evidential weight than a replicated delivery experiment. Sources are paraphrased; dated
standards below identify the edition actually inspected, rather than claiming conformity to their latest editions.

## Terms

| Term | Canonical meaning, paraphrased, and source |
|---|---|
| Baseline | An approved reference version against which actual results are compared, changeable through formal change control: [PMI Lexicon, v5, baseline entry](https://www.pmi.org/-/media/pmi/documents/registered/pdf/pmbok-standards/pmi-lexicon-pm-terms.pdf?rev=447328d841c249af985d14177ddd5f95); a configuration baseline describes the agreed configuration at a point in time: [ISO 10007:2017, §§3.2, 5.3.3–5.4, primary text mirror](https://irangovah.com/wp-content/uploads/2023/10/ISO-10007-2017.pdf). |
| Change control | Identify and document proposed changes, evaluate their consequences, decide through the designated authority, then implement and track approved changes: [PMI, PMBOK sixth edition, §4.6 and §4.6.1, corrected pages 113 and 116](https://www.pmi.org/-/media/pmi/documents/public/pdf/pmbok-standards/pmbok-guide-6th-edition-5th-printing.pdf). |
| Stage boundary | Review delivered products, continuing justification and the next stage plan before authorizing further work; the end stage report supports that decision: [PRINCE2 2017, §§3.4, 19 and appendix A.9, publisher text mirror](https://pmobytes.com/wp-content/uploads/2019/10/PRINCE2-2017-Second-Impression.pdf). |
| Tolerance | Permitted variation in an objective before escalation to the next management level; delegated authority is bounded by these tolerances: [PRINCE2 2017, §§3.5, 12.2](https://pmobytes.com/wp-content/uploads/2019/10/PRINCE2-2017-Second-Impression.pdf). |
| Exception plan | A replacement plan prepared for approval when the existing plan is forecast to exceed tolerance: [PRINCE2 2017, §§9.2.1.3, 19.4.5](https://pmobytes.com/wp-content/uploads/2019/10/PRINCE2-2017-Second-Impression.pdf). |
| Work-in-progress limit | Explicit control of started-but-unfinished items, allowing new work to be pulled only when capacity exists: [The Kanban Guide, May 2025, workflow and flow metrics](https://kanbanguides.org/the-kanban-guide/2025.5/). |
| Appetite | The amount of time an idea is worth spending, chosen before designing the solution, rather than an estimate of a fixed scope: [Shape Up, Set Boundaries](https://basecamp.com/shapeup/1.2-chapter-03). |
| Circuit breaker | Unfinished work receives no automatic extension when the bet expires; it must be reshaped and reconsidered: [Shape Up, The Betting Table](https://basecamp.com/shapeup/2.2-chapter-08). |
| Velocity from actuals | Velocity sums the estimates of work actually completed in an iteration; yesterday's weather forecasts the next iteration from the previous one's delivered work: [Agile Alliance, Velocity](https://agilealliance.org/glossary/velocity/), [XP Planning Game, original practitioner account](https://ronjeffries.com/xprog/what-is-extreme-programming/#planning-game). |

**Verification limits and corrections.** PMI's baseline entry was available in the official search index, but its
Lexicon PDF returned an access error; its change-control wording is therefore corroborated by the directly read
PMBOK corrected pages, not presented as a newly verified Lexicon quotation. The PMI text makes change control
integrated across deliverables, documents and the management plan, with CCB responsibilities defined by the change
management plan; it does not require Orbit to convene a committee for every adjustment.

ISO describes the current approved configuration as the baseline plus approved changes; [IEEE 828-1998,
§§4.3.1.1–4.3.2, primary text mirror](https://wildart.github.io/MISG5020/standards/IEEE-828-1998.pdf) explicitly
requires procedures and authority for changing baselines and identifying versions. Neither inspected text says
that baselines can *never* change: preserving an immutable run snapshot and superseding it is Orbit's implementation
of traceability, not a verbatim standards requirement; the later IEEE edition was not verified.

PRINCE2's inspected edition specifies capture, assess, propose, decide and implement (§11.4); “recommend” describes
the proposal's purpose, not that edition's step name. A change authority can receive a change budget (§§11.3.5–6).
These are delegation mechanisms, not evidence that every scope change requires a new meeting.

[Scrum Guide 2020, The Sprint](https://scrumguides.org/scrum-guide.html) permits scope clarification and renegotiation
with the Product Owner while protecting the Sprint Goal and quality. Thus freezing all scope is not a Scrum rule.
Orbit's stronger run freeze serves reproducibility; a stage is a management decision interval, not automatically
a Scrum sprint or a six-week Shape Up cycle. XP's business/engineering division assigns priorities to the customer
and estimates to engineering; actual delivery informs the next commitment, not a target imposed on the team.

## Mapping

A **unit** is one bounded delivery step; a **run** executes units under a recorded plan; the proposed **stage**
groups lanes with independent surfaces; a **program** owns the sequence of stages and their overall constraints.
This follows [the specification's vocabulary](../PROGRAM.md#2-vocabulary), whose program mechanisms are still proposed.

| Term | Unit and run mechanism already present | Stage and program mechanism or owning task |
|---|---|---|
| Baseline | `run.json` stores `plan_snapshot` at initialization; [chain/run.mjs](../../chain/run.mjs) reads that snapshot for run limits, so later plan edits do not change those limits. | [AR-MUW7E24G3OEG](../../backlog/archive/ar-muw7e24g3oeg.md) freezes a started stage and supersedes future plans at boundaries. |
| Change control | Units land through reviewed changes; [chain/start.mjs](../../chain/start.mjs) records run authority, including the standing grant when applicable. | AR-MUW7E24G3OEG records why a freeze/re-plan occurred; [EN-MUW7E3Y4R4D2](../../backlog/archive/en-muw7e3y4r4d2.md) defines program change authority and caps. |
| Stage boundary | `STOP` is checked at unit boundaries in [chain/run.mjs](../../chain/run.mjs); it is not a mid-unit interrupt, and a handover carries state to a successor. | AR-MUW7E24G3OEG waits for affected work to settle; the handover becomes an end-stage report plus a proposed next plan. |
| Tolerance | The [standing grant](../../batches/STANDING-GRANT.md) and [chain/plan-check.mjs](../../chain/plan-check.mjs) bound a run's delegated authority. | EN-MUW7E3Y4R4D2 delegates program limits; [EN-MUW7DON3DVAS](../../backlog/archive/en-muw7don3dvas.md) supplies product, ops and irreversible routing. |
| Exception plan | `orbit chain start <plan> <run-id> --first-unit N` starts a later run at a selected unit, as [docs/BATCH.md](../BATCH.md) and [chain/start.mjs](../../chain/start.mjs) specify; it does not rewrite an existing run. | AR-MUW7E24G3OEG replaces remaining work after a recorded boundary and authority check, retaining completed results. |
| Work-in-progress limit | A run's unit cap limits the count executed, not concurrent WIP across runs. | AR-MUW7E24G3OEG supplies lane surfaces and a lane limit; admission also needs resource headroom and must count work awaiting integration. |
| Appetite | Existing plan limits include unit count, wall clock and budget **per agent**, not a program-wide pooled budget. | EN-MUW7E3Y4R4D2 sets the program budget, duration, lane, re-plan and found-work caps. |
| Circuit breaker | `boundary` stops at a unit cap, elapsed wall-clock limit or `STOP`; a later start remains a new run. | The program must not reset spent budget or cycle counts by restarting a run; exhausted appetite requires a new operator decision under EN-MUW7E3Y4R4D2. |
| Velocity from actuals | Run events record unit completion and summaries in [chain/run.mjs](../../chain/run.mjs). | [EN-MUW7DO14XE9G](../../backlog/archive/en-muw7do14xe9g.md) added unit token/cost actuals; AR-MUW7E24G3OEG consumes them for remaining-work forecasts. |

The current handover is a session continuation mechanism, not yet a complete stage review. Stage-wide reconciliation,
program grants, routing classes and pooled budgets above are design obligations in the named tasks, not existing
commands. This note adds no authority beyond [AGENTS.md](../../AGENTS.md).

## Frontier practice

### Partitioning and coordination

- **Verified, vendor guidance:** [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)
  (December 2024, a precursor to the requested period) recommends simple orchestration, environmental feedback and
  explicit stopping conditions; the [2025 multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)
  warns that coding has fewer independent subtasks than research and that shared context and dependencies impede delegation.
- **Verified, 2026 case study:** the [parallel compiler build](https://www.anthropic.com/engineering/building-c-compiler)
  claimed tasks with lock files, yet agents collided on the same failing build; splitting compilation inputs against
  a known-good compiler exposed independent bugs, and combinations still required testing afterward.
  **Inferred:** task locks prevent duplicate assignment, not semantic interference or incompatible interfaces.
- **Verified, 2026 benchmark:** [CooperBench, v2](https://arxiv.org/html/2601.13295v2) reports roughly 30% lower average
  success for paired agents than a solo agent doing both features; the 652 tasks intentionally contain conflicting
  or interdependent changes, so this is not a measured penalty for already-disjoint Orbit lanes.
  Messaging reduced merge conflicts without a statistically significant overall success improvement.
- **Verified, 2026 preprint:** [STORM, §§2–3](https://arxiv.org/html/2605.20563v1) rejects edits based on stale read
  dependencies in a shared workspace; it reports an 18.7-point gain over its worktree baseline on Commit0-Lite,
  but first-round scope overlap rises from 21.7% with four engineers to 35.1% with eight.
  **Inferred:** separate worktrees and non-overlapping write globs are insufficient; shared dependencies require
  sequencing and integration checks, without implying Orbit should abandon worktrees.
- **Verified, 2026 preprint:** [Co-Coder, §4](https://arxiv.org/html/2606.00953v1) groups static dependency communities,
  isolates hubs and schedules dependencies across 28 tasks; on DevEval it reports 68.1% versus 56.8% pass rate,
  with 0.55 times latency and 0.72 times API cost, while file-per-agent parallelism cost 1.44 times the sequential baseline.
  **Inferred:** prefer cohesive surfaces with a single owner, serializing shared interfaces; “never partition by file”
  overstates these results because some graph groups legitimately contain one file.
- **Verified, observational preprint:** the [cross-agent PR study, v2, §5.3](https://arxiv.org/html/2607.04697v2)
  replayed 747 sampled co-active pairs, of which 716 were evaluable: 48/115 cross-agent pairs conflicted (41.7%),
  versus 119/601 same-agent pairs (19.8%).
  **Inferred:** these selected textual-conflict rates justify coordination, not a causal claim that using one vendor
  halves conflicts or a target conflict rate for Orbit.
- **Verified, current vendor docs:** [Claude Code agent teams](https://code.claude.com/docs/en/agent-teams) recommends
  different file sets per teammate and a single session for sequential or heavily dependent work; it also supports
  peer messaging, contradicting the report's universal claim that only coordinators initiate communication.
  **Inferred:** a manager-owned dispatch/decision log is a useful Orbit policy, not established superiority of a star topology.
- **Verified, competing 2025 accounts:** [Cognition's essay](https://cognition.com/blog/dont-build-multi-agents) argues
  for full traces and shared assumptions, while [Anthropic's research system](https://www.anthropic.com/engineering/multi-agent-research-system)
  uses isolated contexts and durable external artifacts.
  **Inferred:** retain source artifacts and trace references, hand over verified decisions and interface constraints,
  and retrieve detail when needed; neither “always copy all traces” nor “never inspect traces” is justified across tasks.

### Unit size, specifications and human checkpoints

- **Verified, November 2025:** [the first long-running harness](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
  uses a feature list, incremental work, progress records, clean commits and end-to-end checks to bridge sessions.
- **Verified, March 2026:** [the second harness](https://www.anthropic.com/engineering/harness-design-long-running-apps)
  initially negotiated testable sprint contracts between generator and evaluator, then removed the sprint structure
  and moved evaluation to the end for a stronger model.
  **Inferred:** choose a unit small enough to verify, integrate and recover within its budget; fixed unit durations,
  mandatory extra reviewer agents and ever-smaller decomposition are not evidence-based constants.
- **Verified, specification practice:** [GitHub spec-kit](https://github.github.com/spec-kit/reference/agentic-sdd.html)
  clarifies ambiguity before planning and checks consistency before implementation;
  [Kiro's requirements-first workflow](https://kiro.dev/docs/specs/feature-specs/requirements-first/) uses EARS
  trigger/response statements and reviews acceptance criteria before design.
  **Inferred:** these are ways to improve the input contract, not proof that generated specifications are correct.
- **Verified, lineage and execution:** [Cucumber's BDD history](https://cucumber.io/docs/bdd/history/) traces
  Given/When/Then to acceptance-level examples and shared language; [Gherkin's reference](https://cucumber.io/docs/gherkin/reference/)
  connects steps to executable step definitions.
  **Inferred:** EARS or Gherkin prose alone is not an executable acceptance check, and neither is a new agent-era invention.
- **Verified, vendor guidance:** [Claude Code best practices](https://code.claude.com/docs/en/best-practices) asks for
  checks the agent can run and evidence of their results; [OpenAI's practical guide](https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/)
  identifies exceeded failure thresholds and sensitive or irreversible actions as human checkpoints.
  **Inferred:** no open product clarification at dispatch; operational failures get bounded recovery, while product
  decisions and actions outside authority reach the operator with evidence, options and a recommendation.

### Actuals, re-planning and CI

- **Verified, 2026 empirical study:** [failed agent PRs](https://arxiv.org/abs/2601.15195v1) associates non-merge with
  larger changes, more files and failing CI, and identifies duplicate or unwanted work in reviewed rejections.
  **Inferred:** measure accepted delivery rather than generated volume, and deduplicate task ownership before dispatch;
  the study does not establish a universal two-to-three CI runs per unit allowance.
- **Verified, 2026 preprint:** [BRACE, §3 and appendix B](https://arxiv.org/html/2608.01428) budgets planner calls,
  requires both a cooldown and a minimum execution window, and allows failure overrides; its proxy sweep also finds
  that overly restrictive windows can damage success.
  **Inferred:** use these gates for software re-planning, but do not import its numeric settings or embodied-task
  performance claims into coding; maximum cycles per stage is an additional Orbit safety policy.
- **Verified, established reliability practice:** [Google SRE, Handling Overload](https://sre.google/sre-book/handling-overload/)
  explains bounded retries, retry budgets and avoiding retries at multiple layers; [Meta's flakiness study](https://engineering.fb.com/2020/12/10/developer-tools/probabilistic-flakiness/)
  measures outcomes under the same code/environment and directs repair to test owners.
  **Inferred:** bounded diagnostic reruns may gather evidence, but a new failure does not become harmless merely
  because a retry passes; fixed three-attempt/10% policies are examples to calibrate, not agent-delivery findings.
- **Verified, CI mechanism:** [GitHub merge queues](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue)
  test combinations with the base and preceding changes, require the merge-group event for Actions checks, and may
  rebuild downstream groups after failure.
  **Inferred:** verify combined changes and count CI/review waiting as WIP; a merge queue is one implementation where
  available, not a prerequisite this note imposes on every repository or a substitute for semantic acceptance tests.

### Resource admission: extending the thin evidence

- **Verified, device enforcement:** [Docker resource constraints](https://docs.docker.com/engine/containers/resource_constraints/)
  are unset by default and can bound CPU and memory; the vendor recommends measuring application needs.
  **Inferred:** measure the whole worker process tree, including compilers, language servers and tests, reserve host
  capacity, and cap test fan-out separately from agent count; the reports' incident RSS figures do not establish a
  portable memory-per-lane estimate or a safe default of three/five lanes.
- **Verified, model service:** [Anthropic rate limits](https://platform.claude.com/docs/en/api/rate-limits) distinguishes
  spend ceilings from request/token rates and documents reset/retry signals; spend-limit failures can lack a retry
  header and remain blocked until access resumes.
  **Inferred:** park affected admissions until recovery, avoid treating every 429 as a short transient, and do not
  apply API-tier numbers to an undocumented subscription concurrency allowance.
- **Verified, shared CI control plane:** [GitHub REST guidance](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api)
  prefers webhooks, serializes requests, spaces bulk mutations and respects rate-limit backoff; authenticated 304
  responses avoid the primary rate charge.
  **Inferred:** one shared observer and a bounded integration queue reduce fleet amplification, while a universal
  60-second polling interval or a fixed batch size remains a local choice.
- **Inferred, admission policy from [Kanban pull](https://kanbanguides.org/the-kanban-guide/2025.5/),
  [resource constraints](https://docs.docker.com/engine/containers/resource_constraints/) and
  [SRE overload control](https://sre.google/sre-book/handling-overload/):** dispatch requires authority, independent
  ready work, a WIP slot, device headroom, model allowance and CI capacity simultaneously; close admission on pressure,
  then reduce concurrency at unit boundaries, reopening cautiously after sustained recovery.
  The resource report's emergency process-killing and automatic model downgrades are not adopted: the proposed
  program grant forbids killing, and model changes need quality validation and authority.

## Rules

These are program design requirements; **verified basis** identifies a directly supported practice and **inferred
policy** identifies Orbit's operational adaptation, with implementation owners in Mapping and unset values in Open.

1. **Baseline — inferred policy:** preserve each started run and stage as an identified version and record any replacement with its predecessor, changed inputs, impact and authority, following [ISO 10007 configuration control](https://irangovah.com/wp-content/uploads/2023/10/ISO-10007-2017.pdf).
2. **Re-plan boundary — inferred policy:** change only remaining work after affected lanes have ended at unit boundaries and dependent sibling lanes are held, using [PRINCE2 stage-boundary review](https://pmobytes.com/wp-content/uploads/2019/10/PRINCE2-2017-Second-Impression.pdf).
3. **Handover — inferred policy:** carry completed and unfinished units, output and test references, actual cost/time, variance, decisions, open risks/questions, changed dependencies, reason for change and the next or exception plan in a durable end-stage report, combining [PRINCE2 appendix A.9](https://pmobytes.com/wp-content/uploads/2019/10/PRINCE2-2017-Second-Impression.pdf) with [long-running harness records](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents).
4. **Delegation — inferred policy:** let the program schedule, partition, defer optional work and recover within granted spend, time, lane, retry, re-plan and found-work limits, while the operator retains product scope, acceptance quality, risk/benefit trade-offs and any widening of authority, applying [PRINCE2 manage by exception](https://pmobytes.com/wp-content/uploads/2019/10/PRINCE2-2017-Second-Impression.pdf).
5. **Exceptions — verified basis:** escalate a forecast tolerance breach before committing further affected work, and require human resolution of product ambiguities, exhausted recovery or irreversible actions outside a grant, following [PRINCE2 exceptions](https://pmobytes.com/wp-content/uploads/2019/10/PRINCE2-2017-Second-Impression.pdf) and [OpenAI human checkpoints](https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/).
6. **Appetite — inferred policy:** bound every run by unit count, spend and elapsed time within the remaining program allowance and stop rather than silently renew exhausted limits, applying [Shape Up's circuit breaker](https://basecamp.com/shapeup/2.2-chapter-08).
7. **Surfaces — inferred policy:** assign each cohesive dependency surface one active owner, sequence shared hubs, interfaces, fixtures and structural moves, and check actual diffs plus integrated behavior before release, following [Co-Coder](https://arxiv.org/html/2606.00953v1) and [STORM](https://arxiv.org/html/2605.20563v1).
8. **WIP and admission — inferred policy:** pull a ready unit only when active and integration-waiting work fit the lane/WIP cap and device, model and CI headroom all permit it, applying [Kanban WIP control](https://kanbanguides.org/the-kanban-guide/2025.5/) and [SRE overload control](https://sre.google/sre-book/handling-overload/).
9. **Dispatch contract — inferred policy:** dispatch only a bounded unit with executable acceptance checks and expected outcomes, resolved dependencies, explicit ownership and no open clarification, combining [spec-kit clarification](https://github.github.com/spec-kit/reference/agentic-sdd.html) and [Claude Code verification guidance](https://code.claude.com/docs/en/best-practices).
10. **Hysteresis — inferred policy:** admit routine re-planning only for a recorded material trigger after both cooldown and minimum stage execution are satisfied and while the stage's maximum re-plan cycles remain, with failure or forecast-breach exceptions logged but never widening authority, adapting [BRACE's stabilization gates](https://arxiv.org/html/2608.01428).
11. **Actuals — inferred policy:** forecast remaining work from comparable accepted units and report cost per accepted unit, cycle time, CI first-pass rate, conflict/rework, escalation outcomes and plan churn, combining [XP's planning game](https://ronjeffries.com/xprog/what-is-extreme-programming/#planning-game) with [Kanban flow metrics](https://kanbanguides.org/the-kanban-guide/2025.5/).
12. **Evidence — inferred policy:** admit worker claims to shared state only with artifact references and verification status, carrying interface decisions and preserving access to source traces, addressing [CooperBench's commitment failures](https://arxiv.org/html/2601.13295v2) and [Cognition's context warning](https://cognition.com/blog/dont-build-multi-agents).
13. **Recovery and flakes — inferred policy:** retry only at the responsible layer within a recorded budget, retain every failure and diagnose newly intermittent checks before any authorized quarantine with an owner and repair task, following [SRE retry budgets](https://sre.google/sre-book/handling-overload/) and [Meta's flakiness measurement](https://engineering.fb.com/2020/12/10/developer-tools/probabilistic-flakiness/).
14. **Shared services — inferred policy:** coordinate CI observation and mutations, honor reset/backoff signals and hold new admissions during sustained overload, following [GitHub API guidance](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api) and [Anthropic rate-limit semantics](https://platform.claude.com/docs/en/api/rate-limits).

## Open

- **Hysteresis values and accounting:** the design must record a cooldown duration, minimum stage size measured in
  completed units, and maximum re-plan cycles per logical stage before enabling autonomous re-planning; changing a
  stage version or run must not reset its cycle counter, and one completed unit can be the whole stage when the
  remaining work is smaller than the configured minimum.
  A material trigger is changed dependency/scope input, failed acceptance, persistent lack of progress or a forecast
  tolerance breach, not each backlog edit; accumulate ordinary edits for the next eligible boundary.
  The commit window protects newly accepted plans, while cooldown spaces planner calls, including failed calls.
  Failures can bypass timing/minimum-work gates with a recorded reason, but reaching the cycle ceiling holds work
  for the operator; this prevents minimum-size deadlock without an unlimited exception loop.
  BRACE supports the mechanism, not these software-specific semantics or universal values.
- **Authority values:** EN-MUW7E3Y4R4D2 proposes program caps for review; this research neither approves them nor
  converts product questions into operational defaults, and EN-MUW7DON3DVAS must preserve an ops route when a
  tooling problem requires access only the operator holds.
  Delegated scope flexibility must name optional work; it cannot silently drop mandatory acceptance criteria.
- **Boundary races:** AR-MUW7E24G3OEG needs a defined reconciliation point for late completions, dropped tasks,
  changed dependencies and siblings already dispatched; `STOP` alone is not an instantaneous fleet-wide fence.
  Idempotent recovery means checking recorded effects before repeating them, not assuming every external API
  supports an idempotency key.
- **Surface prediction:** static graphs miss dynamic imports, generated artifacts and semantic coupling; the design
  must define how an out-of-surface diff is held, repartitioned and rechecked, and how new files are claimed before
  they exist for glob-intersection checks.
- **Measurement instead of borrowed constants:** begin within the recorded grant, collect peak process-tree memory,
  CPU/process pressure, service-limit errors, queue delay and CI runs per accepted unit, and compare sequential and
  parallel execution on similar work before increasing concurrency; no inspected source establishes a portable
  safe lane count, RAM reservation, unit duration, retry ratio or CI batch size for Orbit.
  Count deferred/failed work as well as successes, separate planner/reviewer cost from worker cost, and treat
  missing usage as unknown rather than zero; this requires more telemetry than today's unit-end events provide.
- **Quality and integration:** quarantine thresholds, repair deadlines and any reduced test tier need an explicit
  policy; this note does not permit weakening required checks, moving existing pre-merge tests after merge, or
  claiming a rerun proves absence of a regression.
- **Evidence limits:** the benchmark and vendor results concern different workloads, models, isolation schemes and
  definitions of success; a controlled Orbit evaluation should compare accepted outcomes, spend and elapsed time,
  inject overlapping changes and service failures, and measure both unnecessary escalations and missed ones.
  The report's universal claims about personas, never reading traces, homogeneous fleets and fixed resource
  constants are not adopted without a matching experiment.
