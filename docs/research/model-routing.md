# Model routing for Orbit: evidence, pools and build-or-buy fit

Research for **RS-MVX72DYBKZEK**, 2026-11-02. Repository observations refer to
`0801694a61a25d8494d14ac7d3a8874beff2133c`. One researcher owns the investigation and synthesis;
no phases were delegated. External sources were accessed 2026-11-02 unless explicitly historical.

**Recommendation: specify an Orbit-owned routing controller that selects an execution path and a qualified
harness/provider/model/effort configuration, preserves native harnesses, and uses independent evaluation to
control recovery.** Use deterministic tools for fully specified mechanical operations; send judgment-heavy or
poorly verifiable work directly to a trusted capable configuration; permit lower-cost execution and cascading
only where evidence supports their quality and complete delivery economics. Keep operator override, eligibility,
acceptance and recovery authority outside the execution worker. The controller is invoked at decision points,
not a resident Chief-of-Staff agent.

The objective is **sound engineering delivered with less total effort, time and resource consumption**.
Dispatch latency and first-attempt tokens are components, not the target. A task that closes with inadequate
implementation and inadequate self-authored tests is a routing failure even if the backlog and CI look green.
Count review, missed requirements, escaped defects, investigation, downstream repairs and parent-task damage.
Quality is a constraint on resource optimization; this report does not authorize a quality reduction to save money.

There is no validated universal mapping such as “small task → small model” or “tests pass → stop escalating.”
The research does support a reusable architecture: **characterize the work and its verification needs; filter
qualified actions; select a starting path; execute; evaluate; accept, repair, replan, escalate or stop**.
[Proposed architecture shape](#proposed-architecture-shape) gives specification a component map and contracts
without fixing models, thresholds, interfaces or an implementation sequence.

**Build the Orbit-specific control boundary; adapt or buy prediction where justified.** Local rules are a
transparent baseline and useful for hard constraints, not an empirically established winning quality predictor.
Compare them with adapted learned scoring and decision-only services. Do not begin with an inference-gateway
replacement, universal cheapest-first ladder, or token-level interception. The retained alternatives and explicit
reopening conditions are in [Recommendation and sensitivity](#recommendation-and-sensitivity).

**EN-MVXJ2FMF7G4P is relevant before trusting gate-backed promotion of dispatched work, but does not block
specification.** It repairs outcome/CI attribution; it neither chooses a worker nor establishes long-term quality.
Its missing-refusal assumption is incorrect in current gate code, although the task explicitly anticipates
recording found work if refusals block verdicts. Admission evidence, per-dispatch selection
and per-attempt acceptance are three different responsibilities ([Admission and learning](#admission-and-learning)).

*Observed* below means inspected code or author-reported results, not independent reproduction. *Supported*
means a bounded inference; *proposed* marks the recommended design shape and specification inputs. No runtime,
schema, corpus or persisted-memory changes, paid experiments, purchases or model downloads are included.
The operator requested this architectural recommendation on 2026-11-02; final specification, trial authorization
and the combined delivery plan remain subsequent work.

After the research landed and received the Socrates review described below, the operator authorized a
[separate draft specification](../superpowers/specs/2026-11-02-model-routing-design.md). It develops these
contracts and proposed qualification tests for review; it does not change the research evidence or enable routing.

## Investigation plan

One researcher owns the external evidence matrix, claim register and synthesis. The investigation follows four
phases, with later evidence allowed to change earlier conclusions:

1. Survey methods and products on their own merits, including contradictory results; do not exclude them for
   current Orbit incompatibility.
2. Examine pool composition, effort configurations, complementary failures, calibration and learning together.
3. Recheck Orbit launch/ledger code and assess unchanged, targeted-adjustment and substantial-rework scenarios.
4. Reconcile the evidence into a recommendation, proposed architecture shape and specification questions.

The candidate objectives are accepted-work quality, missed requirements and defects, repair/review effort,
all-attempt spend, tokens, subscription quota, latency and reliability. The operator's clarification makes
whole-pipeline quality the constraint: a quicker first attempt is not a gain if it creates larger later work.
Numerical quality margins, observation windows and resource tradeoffs remain decisions for specification and
operator approval; no exact weights are invented here.

The unit of value is a completed engineering outcome with an explicit verification scope and observation window.
A PR merge is a milestone, not proof of defect-free delivery. Subagent decisions are evaluated through their
contribution to that outcome as well as their own outputs. Persisted conversational memory is not required;
routing evidence is operational measurement.

Search protocol: use the supplied index/survey for discovery, inspect primary methods/results and official
implementation contracts, and follow references that change a recommendation or expose omitted costs. Cover
static rules, learned selection, cascades, online learning, effort control and role/trajectory routing. For
cascades, explicitly search when they help, when they fail, what their verifier knows, and whether another
recovery action is better. Distinguish design-map heuristics from empirical findings.

Stop after each family and decision-relevant alternative has been addressed and additional sources no longer
change the recommended boundaries or consequential uncertainties. Stop broad product enumeration before
qualification; do not stop a specific unresolved question merely because the report already has many citations.
The escalation-applicability review added S13–S15 and changed the recommended recovery boundary. Search details,
access gaps and the shared question/claim/evidence/implication register remain below.

## Search and coverage

Search log, 2026-11-02:

| Pass | Discovery route / query | Result and scope decision |
|---|---|---|
| Seeds | Supplied Awesome-Routing-LLMs, survey, RouteLLM, MasRouter, LiteLLM, OpenRouter and UniRoute URLs | Read the index, original full texts and official source/docs. Index revision **ee471a690e38d29840770e8f128d9d82e54a6718**, committed 2026-10-30. The raw revision fixes links that an older search-engine rendering still gets wrong. |
| Backward tracing | Survey §§2–7, 9; references for FrugalGPT, RouterBench, cascade routing, PILOT and UniRoute | Acquired original HTML. Survey v3's cross-study comparison is more cautious than its v1 headline; use v3. |
| Forward / counterevidence | “LLM routing benchmark RouterBench negative results pool models”; “LLM routing reasoning budget effort R2 Router 2602.02823” | R2-Router, observational learning and live gateway/agent evaluations. Secondary search hits used only to locate primary reports. |
| Access recovery | “UniRoute ka82fvJ5f1”; “Universal Model Routing for Efficient LLM Inference” | OpenReview forum/PDF challenged, public API returned 403; arXiv **2502.08773v2** supplied legitimate full text. Distinguish it from unrelated remote-sensing UniRoute and another correctness-representation paper. |
| Agent implementations | “NeMo Switchyard routing github”; “Switchyard benchmark LangChain” | Official source, native Claude example, subagent routing contract and LangChain primary study. No inference calls. |
| Hosted selection | Official Not Diamond modelSelect reference; LiteLLM auto-router/decision-model docs; OpenRouter router docs | Separate recommendations from inference gateways. Rechecked current Auto semantics rather than inheriting older Not Diamond-backed descriptions. |
| Cascade applicability | “LLM cascading when beneficial verifier false positives cost latency”; “LLM cascade routing when not to use escalation reliable verifier agent coding” | Re-read S6 quality-estimation analysis; read full text of escalation-signal controls (S13), coding recovery routing (S14), and Bayesian escalation (S15). Primary studies, not search snippets, support conclusions. |
| Design-map routing patterns | “Route tasks by complexity; use deterministic tools for mechanical work and escalate models when independent verification fails”; “Use model cascades and reliable verifiers to escalate difficult tasks while preserving end-to-end quality” | Expanded beyond own-task benchmarking to D1–D4: workload allocation, workflow selection, escalation signals and layered evaluators. See the source register for book/section provenance and limits. |
| Local foundations | Required code and four historical reports; related archived tasks; committed Beam trial record; EN-MVXJ2FMF7G4P | Current source overrides historical implementation descriptions. Trial evidence reused as dated, uncontrolled experience. |

Inclusion: methods spanning static rules, learned pre-generation selection, post-generation cascades,
online/contextual bandits, reasoning-budget control, and role/trajectory routing; products that supply a
meaningfully different integration boundary. Exclusion from detailed comparison: internal MoE token routing,
network packet routing, duplicate bibliographies, and unverified benchmark headlines. Multimodal routing is
survey context, not evidence for repository work. Graph/contrastive/IRT routers are represented in the survey
and benchmark baselines; their inclusion does not imply an independently verified superiority claim here.

| Family | Primary evidence retained | Negative / contrary evidence and maturity |
|---|---|---|
| Static/fixed/heuristic | RouterBench [S3], UniRoute ZeroRouter [S5], live fixed arms [S10–S11] | Cheap fixed can beat routed value; static policy cannot exploit conditional specialist strengths. Baseline and operational technique, not a universal optimum. |
| Learned pre-generation | RouteLLM [S2], UniRoute [S5], causal routing [S8] | Arena-only BERT underperforms random on MT-Bench; static MLP can edge UniRoute; observational claims need overlap. Research implementations, not proven Orbit selectors. |
| Cascading/escalation | FrugalGPT [S4], unified cascade routing [S6], LangChain [S10], escalation signals/recovery [S13–S15] | Useful post-attempt information and rescue opportunities are prerequisites. False acceptance, shared failures, sampling cost and non-monotone recovery can defeat a ladder. Research results remain workload-bound. |
| Online/contextual bandit | PILOT [S7], causal routing [S8] for offline partial feedback | PILOT's “online” experiment is simulated traffic over stored outcomes; learning spend is not its deployment budget. No Orbit evidence for unrestricted exploration. |
| Joint model/budget | R2-Router [S9]; live output-cap sensitivity [S11] | Requested length is not native effort; pool-table inconsistency and unclear main split reduce reproducibility confidence. Higher cap comparison confounds sampling/provider changes. |
| Agent/role/trajectory | MasRouter [S12], Switchyard contracts [P4], live agent study [S10] | More agents show diminishing returns; live routing does not clearly beat cheap-only quality. Native plugin and proxy subagent capabilities differ. |

**Stop rationale:** the review now addresses both which router families exist and when their use is justified.
S6 explains the information requirement for cascading; S13 challenges escalation targets and economics; S14
adds recovery-action choice; S15 identifies calibration and token-access limits. D1–D4 supply a design pattern,
not an empirical winner. Together they change the shortlist into a recommended native-harness controller with
conditional recovery. Additional broad catalogs are unlikely to settle the remaining Orbit-specific questions:
verification adequacy, conditional rescue rates, actual applied settings, child control and lifecycle outcomes.
This is a bounded review, not a systematic meta-analysis. The first survey's family coverage alone was insufficient
for the applicability question; that gap is addressed here rather than concealed as a lack of any research.

Acquisition: accessible HTML/text was kept in a temporary research cache outside committed source with URL,
access-date, byte-count/error manifest. No PDFs or model weights were downloaded. The report's register is the
durable record; no dependency on that temporary cache is required to review the conclusions. Stripe Directory's
skill was consulted for vendor discovery; its CLI was absent. Public setup documentation was read, but installing
or authenticating another service was outside this source-only task. Vendor qualifications therefore use official
public documentation, not a claimed Directory search result.

## Evidence matrix

Results below are **author-reported**, not reproduced. “Unknown” is deliberate: missing endpoint snapshots,
training costs or uncertainty cannot become zero. Cost figures are historical study accounting, never current
quotes or expected Orbit savings. Effort is **not reported** unless explicitly noted. Random prompt splits do
not establish temporal or cross-repository generalization. Each source has a locator and access/version in the
register. APGR is average performance-gap recovered between the weak and strong worker; higher is
better. QNC is quality-neutral cost relative to the most accurate fixed worker; lower is better. Neither
measures accepted-work quality or has a common scale across these studies.

| Study | Pool, unit, data and split | Comparison and observed effect | Accounting, uncertainty, reproducibility and limits |
|---|---|---|---|
| **S2 RouteLLM** | Two execution models: `gpt-4-1106-preview`, `mixtral-8x7b-instruct-v0.1`; 64-model preference data grouped into 10 tiers. 65k filtered comparisons, 5k validation held from initial 80k; Arena plus judge or MMLU-validation augmentation. Test: MMLU 14,042, MT-Bench 160 questions/turns, GSM8K >1k. | SW ranking, MF, BERT, causal classifier vs random; Table 1 MT-Bench Arena-only BERT APGR .391 vs random .500; augmented MF .802. Cross-pair transfer tested, not arbitrary worker qualification. | Stored benchmark evaluation, public code/data/weights. §5.5 separately profiles router/embedding overhead; Appendix D assumes short single-turn 95-input/264-output tokens and old price gap. Random baseline CI is not uncertainty for every trained variant. Contamination check helps; judge preferences still differ from accepted code. |
| **S3 RouterBench** | 11 historical models; seven core benchmarks, >405k model-response observations, not 405k independent tasks. MMLU, HellaSwag, GSM8K, ARC, WinoGrande, MBPP, MT-Bench; separate RAG pilot. Predictive routers use per-task 70/30 train/test, excluding small MT-Bench; RAG also 70/30. Pool manifest below. | Predictive/non-predictive routing, cascades and fixed/convex-hull baselines; simple allocation is competitive and routing generalization imperfect (§5). | Offline replay of collected outputs, historical API/Together prices; GPT-4 grades some tasks including MBPP, not an independent repository acceptance test. Public response dataset; optimal hyperparameter reporting needs selection-bias caution; no uniform confidence interval claim. Subsequent papers use different filtered counts; do not merge their samples or headline gains. |
| **S4 FrugalGPT** | 12 API labels, three-step learned cascade; HEADLINES 10,000, OVERRULING 2,400, COQA 7,982 examples (dataset sizes, not all test cases). Random train/test split; exact fraction and endpoint revisions not established in inspected v1. DistilBERT response scorer. | Fixed best API vs learned cascade; Fig.4 pairwise rescue opportunities, Table 3 reports 50–98% inference savings across tasks. These establish possibility, not a transferable rate. | Historical March-2023 tariffs include input/output/fixed request charges. Collected generations and replayable optimization; code/data available. Full profiling/training amortization and deployment latency not established; no general uncertainty claim. Later TMLR paper exists, but this row is explicitly the 2023 version. |
| **S5 UniRoute** | Dynamic pool: EmbedLLM 112 (2/3 train models), SPROUT o3-mini 15 (2/3), RouterBench 11 (half), Math+Code four unseen models. 400 prompt/model resplits; 60/10/30 prompts, validation 1% for RouterBench/SPROUT. New models evaluated on validation prompts to build error vectors. | K-means/LearnedMap vs kNN, ZeroRouter and clairvoyant MLP. Fig.2: quality-neutral cost on RouterBench remains ~99.4–99.6%, versus ~33.2–33.9% on EmbedLLM. Appendix F static MLP often slightly better. | Replay, model-held-out evaluation; sign tests and 96% intervals for sample-size plots. Parameter count proxies cost on EmbedLLM; API costs elsewhere. Router cost excluded (§E.2); no native effort study. >30 unseen models is not zero-testing admission. Full upstream pool snapshots not independently resolved here. |
| **S6 Unified cascade routing** | RouterBench nested 3/5/11 pools; 5% tuning, 95% evaluation, synthetic estimator noise. Separate four Qwen coder/math configurations and ten SWE-bench agent submissions, with 50/50 splits (Appendix D). | Routing, threshold cascade, optimized cascade and cascade routing. Table 1 gains depend on estimator quality; Appendix H includes cases where optimized cascading loses to threshold cascading. | Replay/simulation plus collected benchmark outputs. SWE-bench post-hoc correctness uses ground truth; cost is elapsed seconds, Qwen cost tokens × parameters, RouterBench dollars. Table intervals and Appendix E available; do not treat oracle verifier or cost proxies as deployable Orbit evidence. |
| **S7 PILOT** | RouterBench 36,497 samples/64 task categories, 11 models; 1,000 tuning, remainder learning:deployment 10:1. Arena preference prior, bandit updates on chosen-arm reward. | LinUCB, epoch-greedy, random, all-to-one; Fig.3 reports 93% of GPT-4 quality at 25% of cost on multi-task deployment. Table 2 includes a budget point where offline policy is better. | Simulated online stream, not live user deployment. Deployment cost uses predicted mean output lengths; learning bucket is unconstrained. Table 3 overhead .065/.239 seconds; prose reverses the corresponding speed ratios. No evidence of delayed Orbit feedback robustness. Public paper/code link; empirical confidence intervals not established in inspected results; no reproduction here. |
| **S8 Causal routing** | RouterBench filtered 35,712; SPROUT 44,241/13 models, 80/10/10 split; partial outcomes from benchmark data. BERT-base and Llama-3.2-1B embeddings, learned propensities/outcomes. | End-to-end regret methods vs decoupled and causal baselines; Tables 3–7 provide utility/AUC over ten trials. Retained for methodology, not a vendor ranking. | Offline constructed observational evaluation; requires ignorability/overlap and stable outcome meaning. Propensity clipping addresses variance, not unobserved confounding. Precise underlying endpoint/effort manifests and fully amortized cost not established. An operator's deterministic history may lack support for alternative actions. |
| **S9 R2-Router** | Claims 30,968 queries, 15 models × 16 budgets (10–4,000 tokens plus default), six benchmarks; Qwen3-80B judge. 500-response/30-annotator judge check. Main split unspecified in inspected text; STEM→non-STEM test explicit. | Curve-based predictors vs point-based IRT/CARROT/UniRoute; Fig.5 reports comparable quality at 4–5× lower inference cost. Model/budget opportunity, not proof native high/low effort behaves similarly. | Recorded generations, five seeds, price snapshot Jan-2026; training/data acquisition described separately. Table 6 exposes only 11 names despite 15-model claim; do not invent four. Abstract training time and §5.4 differ (20 vs 30 minutes). Missing split/manifest details lower ranking confidence. |
| **S10 LangChain/Switchyard** | 145 multi-step Deep Agents tasks (~6.3 calls/task); Nemotron 3.5 Lightning 30B-A3B, Claude Opus 4.8, Gemini 3.1 Flash-Lite judge. Fixed rules: two negative judgments latch escalation. Five routed runs, three Opus runs. | Routed 80.0% vs Opus 86.0% vs cheap-only 77.7%; routed cost $3.00 vs $11.45 vs $.72 per run. The 2.3-point gain over cheap-only is smaller than reported run variation. | Live controlled agent executions; cached-input and judge cost counted (judge 21.2%). ~700ms judgment overhead; no learned training split. Public eval/config links; saturated tool tasks, not Orbit delivery. Savings come with a measured quality loss; “74% cheaper” alone is misleading. |
| **S11 LLM Gateway pilot** | 80 fixed prompts: 25 easy, 15 exact-answer, 40 IFEval subset; four arms × two output caps = 640 calls. Recorded random order; one output/prompt/arm/cap. Fixed IDs `gpt-6-luna`, `gpt-6-sol`, `gpt-6-astra`; five-candidate manifest below; no router-training split disclosed. | Primary routed 75/80 vs fixed-mid 76/80; routed cost 3.69× fixed-mid. Premium-relative savings interval includes no savings; scoring sensitivity reverses apparent quality advantage. | Live, vendor-authored, classifier/storage/failures counted; paired stratified intervals, no sampling repeats. Mid-priced model outside candidate pool is a portfolio confound. Defaults/automatic effort and cap changed together; single-turn workload. Strong counterexample to premium-only comparisons, not a current model recommendation. |
| **S12 MasRouter** | Four base workers: `gpt-4o-mini-0718` in main text; Appendix E profiles `claude-3-5-haiku-20241022`, `gemini-1.5-flash-latest`, `Meta-Llama-3.1-70B-Instruct`; DeepSeek-v3 (`deepseek-chat`) added for induction. Five math/QA/code benchmarks, MATH stratified 519; 26 roles, several topologies, temperature 1, max six agents. | Single-agent, fixed/dynamic MAS and single-call routers; §5.5 agents 2→6 helps, 6→10 adds marginal quality at 1.5× cost. This is agent count, not model-pool size. | Executed benchmark collaborations; inference and training costs separated in Appendix D; code linked. Main train/test isolation, endpoint snapshots and confidence intervals insufficiently specified in inspected v1. Task-level roles support relevance; short code benchmarks do not establish long repository delivery gains. |
| **S13 Escalation signals** | Gemma-3 1B/12B on GSM8K (250 primary, 150 disjoint replication); Qwen2.5 0.5B/7B synthetic arithmetic (96-item reanalysis); PopQA preflight. Up to ten samples; DeBERTa-large-MNLI clustering, 256-token cap, temperature .7. | Compares entropy/confidence with question-only difficulty and random escalation. Synthetic advantage disappears with difficulty controls; GSM8K signal survives, but sampling overhead can defeat savings. PopQA fails the rescue-headroom check. | Live local generations and replayed policies; 95% bootstrap intervals for live-signal AUROC, not every frontier. Sampling seeds incompletely recorded; some difficulty controls use answer-derived information and are not deployable policies. No uniformly held-out policy selection claim; exact checkpoint revisions unknown. §§3.3–3.7, 6–7 separate signal quality from serving cost. |
| **S14 CodeRescue** | Execution failures from APPS/TACO/BigCodeBench/LiveCodeBench/CodeContests. GPT-5.4-nano worker, GPT-5.4 escalation; Qwen3.5-4B scorer, 4,656 training, 360 calibration, 360 test, disjoint problem IDs. Gemini-2.5-Flash/Pro portability check (683/227/229). Effort/snapshot pins not established. | On the selected failed-attempt population, Table 1 learned routing solves .817 at 5.51 millidollars per recovery versus .686 at 7.22 for always-escalate. Figure 3's lower-cost point solves .717 at 2.56 millidollars (about 35% of always-escalate cost). These are different operating points, not whole-task delivery rates. | Collected action rollouts, held-out replay; benchmark tests judge recovery success. Recovery-call costs exclude the local scorer's serving/training amortization and do not measure complete delivery cost. Unsolvable cases excluded from training; holdout representativeness needs audit. Cost-control theorem assumes exchangeability and guarantees mean cost, **not quality**. No confidence intervals established for these solve rates. Author code linked in register. |
| **S15 Bayesian escalation** | Qwen2.5-Coder-1.5B/7B-Instruct, sanitized MBPP 257 tasks; greedy, one seed. Logistic competence predictor on token-signal running means, five-fold out-of-fold beliefs; senior run on every task. | Streaming threshold beats post-hoc threshold at matched generated-token budget; senior rescues 54 of 97 junior failures, 43 fail both. | Real generations plus policy replay; no native harness trial. Total generated tokens are not size-weighted compute, dollars or wall time. Threshold sweep lacks a separately held-out operating-point qualification here; empirical uncertainty limited. The optimal-stopping dynamic program and calibration-degradation prediction were not tested on real models. Logit access and calibration constrain transfer. |

Pool audit supplementary details (to avoid treating labels as exact endpoint snapshots):

- **S3/S7 eleven labels:** GPT-4, GPT-3.5-turbo, Claude-instant-v1, Claude-v1, Claude-v2,
  Llama-70B-chat, Mixtral-8x7B-chat, Yi-34B-chat, CodeLlama-34B, Mistral-7B-chat, WizardLM-13B.
  S6 pins its three-model subset to Mixtral-8x7b-Chat, GPT-3.5-Turbo-1106, GPT-4-1106-Preview;
  five adds WizardLM-13B-V1.2 and Claude-v2. Missing version suffixes remain unknown.
- **S4 twelve labels:** GPT-Curie, ChatGPT, GPT-3, GPT-4; J1-Large, J1-Grande, J1-Jumbo;
  Cohere Xlarge; ForeFrontAI QA; Textsynth GPT-J, FAIRSEQ, GPT-Neox. These are the paper's
  historical API labels, not an eligible contemporary pool.
- **S6 four-model math/code pool:** Qwen-2.5-{Coder,Math}-{1.5B,7B}-Instruct. SWE-bench pool consists
  of ten *agent submissions*, not ten unique base models: SWE-agent Claude 3 Opus/GPT-4o/Claude 3.5 Sonnet,
  nfactorial, two EPAM runs, gru, navie-2 GPT-4o/Sonnet, and two Agentless-1.5 runs. Appendix D.2
  pins them to `20240402_sweagent_claude3opus`, `20241007_nfactorial`, `20240728_sweagent_gpt4o`,
  `20240620_sweagent_claude3.5sonnet`, `20241016_epam-ai-run-gpt-4o`, `20240824_gru`,
  `20241106_navie-2-gpt4o-sonnet`, `20240820_epam-ai-run-gpt-4o`,
  `20241202_agentless-1.5_claude-3.5-sonnet-20241022`, `20241028_agentless-1.5_gpt4o`.
- **S9 visible Table 6:** Qwen3-0.6B, Gemma-3-1B, Qwen2.5-Math-1.5B-Instruct, LLaMA-3.2-3B-Instruct,
  Gemma-3-4B-it, Mistral-7B-v0.2, Qwen2.5-Math-7B-Instruct, GLM-4.5-Air, GLM-4.6,
  LLaMA-3.1-70B-Instruct, Qwen3-235B-A22B-Instruct. Its separate pool-expansion figure also names
  Gemma-3-270m. Resolve the source manifest before reproducing it.

- **S11 five candidates:** `gpt-6-astra`, `claude-fable-5-1`, `deepseek-v4.1-flash`,
  `gpt-6-luna`, `claude-sonnet-5`; classifier `jev`, rubric version 1. Results record provider-prefixed
  actual models, low/medium/null resolved effort and per-request eligible pools. The protocol fixes
  seed 20260926; results identify runner revision `733b8212c` and IFEval revision
  `d36068b845da4c2b24927fee2cea1e6ef98dadda`. These are service aliases, not immutable weight snapshots.

The matrix deliberately does not normalize unlike quality scores into one ranking. Preference, exact answer,
unit-test success, trajectory completion and accepted PR are different targets. Where a full pool manifest or
split is missing, that study can support a mechanism or caution but cannot supply a reproduction-ready winning
configuration. Public artifacts were inspected as documentation, not executed or downloaded as model weights.

## Research conclusions

**The evidence supports a hybrid workflow-and-configuration router with conditional recovery. It does not
identify a universal model ladder, prove that hand-written rules are best, or establish production savings
for Orbit.** The proposed architecture below is an engineering synthesis of the evidence, not a reproduced
benchmark winner.

| Conclusion | Evidence and implication |
|---|---|
| Separate mechanical execution from engineering judgment | D1/D2 distinguish tool work, classification and synthesis. Running a known command can be deterministic; deciding which command, test or requirement is appropriate may need substantial reasoning. |
| Route the workflow as well as the model/effort | D2 and MasRouter S12 support task/role-dependent execution structures. A difficult task can need investigation and independent review, not merely more tokens from the same worker. |
| Rules deserve comparison, not automatic adoption | RouterBench's Zero Router is simple allocation, **not task-aware engineering rules**. S10/S11 favor strong fixed baselines; they do not prove rules superior. S2's successful trained variants and S14's learned recovery results argue against dismissing learned scoring. |
| Cascading is conditional on information and rescue | S6 identifies the value of post-generation quality estimates; S13 tests whether a signal adds information and whether escalation can help. A binary test result alone is insufficient. |
| Recovery choices need not form a capability ladder | S14 distinguishes repair, fresh replanning and stronger-model escalation; S15 measures failures shared by both models. More expensive does not guarantee a rescue. |
| Qualification and acceptance must be distinct | R6's gate assesses historical comparisons; D4 calls for evaluators matched to failure modes. Neither a registry entry nor a successful worker-authored test establishes requirements coverage. |
| Optimize the whole pipeline under quality constraints | S10/S13 expose decision/judge costs; the operator identifies downstream defect/rework risk. Account for all attempts and delayed consequences, not only successful initial calls. |

Leading mechanisms by use case: RouteLLM for a stable preference-labeled pair; UniRoute-style profiling for
changing pools; PILOT for bounded partial-feedback learning; cascade routing for informative, reliable output
checks; recovery-action learning for executable failures; joint model/budget selection where effort is actually
controllable. This is a map of applicable mechanisms, not a ranking across incomparable benchmarks.

Reconciliation changed the recommendation in three substantive ways. First, simple-baseline counterevidence
supports demanding evaluation, not a “rules-first wins” conclusion. Second, D1–D4 supply the missing architectural
pattern: allocate tools, reasoning, workflows and evaluators together. Third, S13–S15 turn generic escalation
into a qualified recovery choice. Decision-only buy remains viable because it need not own native execution;
per-token interception is technically interesting but not justified as Orbit's initial boundary.

Unsupported claims to reject: a universal task-kind/model table; higher price or effort always means greater
conditional capability; tests passing proves complete correctness; uncertain cheap output will inevitably be
rescued later; an extra judge eliminates correlated errors; gate pass proves causal benefit. Exact model/effort
assignments remain hypotheses until validated on their intended role and execution context.

## When to cascade, route directly, or change the recovery action

**The literature does study applicability.** S6 §3 makes the central distinction: a cascade earns its initial
attempt when the resulting output provides materially better quality information than the input alone. S13
adds two different questions: is the cheap answer wrong, and would escalation actually fix it? Those targets
are not interchangeable. S14 shows that a failed coding attempt can make repair or fresh replanning preferable
to a stronger model. None supplies a universal list of task names safe to cascade.

For Orbit, classify both the problem and the available evidence:

| Situation | Recommended path for specification | Why / evidence |
|---|---|---|
| Fully specified, mechanically executable operation | Deterministic tool, with normal permission and result checks | No additional generation is needed to run a known test/fetch/diff. Choosing or interpreting it can be a separate reasoning task [D1/D2]. |
| Difficulty or consequence already clear; weak automatic verifier | Direct trusted capable execution plus proportionate independent review | An initial weak attempt may buy little information and create misleading artifacts. ACs, ambiguous diagnosis and architectural reasoning commonly fall here as a policy hypothesis, not a universal benchmark label [D2/D4]. |
| Bounded, reversible task; cheap candidate already qualified; independent verifier covers relevant failures; alternative demonstrably rescues them | Candidate for a bounded cascade | Post-attempt evidence can improve the next choice. Require complete-path quality/cost/latency evidence, not just a capable-sounding fallback [S4/S6/S13]. |
| Failed implementation with actionable execution feedback | Choose repair, fresh replanning, configuration change or escalation | A syntax/local repair and a flawed algorithm need different responses. An ordered price ladder can miss cheaper successful actions [S14]. |
| Missing facts, unavailable tools, exhausted context, infrastructure failure | Obtain evidence, restore prerequisites, reframe or stop as appropriate | Higher model capability does not itself fix absent inputs or an unavailable environment. S13's PopQA preflight illustrates shared knowledge failure, not a general ban on QA escalation. |
| No reliable pass signal; candidate and evaluator share the same blind spots | Do not automatically accept a cheaper path or assume a cascade protects quality | The dangerous error is a false pass: escalation never fires. Independent requirements coverage and review are needed [D4; S3/S6 estimator limitations]. |
| Token-level competence signals available and calibrated | Retain as an advanced research alternative | S15 is promising but requires signals/native control Orbit has not established; no current permission for workers to route themselves. |

A cascade has to pass **five applicability questions**, with evidence by workload/role rather than by label:

1. **Verification:** what does pass establish, what does it miss, and who defined the check? Measure false
   acceptance and missed requirements, not only false failures. The worker cannot weaken the acceptance
   contract to make its own output pass. Self-written tests supplement independent checks; they do not replace them.
2. **Rescue:** does the next action succeed on this candidate's failures? Aggregate benchmark superiority is
   insufficient; correlated failures and harmful switching can leave no useful ladder.
3. **Information:** does the attempt or verifier add predictive value beyond initial complexity/context features?
   S13's synthetic result disappears under such a control. A perfect oracle in replay is not a usable verifier.
4. **Economics and time:** after initial attempt, verification, handoff, repeats, review and later repairs, does
   the complete path improve the required frontier? Serial escalation can worsen tail latency even when mean
   money falls. Sampling-based disagreement is not free.
5. **Containment:** can failed work be isolated or reverted, can context be handed over without treating guesses
   as facts, and can the controller stop within authorized bounds? Stop can mean unresolved, never forced acceptance.

In a simplified two-action comparison, expected cascade resource use is initial attempt + verification +
escalation probability × (handoff + recovery), with downstream defect/repair cost added. Compare that against
qualified direct execution **at an acceptable quality level**. This is an accounting identity, not a calibrated
Orbit model or a justification to monetize away a quality constraint. S15 also cautions that counting tokens
without their model-specific compute/cost can misstate efficiency.

**Pass/fail is an output format, not a correctness guarantee.** A reproducer establishes a specific behavior;
a compiler establishes some language properties; CI covers the tests it actually runs. None alone certifies
requirements completeness. For open-ended engineering, a legitimate acceptance result may combine deterministic
checks, independent semantic review and later defect observations. Disagreement is a reason to investigate or
escalate, not proof that the majority answer is right [D3/D4].

Starting position is selective: bypass the low tier when known difficulty, consequences or verification weakness
make it inappropriate. Effort is another configuration dimension, not a universal monotone ladder. A stronger
model at modest effort may dominate a weaker model spending more tokens [S9, with output-budget limitations].
The intended mechanism is controlled selection and recovery, not “always start cheapest and climb until green.”

## Pool evidence

There is **no supported universal optimum roster size**. Two-model results, eleven-model replay, a 112-model
unseen-model benchmark and a four-worker MAS study answer different questions [S2–S7, S12]. Pool identity and
size are confounded in most expansions. S6's nested 3/5/11 analysis helps expose interaction with estimator
noise, but adding those particular models is not a pure size intervention.

An ideal selector with known outcomes, optional use of every model and no added overhead can ignore a newly
added candidate; its attainable frontier cannot get worse. This mathematical monotonicity fails as a practical
argument when a learned selector has finite labels, noisy comparisons, fixed profiling funds, increased decision
latency or mandatory exploration. More candidates can dilute observations and increase selection error. This
is an inference about estimation and operations, not a measured Orbit pool-size curve.

A specialist earns its place by rescuing meaningful tasks or reducing total resources at acceptable quality.
For recovery, measure conditional rescue, harmful escalation and shared-failure rates, not just marginal accuracy
[S13–S15]. A larger pool cannot repair a verifier that accepts bad work before another worker is considered.
Aggregate rank alone misses that: evaluate conditional success, joint failures and error categories within
work/role strata. Correlated failures reduce the benefit of cascades and ensembles. Shared vendor/training
families are a reason to investigate correlation, not proof of it. A candidate dominated on all measured
objectives in all relevant strata can be excluded provisionally; a lower average score is not domination if it
covers a rare required tool or task. Pricing, availability and quota may also make an otherwise redundant
worker useful.

Small rosters reduce calibration, maintenance and exploration cost. Broader complementary rosters may improve
coverage and quota flexibility. Effort variants can supply the useful diversity without another harness, or
fragment sparse data without material gain. Compare both alternatives; do not choose a model count from the
number of current registry entries. Do not adopt P4's claim that model-pair choice matters more than thresholds
as a universal quantitative law: its counterexamples are useful, but not a controlled factorial result.

## Configuration and compatibility

**Proposed comparison unit:** `(seat/role, harness + version, hosted provider + endpoint/protocol,
exact model snapshot, requested effort, applied effort, tool/permission/context configuration)`.
This worker tuple belongs to an execution path: deterministic operation, direct reasoning, bounded generation,
independently reviewed implementation or qualified recovery. Record the evaluator/acceptance contract separately
so an apparently better worker result cannot actually be a weaker test. A label like “high” or “Beam” is insufficient. An alias may change its backing snapshot; unknown application
must stay unknown. Output cap, instruction to be concise, reasoning-token budget and native effort are separate
controls [S9; P4 model-selection documentation]. Record defaults explicitly when knowable and never impute
historical effort from today's default.

Hard eligibility precedes suitability scoring: required tools and structured output, context capacity,
permission/sandbox behavior, credential availability, policy-approved data destinations, seat support, resume
identity and quota/budget availability. Eligibility may change as integrations improve. It is not a learned
quality preference. Registration in `chain/harnesses.mjs` permits validation; no empirical capability proof
is implied by a model regex or row.

Current BATCH accepts effort for Codex and Mirror, but Claude's registry `effort_values` is empty: the plan
interface **refuses an explicit Claude effort key**. That is an Orbit interface choice, not a claim Claude cannot
reason. Claude model-and-effort routing therefore needs an additional qualified interface before it can be
promised. Mirror's adapter passes `--reasoning-effort` and
reports a native default of `max`; manual/headless launch surfaces do not uniformly expose all BATCH controls.
Native subagents are subject to their harness's supported model/effort choices and inheritance, not the BATCH
engine schema. The current brief imposes headroom and authority constraints but supplies no common child selector.
`chain/launch-agent.sh` passes Claude's `--model` to the unit parent and sets child concurrency/depth caps;
those controls do not demonstrate per-child model selection or enforcement.

**Jev is a decision model; Beam is an execution worker.** `ops/design_map_jev.mjs` asks a pinned Jev snapshot
whether a query matches a candidate passage and validates a probability response. That is evidence of a
bounded decision API integration, not evidence Jev can select the best coding worker. A routing classifier
would need its own question, calibration, labels, latency and failure evaluation. Beam through Mirror owns
conversation/tools; its worker outcomes cannot be substituted for classifier accuracy. Existing design-map
reranking must not be called as a surrogate model router.

## Admission and learning

| Approach | Benefit | Failure mode / evidence obligation |
|---|---|---|
| Prequalification | Establish tools, permissions, context and bounded outcome competence before autonomous use | Cannot prove every task kind or drift resistance; narrow fixture success is insufficient. |
| Offline calibration | Tune scores/thresholds on representative labeled data without live exploration | Historical assignment bias and missing counterfactuals; all-model labels can be costly. |
| Shadow recommendation | Observe choice stability, disagreement, latency and eligible-set coverage without changing execution | Chosen-worker outcomes do not reveal how the recommended alternative would have performed. Shadowing is not free if classifier calls are billed. |
| Bounded online learning | Adapt from chosen-arm feedback and learn useful specialization [S7] | Early mistakes consume repair time/quota; delayed/noisy reward and missing outcomes can create harmful feedback loops. |
| Combined approach | Compatibility qualification plus calibration, observational/shadow checks and separately granted limited exploration | More machinery; requires shared action identity and accounting to avoid counting the same evidence twice. No stage sequence is authorized here. |

Cold start can use external priors, conservative rules, calibrated error vectors or explicit abstention.
Uncertain suitability should retain a trusted qualified configuration, not justify cheap exploration on live
work. A rule is not inherently conservative: “docs are easy” or “few points means weak model” can misroute
consequential judgment. Promotion must concern a role/configuration/verification contract, not a model name alone.
S5 supports transferring representations to new workers **after** profiling; it does not waive qualification.
Native-tool capability, permission behavior, effort application and task acceptance require direct evidence.
Prior operator decisions retain the model evaluation gate and point-in-time delegator authority; no worker
may decide its own routing, and this report does not create a resident coordinator.

Observed gate: `ops/backlog_ledger.mjs` uses five accepted candidate units, a twenty-unit roster-review marker,
first-pass tolerance .2 and cycle factor 1.5. These are existing policy constants, **not research-selected
sample sizes or statistical non-inferiority guarantees**. It compares candidate kinds and automatically chooses
an incumbent by row count unless specified; pooled results can hide kind mix. `roster_ready` is a count marker,
not an automatic admission action. The ledger covers closed rows with actuals, so missing/abandoned work creates
selection bias. Gate repair and better measurement are compatible with preserving its operational role.

### EN-MVXJ2FMF7G4P: what it unblocks, and what it does not

At the inspected revision, `ledgerRows` copies PR/outcome/CI fields from actuals. Session-form actuals lack them,
while `gateReport` counts explicit `outcome === 'accepted'` and excludes landed cycles. The enhancement proposes
landing-derived PR/accepted outcome, opt-in executed CI history and like-for-like landed cycle comparison.
These would make dispatch outcomes usable without post-merge evidence commits. The task is TODO in this checkout;
that says nothing about another session's uncommitted progress.

**Known contingency requiring resolution:** its out-of-scope note calls missing refusals “null-tolerant,” but
also explicitly says to record found work if they block every verdict. Current `metrics`
returns refusal coverage zero when unknown; `gateReport` produces a null refusal check and declares
`insufficient` if **any** check is null. Consequently the proposed outcome/CI/cycle repair alone need not produce
pass/fail for real dispatched rows. The task anticipates a fallback investigation; its prediction about present
behavior is wrong. The enhancement's implementer must reconcile refusal evidence or explicitly
review the missing-data policy. Do not backfill zero or silently waive the check. This is a specification gap
recorded here, not a new task or code change.

The repaired gate would support evidence-based **eligibility/promotion**. It would not select a model for a new
task, intercept a child spawn, measure reasoning effort, estimate counterfactual quality, or control budget per
call. Proposed dispatch-time routing consumes an eligibility decision plus current task/capacity information;
the gate need not be recomputed on the latency-critical path. Freshness and invalidation are specification
questions. Research and specification can proceed before this enhancement lands; using the current gate as the
basis for dispatch promotion should await a correct evidence path or explicitly reviewed equivalent evidence.

Feedback requirements: retain rejected, abandoned, repaired, timed-out and abstained work, independent CI/acceptance
and post-merge defects with observation windows. Separate provisional acceptance from mature observed outcomes;
recent work without enough observation is not demonstrated defect-free work. Attribute downstream investigation
and rework to the originating decision where evidence permits, and preserve uncertain attribution explicitly. Separate infrastructure failures from model failures without
removing their operating cost. Repair can be both an outcome and another attempt; credit assignment must not make
the repairing model appear to have solved the original task unassisted. Record assignment probability where
exploration is used; inverse-propensity or doubly robust analysis requires overlap and measured confounders [S8].
An unchosen worker's outcome is unknown, not failure. Exploration regret includes defects and operator burden,
not only billed tokens.

Proposed policy alternatives: per-kind conditional admission; probation with independent caps; quarantine on
compatibility/quality regression; temporary disablement on outages; retirement for sustained domination,
insufficient support or maintenance cost; requalification after snapshot/tool/effort changes. Thresholds,
monitoring windows and retirement evidence remain open. Current bounded Beam authorization is not generalized
to all models or roles.

## Pool evaluation questions

Later design must distinguish **portfolio improvement** from **selection improvement**:

- Keep the workload, grader, environment, budget basis and objective comparable. Examine nested pools and
  deliberately complementary pools, with identity differences named rather than attributing everything to size.
- Compare fixed selectors on a changed pool separately from selectors retrained for that pool. Account for
  additional labels, embeddings, hyperparameter search, training and calibration; amortize over an explicit
  traffic horizon rather than assuming unlimited future requests.
- Retain current defaults/quota guidance, best fixed eligible configuration, simple task/role rules and, where
  appropriate, a cost-matched random/convex-hull baseline. Evaluate the fixed model actually likely to replace
  routing, not only the most expensive option [S3, S10, S11].
- Oracle ceilings require full outcomes on the same tasks/configurations. Do not build an “oracle” from a
  selectively logged archive or compare an oracle verifier with a deployable judge as equals.
- Separate task holdout, repository holdout, time holdout and model holdout. Keep calibration/test disjoint;
  cluster related tasks and runs to avoid leakage from shared context or near-duplicate fixes.
- Need enough jointly evaluated cases to estimate error complementarity and enough accepted/rejected attempts
  to bound quality loss. A broad roster may be unjustifiable if labels per action are sparse. Exact sample size
  depends on baseline failure rate, acceptable loss, task clustering and desired uncertainty, none yet measured.

Open methodological choices include hierarchical sharing across effort variants, how much calibration a new
worker needs, workload reweighting, sequential versus fixed-horizon inference and whether a representative
counterfactual subset is affordable. Promotion requires evidence of the intended quality/resource tradeoff;
uncertainty or low coverage yields inconclusive, not a pass. No experimental arms, thresholds or budget have been
fixed by this research.

## Orbit boundary

This phase rechecked current launch/ledger anchors after the external and pool review, and rechecked registry,
plan effort and gate boundaries during the architecture synthesis. Source code remains at the revision named above. The distinction is
between selecting **a worker session** and selecting **an inference request inside that session**. Native
harnesses own tools, context management, permission handling and their child APIs; an API-compatible proxy does
not automatically implement those responsibilities.

| Current surface | Observed control and limitation | Source at inspected revision |
|---|---|---|
| Manual Ops dispatch | Shell choice of harness, worktree/brief setup and native launch; Mirror records an explicit provider/model, exact native session for interactive resume. No common task-quality selector on these paths. | `ops/agents.zsh` `_task_pick`, `_task_headless`; `ops/mirror_dispatch.mjs` `BEAM`, `prepare`, `run` |
| Headless dispatch | `providerArgs` launches Claude/Codex with passed flags; Mirror goes through adapter. Monitor records execution completion, not task acceptance. | `ops/dispatch_headless.mjs` `providerArgs`, `launch`, `monitorMirror`, `monitor` |
| BATCH | Plan validates/snapshots provider, model, hosted-provider ID, optional effort and reason; launcher consumes snapshot. Running plan has no automatic per-unit fallback/override. | `chain/plan-check.mjs` engine validation and snapshot; `chain/launch-agent.sh`; `chain/briefs/AGENT.md` “Subagents and model headroom” |
| Planning guidance | Existing quota rule: `modelAdvice` computes `models.prefer` when the selected account reaches its warning threshold and another account has known, lower usage; the brief uses it to propose the next plan/re-plan provider. It does not change a running plan. This is an incumbent routing rule, though not a task-quality selector. The requested legacy planner is deprecated. | `chain/headroom.mjs` `modelAdvice`; `chain/briefs/AGENT.md` “Subagents and model headroom”; `chain/batch_plan_brief.mjs` header; `chain/program_brief.mjs` |
| Native subagents | Brief requires the new worker's actual provider headroom and respects caps/dispatch tools. Launcher applies a parent model and child caps, not a common child-model selector. Enforceable child routing remains unproved. | `chain/briefs/AGENT.md` same section; parent `--model` and subagent caps in `chain/launch-agent.sh` |
| Registry | Three harnesses; model rows plus regex validation; capability/metering facts. “The registry chooses nothing.” Claude-only coordinator seats remain constrained. | `chain/harnesses.mjs` `HARNESSES`, `MODELS`, `claudeOnlySeatProblem`, `engineMetering` |
| Mirror boundary | Pinned 0.1.1, Reflection/OpenRouter routes; tool-using Reflection route qualified. Interactive resume only; no qualified read-only sandbox; provider cap external, actual dollars unknown. | `lib/mirror-adapter.mjs` `MIRROR_CHECKED`, `HOSTED_PROVIDERS`, `CAPABILITIES`, `launchPlan`, `resumePlan` |
| Outcome evidence | Derived closed-task ledger grouped by harness/model, unknown fields null. Actuals allow neither hosted provider nor reasoning effort. Gate computes a verdict, never selects/launches. | `ops/backlog_cli.mjs` `ACTUALS_FIELDS`, `actualsOf`; `ops/backlog_ledger.mjs` `ledgerRows`, `groupKey`, `gateReport` |
| Decision model precedent | Pinned Jev query/passage reranking; response validation and fallback to existing ranking. No worker-selection question. | `ops/design_map_jev.mjs` `QUESTIONS`, `validateResponse`, `createJevReranker` |

External constraints: an endpoint must actually serve the model and tools; a harness must offer the requested
child/effort/resume controls; provider terms and quota apply. Replaceable technical choices: plan-wide engine
scope, registry schema, absence of a dispatch selector, aggregation keys and adapters. Operator policies:
frontier native harnesses, admission evidence, no resident Chief-of-Staff, no self-routing workers and unchanged
running-plan model under resource shedding. Research can compare changing them, but implementation cannot
silently supersede them.

### Three scenarios for every serious option

Effort is relative **integration / continuing maintenance**, not person-days. “Unchanged” means no new Orbit
runtime selector, even if an external tool can advise an operator. Targeted changes preserve native execution
and existing state ownership. Substantial rework permits per-call interception or a different tool loop.

| Candidate | Orbit unchanged | Targeted adjustments | Substantial rework |
|---|---|---|---|
| **Minimal custom policy** | Keep defaults/quota/manual overrides; no new automation (none/low). Useful baseline. | Local eligible-set filtering plus qualified task/role rules at authorized dispatch boundaries; low decision overhead, quality still unproven (low–medium/medium). Must wire multiple launch surfaces and child controls. | Can still be baseline/controller in new executor (high/medium); cannot gain semantic prediction merely by moving the boundary. |
| **Adapt RouteLLM / UniRoute-style selector** | Offline advice only; research package does not select native sessions (low/low). | Extract recommendation from scorer, map to qualified native tuple, calibrate on Orbit outcomes (medium–high/high). RouteLLM binary limitation; UniRoute profiling requirements. | Own request loop/gateway for call-level selection/cascades (high/high); finer control but context/tool/permission and feedback responsibility expands. |
| **Not Diamond decision-only buy** | Operator may consult recommendations; no installed dispatch integration (low/low). | Endpoint returns model label; local policy maps/validates it and launches native harness (medium/medium). Keeps execution local; supported-model/effort identity and prompt disclosure must qualify. | Integrate recommendation/feedback at each stage/role (high/medium–high); more feedback opportunity, network/judge latency and lock-in exposure. No proof its objectives fit trajectories. |
| **OpenRouter hosted Auto / Switchyard** | Not a drop-in native session selector; current model allow-lists/adapter route qualification remain (none/low). | Only for an explicitly qualified API-accessible worker/provider route, preserving supported native harness; audit resolved model, account and policy (medium–high/medium). Broader native-only coverage unavailable by assumption. | Hosted inference for a redesigned worker loop/proxy (high/medium–high); buys serving/routing, increases data and API dependency; host policy changes affect outcomes. |
| **LiteLLM gateway and optional Auto Router** | No quality selector from load-balancing docs alone; existing launch remains (none/low). | Decision API/plugin may supply recommendations for a mapped eligible set, or gateway for separately qualified endpoints (medium–high/medium–high). Confirm actual feature licence and boundary. | Own gateway with logs/budgets/fallbacks, optional learned/decision routing (high/high). More operations and translation; do not stack retries invisibly. |
| **Switchyard library / native integration** | External experimental Claude plugin is not Orbit-wide selection; documented Linux x86_64/native-version requirements and unchanged subagents prevent claiming coverage (low/medium if separately adopted, not done). | Decision library/Task strategy can be adapted at a boundary; native plugin worth qualification for supported seats (medium–high/high). API and plugin maturity differ. | Per-turn Stage/Composite/Escalation and proxy child identity (high/high); most expressive tool-state feedback, highest continuity/permission qualification burden. |
| **Hybrid** | Human uses research/ledger plus existing launch, no automatic behavior (low/low). | Local eligibility/override, workflow/evaluator selection and optional purchased or adapted suitability scorer (medium–high/medium–high). Could conserve classifier calls; not yet shown better. | Hierarchical session/child selection plus trajectory escalation where justified (very high/high). Avoid two selectors silently fighting over actual model. |
| **Defer/no change** | Strong baseline when quality/data insufficient (none/low). Opportunity cost is unrealized savings. | Improve evidence independently of automatic choice (medium/low–medium); EN enhancement fits this boundary. | A new executor can retain fixed selection pending evidence; rework itself still needs justification (high/high). |

No integration here was run. “Feasible” means a documented boundary and identified required adaptation, not a
validated drop-in configuration.

## Options and economics

Bounded shortlist above covers hosted quality selection, open-source quality selection, operational gateways,
custom, hybrid and defer. Product claims below are **documented capabilities**, not independent quality evidence.
Source code, model weights, hosted service and enterprise features can have different licences.

| Option / sources | Control, visibility and feedback | Failure, maintenance, licence and data boundary |
|---|---|---|
| **Not Diamond [P2]** | `modelSelect` returns recommended model/session ID from caller candidates; cost/latency preference and custom evaluation-data training; feedback linkage. No verified native-effort optimization. | A decision-only boundary avoids sending worker inference through it. Recommendation errors require local timeout/abstention; hosted scoring internals and portable trained-weight export unverified. Hash-content option is documented, not a complete privacy guarantee. Current price/retention pages inaccessible: commercial terms unresolved, no price quoted. |
| **RouteLLM [P3]** | Four pretrained router types, threshold, configurable strong/weak pair, inspectable scores/evaluation; external embedding needed by MF/SW implementation. | Apache-2.0 code, separately governed dependencies/data/weights. Source head dated 2024-08-10: compatibility maintenance is a material burden. Local scorer can avoid a generation gateway, but embedding calls can disclose prompt data. No verified native-session adapter. |
| **OpenRouter Auto [P1]** | Current source classifies task, ranks trailing-seven-day market spend and filters by allowed/excluded models and cost tier. Actual model and opt-in task metadata visible. A cost tier is not reasoning effort. | Hosted, proprietary policy; no verified Orbit-outcome training/export. Default-set degradation, session stickiness conditional on re-ranking; empty eligible set fails. Wrong auto/beta plugin ID can silently ignore restrictions. Documentation says no added Auto fee beyond selected-model rate; other account fees/terms still need checking. |
| **OpenRouter Switchyard [P5]** | Up to three named candidates, two price-assigned tiers; optional middle fallback. Stage/capability/composite etc.; actual-model trace. | Hosted behavior differs from library defaults, and price-based “capable” is not measured capability. Routing failure may use caller order. Pin pool/version/algorithm, qualify data-policy filtering and fallback. Selected-model and judge economics must be verified for chosen mode, not inferred from Auto pricing. |
| **LiteLLM [P6]** | Base Router: operational balancing/cooldowns/retries, not task-quality proof. Separate Beta Auto Router adds tiers/classifiers and decision metadata; native decision APIs support decision-only use. | MIT outside enterprise restrictions; enterprise/add-on features require their own terms. Self-hosting retains control but adds service/log/Redis/upgrade burden; hosted inference/classifier providers still receive data. Failure and export behavior depend on selected plugin/config; label beta. |
| **Switchyard [P4]** | Rust core plus bindings; caller owns clients; Stage can return selection, other algorithms may call judges or return answers. Tool history, classifier and child-identity policies; target effort configuration has protocol-specific limits. | Apache-2.0; libsy beta, client/runner alpha, standalone server demo-only. Native Claude example requires Linux x86_64/glibc/CLI mods and leaves subagents on native selection. Proxy subagents require explicit identity. Credentials remain caller responsibility; hosted judges still see inputs. |
| **Minimal custom / hybrid** | Complete local reason/override/eligibility visibility; rules can skip a scoring call when no choice exists. Shared outcome records independent of scorer. | Own calibration/maintenance and responsibility for incorrect rules; hybrid adds network and dual-policy failure states. No evidence that building a learned router from scratch is cheaper than adapting. Keep interfaces replaceable; export local decisions/outcomes. |

No current execution-model token tariff is quoted: choosing a pool was explicitly deferred, and historical prices
cannot justify contemporary expected savings. The sole current fee statement above is verified from P1's Pricing
section on the access date. Relative effort estimates include ongoing model churn, adapters, failure handling,
data processing, evaluation and policy review, not just writing a classifier.

**Proposed full-cost account:** total accepted-work cost includes worker calls, cached-input writes/reads,
reasoning/output tokens, router/embedding/judge calls, retries, rejected attempts, repairs, transferred context,
profiling/training amortization, hosting, observability and operator review. Report paid money separately from
API-equivalent estimates and subscription capacity. Unknown provider charges are unknown, not free.

Subscription quota is a different resource from dollars or raw tokens. Shared windows, model multipliers,
reset times and other sessions can make a simple per-unit delta misleading. Lower API cost need not conserve
native subscription quota. Underused subscription capacity can make an API detour more expensive in cash even
when nominal tokens fall. Cross-provider quota headroom can be valuable without better quality.

A lower dispatch bill is not sufficient evidence of value. Rework from a wrong AC, weak implementation or
inadequate test can cost much more than the original generation. Independent evaluator operation and later
defect investigation belong in the account, including harm propagated by a subagent. Do not call a small local
rule economically superior until the quality and downstream cost of its decisions are measured.

For speed, distinguish selector overhead, queueing/launch delay, time to first useful work, active execution,
repair/review delay and end-to-end accepted delivery. Cache loss and serial judging can erase nominal model-speed
gains. A decision at a long session's start may amortize its cost; classifying every tiny subtask may not.
Conceptually, route only when expected resource/quality gain exceeds decision and switching overhead, but this
is a hypothesis to quantify, not an implemented rule or numerical threshold.

## Transfer to Orbit

The relevant transfer target is a complete engineering workflow, not an isolated prompt. The operator wants
high-quality accepted work faster and with fewer resources. That calls for **role and workflow allocation**,
not a blanket downgrade of task sessions.

| Engineering activity | Proposed starting treatment | Evidence status / qualification |
|---|---|---|
| Execute a prescribed test, fetch known data, compute a diff or metric, print/format known fields | Deterministic command/tool; avoid a separate LLM where it adds no judgment | Supported design guidance [D1]; execution remains subject to permissions and result checks. |
| Extract bounded facts or summarize supplied output | Qualified smaller configuration if fidelity is checkable | Hypothesis requiring role-specific results; omissions can still mislead the parent. |
| Write ACs or specifications; choose test coverage; reconcile requirements; diagnose ambiguous bugs | Trusted capable reasoning configuration, with effort appropriate to ambiguity and consequences | A quality-protecting proposed default [D1/D2/D4], **not proof that a named frontier model at high effort always wins**. |
| Implement a bounded, reversible correction with independent reproducer and adequate regression checks | Compare direct capable execution with qualified candidate plus bounded recovery | S6/S14 support the mechanism; Orbit rescue rates and verifier coverage remain unknown. |
| Review semantics, integration consequences or security-sensitive changes | Independent evaluation matched to failure type, with capable review where needed | D4; a different model is not automatically independent or reliable. |

“Bash,” “tests” and “docs” are not difficulty classes. Running a known script differs from designing a migration;
running a suite differs from deciding which missing behavior it should catch; formatting ACs differs from
establishing their completeness. A suitable routing description includes role, ambiguity, required knowledge,
tools/context, consequences, reversibility and verifier strength. Task points/kind alone are insufficient.

Manual dispatch chooses a task session; BATCH currently fixes a plan engine; native children choose delegated
roles within harness controls. Mid-trajectory recovery is a separate decision. The proposed controller must
respect those boundaries rather than pretend one API gateway intercepts all of them. Parent acceptance and
coordination cost determine child-route value: a plausible but wrong child answer can damage a strong parent.

S2/S3 give useful baselines but mostly single-response evidence. S6 uses oracle verification in its code setting;
S14 judges recovery with benchmark tests on selected initial failures. Neither establishes an adequate verifier
for arbitrary repository work or measures defects missed by those tests. They offer closer executable-task
evidence, with precisely those transfer limits. S10 is a live agent study but not repository delivery.
No study here measures Orbit's downstream defects. Transfer is a reason to qualify these mechanisms, not to
reject them or inherit their savings. A verified current default is the fallback when suitability is uncertain.

Persisted memory remains separate. The older bounded-factual report's population and “no question events”
observation do not describe today's dispatch question. Its authority/cache cautions remain relevant; current
registry/ledger source supersedes its historical absence claims.

## Proposed architecture shape

**Specify one Orbit routing policy boundary with replaceable predictors, native execution adapters, and an
independent acceptance/recovery boundary.** This is the recommended shape for specification to fill out, not a
final interface design, new service deployment or implementation task sequence. It combines D1–D4 with the
routing/cascade distinctions in S6/S13/S14 and current Orbit ownership in R1–R6.

```mermaid
flowchart TD
  W[Task or delegated role and acceptance contract] --> C[Characterize work and verification needs]
  O[Operator selection and policy] --> E[Eligibility and override enforcement]
  G[Qualified configurations and evidence freshness] --> E
  C --> E
  E --> R[Select execution path and configuration]
  P[Replaceable rules or learned or bought predictor] --> R
  R --> T[Deterministic tool or native worker]
  T --> V[Independent evaluation appropriate to failure modes]
  V --> A[Accept with stated evidence and observation status]
  V --> H[Recovery controller: repair, replan, escalate, restore inputs or stop]
  H --> E
  R --> L[Decision and lifecycle outcome record]
  V --> L
  A --> L
  H --> L
  L --> G
```

The loop is conditional and bounded; it does not mean every task is retried. Evidence updates to qualification
are reviewed under admission policy, not automatic promotion from a single accepted attempt.

**Feasibility boundary:** the map expresses the intended responsibilities, not controls Orbit already exposes.
The supported starting boundary is session dispatch and plan/re-plan selection. Child routing is included only
where specification can establish enforceable native selection and observable applied settings; otherwise it
remains outside automatic coverage. Claude effort is likewise unavailable through the current BATCH interface.
Do not simulate either capability with prompt instructions. Retain them as explicit qualification questions,
with scoped coverage or an approved interface/policy change as the possible outcomes.

| Component | Responsibility and proposed contract | Specification must resolve |
|---|---|---|
| **Work and acceptance contract** | Identify task/parent/role, requirements, allowed side effects and the evidence needed for acceptance. Distinguish generating checks from executing them. | Which existing briefs/ACs supply reliable fields; who owns semantic coverage; what cannot be reduced to binary checks. |
| **Work characterization** | Describe complexity, ambiguity, required knowledge/tool/context, consequences, reversibility and verifiability. Use declared facts or deterministic extraction where possible; a classifier is optional. | Feature provenance, unknowns, classifier calibration and whether classification adds value over existing metadata. No universal scalar “complexity” is assumed. |
| **Qualified action registry** | Track execution tuples and role-specific eligibility, with supporting evidence/version/freshness. Include deterministic actions and approved recovery options. | Configuration identity, validation scope, gate integration, admission exceptions, drift and retirement. Registration remains distinct from qualification. |
| **Policy and selection controller** | Enforce hard constraints and explicit override, select a workflow plus initial tuple, and abstain to a trusted path on inadequate evidence. Predictors recommend; they cannot grant eligibility or waive acceptance. | Precedence, failure behavior, budgets, quality requirements and how predictions are converted to choices. Compare rules, adapted scoring and decision-only buy. |
| **Native execution adapters** | Apply authorized settings at supported session/plan boundaries, and child boundaries only when qualified; expose actual configuration and execution result. | Enforceable child controls; Claude effort interface; requested versus applied settings; plan-wide restrictions; resume/context continuity and permissions. Unsupported selection must not silently degrade. |
| **Evaluation and recovery controller** | Match checks/review to failure modes; distinguish false pass, code failure, missing facts and infrastructure failure. Choose accept, local repair, replan, configuration change, escalation or unresolved stop. | Extend the incumbent acceptance mechanisms mapped below; establish verifier coverage and independence, conditional rescue, context handoff, rollback/isolation and bounded retries. Cascade only when the applicability questions are satisfied. |
| **Lifecycle evidence** | Link initial choice, attempts, parent effects, independent reviews, provisional acceptance, escaped defects and repairs. Record spend/quota/tokens and delivery latency across the chain. | Observation windows, attribution, missingness/censoring, propensity/counterfactual support, storage/data policy and outcome export. |

These are responsibilities, not seven processes or a resident orchestration agent. Existing commands/adapters
may own several of them. Routing remains with the authorized caller/delegator; workers can emit facts or request
help, but cannot select their own route, change grants or certify their own acceptance.

**Build/buy boundary:** Orbit should own eligibility, override, execution authority and lifecycle evidence.
An adapted scorer or hosted decision-only service may supply suitability predictions. An operational gateway
can serve a qualified API route without becoming the authority for all native sessions. Keep prediction inputs,
outputs, actual execution and outcomes inspectable so the scorer is replaceable. No particular transport,
record schema, model roster or orchestration framework is selected here.

The architecture also permits a useful no-new-model path: remove unnecessary LLM orchestration around fully
specified commands while retaining the trusted reasoning worker. This follows D1 and preserves quality better
than assuming all savings must come from weaker execution. Whether it produces material Orbit savings is a
measurement question, not a claim of already observed benefit.

## Recommendation and sensitivity

**Proceed to specification of the architecture above. Prefer targeted adaptation of Orbit's existing native
boundaries, with conditional recovery. Do not select hand-written rules as the winning suitability algorithm
before comparison.** This resolves the architectural direction while leaving evidence-dependent mechanisms open.

| Scenario | Recommended disposition | Strongest alternative / sensitivity |
|---|---|---|
| Orbit unchanged | Retain trusted defaults, the existing `models.prefer` quota rule and authorized exceptions. No common task-quality selector is present. | **Defer + measure is a serious outcome:** U1 has not established that any new selector improves the incumbent's complete delivery frontier. External advice does not enforce native child settings or independently qualify a worker. |
| Targeted adjustments | **Preferred specification scope:** Orbit-owned workflow/configuration policy, native adapters, independent evaluation and bounded recovery. Deterministic operations avoid needless generation; rules are a baseline, with adapted or bought predictions interchangeable. | Decision-only buy may beat adaptation when compatible and economical. Learned scoring becomes more attractive with representative labels and complementary workers. Unknown quality favors the trusted path, not the cheaper one. |
| Substantial rework | Retain agent-aware libraries or controlled per-call routing only for a demonstrated gap in the targeted shape. | Switchyard/cascade frameworks may win where informative tool feedback and interception justify their continuity/permission cost. A gateway-centric executor is not the present recommendation. |

The recommendation is driven by control over whole-work quality and evidence, not the few milliseconds saved by
local rules. D1/D2 argue against heavyweight generation for every operation; S2/S14 argue that trained selection
can be valuable; S6/S13/D4 make verification and rescue prerequisites for safe escalation. The evidence is stronger
for these boundaries than for any particular predictor or contemporary model roster.

Automatic-with-override is the operator's intended direction, not an observed performance result. Specification
should make its activation conditional: retaining fixed/default execution while improving configuration and
outcome evidence can win if a selector has insufficient headroom or unproved quality. Defer is supported by
S3/S10/S11 and U1/U10, not merely by an objection to integration effort. No learned predictor or live cascade
is justified by this report alone.

### What to stop pursuing in this specification

| Exclude or defer | Reason | Reopen only if |
|---|---|---|
| Universal “task kind/points → model” lookup as the quality policy | Execution, judgment and consequences differ within a kind; no validated universal map exists. | Role-specific evidence supports a bounded rule, including its failure cases. |
| Cheapest-first for every bug or task; promote until any test passes | False passes prevent escalation; recovery is not a monotone ladder; difficult work may deserve a capable start. | A particular workload passes the cascade applicability requirements, including independent acceptance and rescue evidence. |
| Worker self-confidence or self-authored tests as the sole acceptance signal | Confident errors and shared blind spots can hide defective work [S13/S15/D4]. | Additional validated evidence makes the combined acceptance contract adequate; sole self-certification stays excluded. |
| Building a novel learned router from scratch | Existing methods offer relevant baselines; Orbit has not established data or an unmet algorithmic need. | Adapted/purchased methods fail a documented requirement despite adequate data. |
| Broad pool expansion and unrestricted online exploration | Sparse labels, calibration burden, regret and downstream defects can overwhelm marginal gains. | Complementary capabilities and a separately authorized, bounded learning design justify additions. |
| Inference-gateway replacement, token-by-token model switching, activation/logit-based self-escalation as the starting architecture | Higher state/control burden; native capabilities and incremental benefit are unproven [P4/S15]. | Qualified measurements show boundary-level selection/recovery cannot capture necessary gains and policy changes are approved. |
| Multi-sample voting on every task or every child | Expensive, potentially correlated and unsuitable for noncanonical outputs [D3/S13]. | A bounded decision benefits from calibrated disagreement at acceptable complete-path cost. |
| More broad vendor shopping or a resident routing agent | Neither resolves current verification/control/data gaps; a resident role conflicts with policy. | A concrete unmet interface requirement changes the shortlist; policy reconsideration would be explicit. |

These exclusions narrow specification, not the scientific landscape. Serious external candidates remain in the
three-scenario comparison; they are deferred for stated reasons rather than hidden by current incompatibility.

Sensitivity: reliable cheap verification and high conditional rescue favor cascades; ambiguous requirements,
poor verifiability, high consequences or tight tail-latency constraints favor direct capable execution. Strong
cheap-fixed performance reduces predictor headroom. Complementary roles favor learned selection; low volume
and model churn raise amortization cost. Native subscription capacity can reverse API-price economics. Model
or effort changes require fresh qualification, not just a new alias in a rule.

Exit path: local authority, contracts and outcome export survive replacement of the predictor. Disablement
restores a known qualified fixed path without unexpectedly mutating an in-flight worker. Qualification questions
are concrete: can the chosen settings actually be applied; can unacceptable outputs be detected; can recovery
rescue them; and does the complete engineering result improve under the quality constraint?

## Evidence and integration

One shared claim/question/evidence/implication register; Q IDs also drive the Coverage map.

| ID / question | Claim and strength | Evidence | Implication / gap |
|---|---|---|---|
| Q1 What is success? | Whole-pipeline engineering quality constrains resource optimization; initial completion is insufficient (operator direction/supported synthesis) | S10–S11/S13; D4; delivery baseline R8 | Independent acceptance, delayed defects, parent effects and rework; U1/U10. |
| Q2 Where/when route? | Whole-session, plan, child and per-call decisions are distinct (observed/supported) | R1–R5; P4 native/subagent docs | Common policy may have separate adapters; child interception U2. |
| Q3 Model and effort jointly? | Worth comparing, not interchangeable with output caps (supported/hypothesis) | S9; R1/R2; P4 effort rules | Track requested/applied/default effort; U3. |
| Q4 Build/buy/adapt? | Decision-only buy can retain native execution; gateway is not automatically a session selector (supported) | P1–P6; R3–R5 | Three-scenario assessment; commercial/compatibility U4. |
| Q5 Which family leads? | Workflow/configuration controller with conditional recovery is the recommended shape; no universally winning predictor (synthesis) | S1–S15; D1–D4 | Specify boundaries; compare rules/adapted/bought predictions; U1/U5/U10. |
| Q6 How big/diverse a pool? | Complementarity can help; learned performance not monotone in size (supported/inference) | S4 Fig.4; S5; S6; S12 count caveat | Separate portfolio/selector effects; U5. |
| Q7 Must every model be tested? | Compatibility and calibration evidence needed; unseen-model representation can transfer (supported) | S5 Appendix E; P4; R6 | Registration ≠ qualification; U3/U5. |
| Q8 Can trial/error learn suitability? | Bounded learning is plausible; missing counterfactuals/selection bias remain (supported) | S7 §§2–5; S8; R6 | No unrestricted exploration; U6. |
| Q9 Can gate support dispatch? | EN enhancement addresses attribution; current refusal-null logic remains consequential (observed) | R6; EN-MVXJ2FMF7G4P; R9 | Repair/equivalent evidence before gate-backed promotion; U7. |
| Q10 Tools/context/resume? | Hard constraints cannot be inferred from model rank (observed/supported) | R1–R5; P4 | Preserve boundary qualification and continuity; U2/U3. |
| Q11 What is full cost? | Router/judge/repair/context/training/ops and subscription quota change economics (supported) | S2, S6–S11; R8; P1–P6 | No transferred savings or zero-filled unknowns; U8. |
| Q12 Who controls override/fallback? | Caller/delegator under operator policy, not worker self-routing (policy/proposed) | R5; prior operator decisions | Explicit locks, eligible fallback, fail/abstain; U9. |
| Q13 Drift/admission/retirement? | Model/provider/effort changes need evidence refresh (supported/proposed) | S5; P1/P4; R1/R6 | Policy/version invalidation and retirement criteria; U5/U9. |
| Q14 Jev versus Beam? | Decision skill evidence differs from execution skill evidence (observed) | R7/R9 | Separate classifier and worker evaluation; U6. |
| Q15 Evaluation and sufficient evidence? | Research supports specification but not activation (synthesis) | Matrix, current ledger gaps | Architecture component map and deferred evaluation decisions; U1–U10. |
| Q16 Does earlier implementation help? | Potential cumulative savings, but unknown net benefit (hypothesis) | S10–S11, Q9, operator clarification | Prefer targeted native integration; preserve quality over first-attempt savings. |
| Q17 What should and should not cascade? | Post-attempt information, verifier adequacy, conditional rescue, complete-path economics and containment decide applicability (supported synthesis) | S6 §3; S13–S15; D3/D4 | Applicability matrix and qualified recovery, not universal cheapest-first; U10. |
| Q18 Is pass/fail sufficient? | A binary verdict may falsely accept incomplete work; evaluator scope and independence matter (supported) | S3/S6 oracle limits; S13; D4 | Separate acceptance contract, worker tests and semantic review; U10. |
| Q19 What map should specification fill out? | Work contract → characterization → eligibility → workflow/configuration selection → native execution → evaluation/recovery → lifecycle evidence (proposed) | D1–D4; R1–R6; S6/S14 | Proposed architecture diagram/component contracts; native child feasibility U2. |
| Q20 Which work can avoid an LLM? | Executing fully prescribed mechanical operations can be deterministic; deciding what to execute may need reasoning (guidance/inference) | D1/D2 | Separate running tests/fetch/diff from defining coverage/diagnosis; no model assignment inferred from “Bash” alone. |
| Q21 What should not receive more investigation now? | Universal ladders, self-certified acceptance, novel router training, broad pool expansion and token-level interception are excluded/deferred from initial specification (recommendation) | S2/S3/S13–S15; D1–D4; R5 | Explicit exclusions and reopening conditions in Recommendation and sensitivity. |

### Source/evidence register

All primary URLs below were read on 2026-11-02. Version is the inspected version, not an assertion of latest
publication. Author lists abbreviated with “et al.” where long. Missing fields are recorded rather than guessed.

| Key | Primary source / version | Decisive locators and limits |
|---|---|---|
| S0 | MilkThink-Lab contributors, [Awesome-Routing-LLMs](https://github.com/MilkThink-Lab/Awesome-Routing-LLMs/tree/ee471a690e38d29840770e8f128d9d82e54a6718), revision/date above | Discovery only; link corrections demonstrate why labels must be checked. |
| S1 | Yasmin Moslem, John D. Kelleher, [Dynamic Model Routing and Cascading for Efficient LLM Inference: A Survey](https://arxiv.org/html/2603.04445v3), v3 2026-08-30, arXiv record says TMLR 2026 | §§1.4, 2–7, 9, Tables 2–4; taxonomy and noncomparability, not reproduced meta-analysis. |
| S2 | Isaac Ong et al., [RouteLLM: Learning to Route LLMs with Preference Data](https://arxiv.org/html/2406.18665v4), v4 2025-02-23 | §§4–5, Tables 1/6/7, Appendices B/D/E. Primary full text and code, no native-worker experiment. |
| S3 | Qitian Jason Hu et al., [RouterBench: A Benchmark for Multi-LLM Routing System](https://arxiv.org/html/2403.12031v1), v1 2024-03-18 | §§3–6; Appendix A/C; dataset/metric and simple-baseline evidence. |
| S4 | Lingjiao Chen, Matei Zaharia, James Zou, [FrugalGPT](https://arxiv.org/html/2305.05176v1), v1 2023-05-09 | §§3–4, Tables 1–3, Fig.4; later TMLR-2024 version not substituted silently. [Author code](https://github.com/stanford-futuredata/FrugalGPT). |
| S5 | Wittawat Jitkrittum et al., [Universal Model Routing for Efficient LLM Inference](https://arxiv.org/html/2502.08773v2), v2 2025-07-22 | §§5–7, Fig.2/3, Appendices E/F; [OpenReview record](https://openreview.net/forum?id=ka82fvJ5f1) identifies ICLR-2026 publication; full published PDF blocked. |
| S6 | Jasper Dekoninck, Maximilian Baader, Martin Vechev, [A Unified Approach to Routing and Cascading for LLMs](https://arxiv.org/html/2410.10347v2), v2 2025-02-14 | §§2–5, Tables 1/2, Appendices D/E/H; noise, oracle quality and differing cost measures. |
| S7 | Pranoy Panda et al., [Adaptive LLM Routing under Budget Constraints](https://arxiv.org/html/2508.21141v1), v1 2025-08-28; [Findings EMNLP 2025 record](https://aclanthology.org/2025.findings-emnlp.1301/) | §§2–5, Fig.3, Tables 2/3, Appendix D; simulated stream and unconstrained learning bucket. |
| S8 | Asterios Tsiourvas, Wei Sun, Georgia Perakis, [Causal LLM Routing: End-to-End Regret Minimization from Observational Data](https://arxiv.org/html/2505.16037v1), v1 2025-05-21 | §§2/4; Appendices B/C. Inspected preprint; not a production claim. |
| S9 | Jiaqi Xue, Qian Lou, Jiarong Xing, Heng Huang, [R2-Router: A New Paradigm for LLM Routing with Reasoning](https://arxiv.org/html/2602.02823v1), v1 2026-02-02 | §§3/5/6, Tables 1–6, Appendix B. Index labels ICML-2026, but inspected evidence remains this preprint. Split/pool inconsistencies unresolved. |
| S10 | LangChain, [How many of your agent's calls actually need a frontier model?](https://www.langchain.com/blog/switchyard-agent-routing-benchmark), live engineering report, accessed 2026-11-02 | “What we measured”, “Budget for a range”, “When not to use this”, exact server config. Not peer-reviewed; current page may evolve. |
| S11 | LLM Gateway, [Smart Routing Benchmark: Cost and Quality](https://llmgateway.io/blog/smart-routing-benchmark), 2026-09-26 | [Protocol](https://llmgateway.io/benchmarks/smart-routing-2026-09-26-protocol.json) and [results](https://llmgateway.io/benchmarks/smart-routing-2026-09-26-results.json) inspected for IDs, settings and provenance; both scoring versions, intervals and cap sensitivity. Vendor study, not reproduced. |
| S12 | Yanwei Yue, Guibin Zhang, Boyang Liu et al., [MasRouter: Learning to Route LLMs for Multi-Agent Systems](https://arxiv.org/html/2502.11133v1), v1 2025-02-16 | §5, Tables 1/2, Appendix D/E; [author code](https://github.com/yanweiyue/masrouter). Index says ACL-2025; inspected v1 lacks some reproducibility detail. |
| S13 | Ramin Pishehvar, Andrea Morandi, Mahesh Viswanathan, [Evaluating Escalation Signals for LLM Routing: Targets, Controls, and Five Ways to Fool Yourself](https://arxiv.org/html/2610.07354v1), v1 2026-10-05, preprint | §§3.3–3.7, 6.1–6.6, 7 and 9; target definitions, difficulty controls, rescue headroom and sampling economics. Actual generations; not an Orbit trial or universal escalation policy. |
| S14 | Qijia He et al., [CodeRescue: Budget-Calibrated Recovery Routing for Coding Agents](https://arxiv.org/html/2607.19338v1), v1 2026-07-21, preprint; [author code](https://github.com/Qijia-He/agent-budget-control) | §§3–5, Tables 1–4, Appendices B/C; recovery action complementarity and cost calibration. Main text includes metadata in inputs while Appendix B describes problem/feedback only; reproduce from audited code before inheriting features/results. Not a quality guarantee. |
| S15 | Nadeem Shaikh, [Knowing When to Ask for Help: Bayesian Self-Escalation in Hierarchical LLM Agents](https://arxiv.org/html/2608.24087v1), arXiv v1 2026-08-25; inspected text labels itself version 1.1 | §§8/10, Table 3; token-signal calibration and shared failures. Real-model addition differs from earlier simulation-only internal version; theorem's optimal dynamic program is not the measured policy. |
| P1 | OpenRouter, [Auto Router source](https://github.com/OpenRouterTeam/docs/blob/main/guides/routing/routers/auto-router.mdx), current on access date | How It Works, settings, stickiness, pricing and failure behavior. Moving docs, not pinned service release. |
| P2 | Not Diamond, [modelSelect v2](https://docs.notdiamond.ai/reference/token_model_select_v2_modelrouter_modelselect_post), current on access date | Candidate label return, feedback ID, hash_content, tradeoff/custom-router limits. Pricing/retention not verified. |
| P3 | LMSYS, [RouteLLM source](https://github.com/lm-sys/RouteLLM/tree/0b64fdafe049e596a3f5657c219329f24af24198), head 2024-08-10 | README Routers/Calibration/Model Support and LICENSE (Apache-2.0). No current compatibility certification. |
| P4 | NVIDIA, [Switchyard source](https://github.com/NVIDIA-NeMo/Switchyard/tree/bdd7647b5d55be46b19764136128646edb08692e), head 2026-10-31; README describes v0.3.0 | README stability, [model selection](https://github.com/NVIDIA-NeMo/Switchyard/blob/bdd7647b5d55be46b19764136128646edb08692e/docs/routing_algorithms/model_selection.md), [Claude example](https://github.com/NVIDIA-NeMo/Switchyard/blob/bdd7647b5d55be46b19764136128646edb08692e/examples/claude/README.md), [subagent routing](https://github.com/NVIDIA-NeMo/Switchyard/blob/bdd7647b5d55be46b19764136128646edb08692e/docs/routing_algorithms/subagent_routing.md). Source contracts, not exercised. |
| P5 | OpenRouter, [hosted Switchyard](https://openrouter.ai/docs/guides/routing/routers/switchyard-router), current on access date | Candidate-to-tier mapping, algorithms, fallback. Hosted wrapper is not identical to P4. |
| P6 | LiteLLM, [Router](https://docs.litellm.ai/docs/routing), [Beta Auto Routing](https://docs.litellm.ai/docs/proxy/auto_routing), [Decisions API](https://docs.litellm.ai/docs/decisions/providers), [licence](https://github.com/BerriAI/litellm/blob/main/LICENSE), current on access date | Separate serving from quality selection; MIT/enterprise distinction; decision metadata, not accepted-work proof. |

### Design-map evidence and its limits

The initial own-task benchmarking entry alone did not answer complexity routing. The following additional
entries were read in full, after the two routing/escalation queries recorded in Search and coverage. Their
confidence is **stated guidance**, not measured Orbit performance or a certification of the cited books' numeric
claims. Entry paths are relative to the external design-map root; no corpus contents were changed.

| Key / exact entry | Source provenance in the entry | Applied conclusion and limitation |
|---|---|---|
| **D1 `LLMF-05B-COST_LATENCY_AS_CONSTRAINTS`**, `entries/performance/LLMF-05B-COST_LATENCY_AS_CONSTRAINTS.md` | `large-language-models-in-finance.md`, chapter 5, §5.4.9, lines 22433–22446 | Allocate deterministic operations, classification and synthesis differently; parallelize independent tools. Supports avoiding an LLM for known mechanical execution, not a universal claim that small classifiers are adequate. |
| **D2 `AGR-05B-META_PIPELINE_ROUTING`**, `entries/architecture-and-boundaries/AGR-05B-META_PIPELINE_ROUTING.md` | `agentic-graphrag.md`, chapter 5, “Hybrid Architectures,” lines 4477–4508 | Route by complexity/uncertainty to sequential, exploratory or iterative workflows. Adopt the workflow-selection pattern; do not inherit its assertion that classifier latency is always outweighed by gains. |
| **D3 `AAEG-06A-SELF_CONSISTENCY_VOTING_AGREEMENT_SIGNAL`**, `entries/ai-engineering-and-agents/AAEG-06A-SELF_CONSISTENCY_VOTING_AGREEMENT_SIGNAL.md` | `ai-agent-engineers-guide.md`, chapter 6, “Self-Consistency Voter,” lines 2927–2972 and 3286–3322 | Disagreement can trigger escalation when answers can be canonicalized. Excludes unconstrained prose from simple voting; correlated agreement is not truth. Its suggested sample counts/accuracy are not adopted; S13 challenges economics and signal generalization. |
| **D4 `PLEP-01A-LAYERED_EVALUATOR_SELECTION`**, `entries/testing-and-verification/PLEP-01A-LAYERED_EVALUATOR_SELECTION.md` | `practical-llm-evaluation-for-production-systems.md`, “Evaluator selection” / “Choose evaluators by failure mode,” lines 3848–3880 and 4860–4904 | Match deterministic/reference/trace/judge/human evaluation to failure and consequence. Supplies the independent evaluation boundary; does not prove any chosen judge is accurate. |

Previously consulted `BAAA-02A-BENCHMARK_YOUR_OWN_TASK` supports task-specific comparisons, **not rules-first
selection**. Project entries `PH65240581FB93461D9D61-S1-KEEP_THIN_HARNESS_LAYER` and
`PH5CAE5DCF8636C4000CE9-S1-ACTUALS_RECORD_HARNESS_AND_REASON` supply current native-harness policy and identity/reason
provenance. Those policies constrain implementation today; they do not establish empirical superiority of a
router. D1–D4 materially inform the proposed architecture, evaluator requirements and exclusions above.

Repository sources resolve relative to this report; identifiers/functions above make them findable without
unstable line numbers:

- **R1:** [harness registry](../../chain/harnesses.mjs).
- **R2:** [plan validation](../../chain/plan-check.mjs), [launch](../../chain/launch-agent.sh).
- **R3:** [headless dispatch](../../ops/dispatch_headless.mjs), [manual shell dispatch](../../ops/agents.zsh).
- **R4:** [Mirror dispatch](../../ops/mirror_dispatch.mjs), [Mirror adapter](../../lib/mirror-adapter.mjs).
- **R5:** [unit brief](../../chain/briefs/AGENT.md), [legacy planner](../../chain/batch_plan_brief.mjs),
  [current program brief](../../chain/program_brief.mjs), [quota rule](../../chain/headroom.mjs) `modelAdvice`.
- **R6:** [actuals fields/writer](../../ops/backlog_cli.mjs), [ledger/gate](../../ops/backlog_ledger.mjs),
  [dispatch evidence enhancement](../../backlog/en-mvxj2fmf7g4p.md).
- **R7:** [Jev integration](../../ops/design_map_jev.mjs); T-MVTDP8C3CBRK is its foundation, not router qualification.
- **R8 (historical):** [bounded routing](bounded-model-routing.md), [routing evidence](routing-evidence.md),
  [program caching](program-caching.md), [delivery baseline](delivery-evaluation-baseline.md).
  RS-MUY1I3Z7S8JQ/RS-MUW7E1HTO828 support authority/cache/accounting cautions; their dates and populations limit transfer.
  NF-MVHOH10JWQDR's registry/ledger proposals subsequently shipped through EN-MVHPYZ2OF657 and NF-MVHPYZ7FAHYF.
- **R9 (dated trial evidence):** [model intake and native Mirror trial](model-intake-harnesses.md#units-and-evidence),
  [sanitized trial snapshot](model-intake-native-mirror-trial.json). NF-MVOJ06M8FWHS added the native adapter.
  CH-MVHREO6SD9QN's Codex-door trial and CH-MVUG4YU8AOQI's native trial are distinct; neither grants router experiments.
- **R10 (acceptance mechanisms, rechecked at research merge `829adf86`):** [repository rules](../../AGENTS.md),
  [CI aggregate](../../.github/workflows/test.yml) `ci-ok`, [program outcomes](../../chain/program-model.mjs)
  `unit-accepted`/`first_pass_share`, and [Socrates](../SOCRATES.md). These describe current closure/check/review
  behavior, not a demonstrated semantic verifier.

R9 reports five small bugfix turns, four first-run-green merged PRs and one billing-blocked queued PR at its
recording, with unknown dollars. Its bounded standing-lane decision is an authorized operational exception,
not a computed gate pass or an effort-controlled comparison. This report did not relabel that fifth historical
row based on task status or inspect another session's worktree.

### Uncertainty and access register

| ID | Consequential unknown | Likely decision impact / resolution needed |
|---|---|---|
| U1 | Orbit quality/resource frontier, defect cost and acceptable non-inferiority loss | Could favor fixed/default over every router; needs representative independent outcomes and operator tolerance. |
| U2 | Which native child spawn controls can be enforced in each harness/version | Determines whether child routing is an adapter or substantial rework; validate at specification boundary, not by prompt promises. |
| U3 | Actual effort/snapshot/context/provider identity and compatibility | Prevents attributing gains and enforcing eligibility; requested settings alone insufficient. |
| U4 | Not Diamond current pricing/retention/export and exact supported pool/effort; production maturity of chosen integrations | Could disqualify a buy deployment or change economics. Public pricing/privacy attempts failed; no account access requested because no service purchase is selected. |
| U5 | Marginal pool value and new-model profiling burden under drift | Determines roster size and choice between fixed-pool and dynamic representations. |
| U6 | Delayed feedback, classifier calibration and counterfactual support | Determines whether learning is credible or rules/shadow/defer preferable. |
| U7 | Dispatch attribution repair plus missing-refusal policy | EN enhancement relevant before gate-backed dispatch promotion; unknown cannot be silently zero. |
| U8 | Actual subscription consumption, uncached/reasoning tokens, router latency and amortization | Could reverse price-based rankings; include costs of failed work. |
| U9 | Override precedence, fallback eligibility, quality stops and authority | Must be specified and validated before autonomous use; no numeric rules invented here. |
| U10 | Independent verifier coverage, false acceptance, conditional rescue and delayed defect attribution by role | Determines which paths can cascade or use a cheaper worker; absent evidence retains trusted execution and appropriate review. |
| A1 | UniRoute ICLR final PDF/forum inaccessible | arXiv v2 resolves method/sample questions, but final-version differences remain unverified; no conclusion relies solely on title or final-version claim. |
| A2 | R2-Bench complete pool and main split; older endpoint versions | Limits reproducible numerical comparisons, not the retained mechanism/counterexample conclusions. Obtain exact artifacts before treating them as evaluation templates. |
| A3 | [AgentRouter: Heterogeneous Model Routing for Cost-Optimal Multi-Step Agentic Workflows](https://arxiv.org/abs/2609.22951), v1 HTML unavailable | Abstract-only candidate not ranked. Could strengthen trajectory routing, but that family already retained; no claimed headline savings adopted and no operator download needed now. |

Potential durable curation, **not written to a corpus**: distinguish error detection from successful rescue
[S13]; recovery actions need not be an ordered model ladder [S14]; oracle quality estimates are not production
verifiers [S6]; native/plugin/proxy child control must be distinguished [P4]. These refine existing D1–D4 guidance
and remain bounded by workload/version. No persisted-memory capture is warranted.

## Decision and conflicts

The recommended architecture is a native-harness workflow/configuration controller with independent evaluation
and conditional recovery. Specification should fill out its components and acceptance contracts, not restart an
unbounded search for an “ideal model table.” Suitability scoring remains a bounded comparison between explicit
rules, adapted learned methods and decision-only purchase.

The reconciled decisions are:

- **Whole-pipeline quality governs savings.** Initial completion, token count or CI green alone cannot justify a
  route that increases missed requirements, downstream defects or repair effort. Preserve trusted execution
  where suitability evidence is inadequate; numeric quality criteria remain unresolved.
- **Simple baselines are necessary, not proven winners.** RouterBench Zero Router is not an engineering rule
  engine. S10/S11 undermine premium-only comparisons. S2/S14 provide positive learned-selection evidence.
- **The corpus supplies an architecture pattern, not empirical model assignments.** D1/D2 support deterministic
  operations and varying reasoning workflows; D3/D4 constrain escalation and acceptance. Their stated confidence
  does not make their thresholds or efficiency claims validated for Orbit.
- **Cascading is a conditional intervention.** S6 explains post-attempt information; S13 adds rescue/headroom and
  economic controls; S14 shows action complementarity; S15 shows calibrated signals and shared-failure limits.
  A binary-looking outcome is not sufficient evidence to turn it on.
- **Native execution and purchased prediction can coexist.** Buying a recommendation need not replace vendor
  harnesses. Proxy/subscription traffic, inference ownership or self-routing would require explicit policy review.
- **The current gate is useful but incomplete.** EN's attribution repair is relevant; missing refusals and
  lifecycle outcome coverage remain. Admission, dispatch selection and per-attempt acceptance are separate.

Research is sufficient to choose this architectural comparison boundary and begin specification. It is not
sufficient to assert that a cheaper configuration is safe for a particular role or to activate a live cascade.
Native child enforcement and verifier adequacy are consequential feasibility questions, not minor tuning.
One combined delivery plan follows the completed specification; no task breakdown or trial is authorized here.

Post-landing Socrates review (2026-11-02, requested Claude Opus 5.5, profile model `claude-opus-5-5[1m]`) prompted
the explicit quota baseline, native-control limits, S14 cost/verifier qualification and incumbent-acceptance map.
The review's proposed removal of the automatic-selection direction was not adopted: that direction comes from
the operator. Its underlying challenge is retained as a requirement that fixed/default execution can win the
comparison and automation can remain inactive. Reviewer claims were checked against code and primary text;
the critique is not independent empirical evidence that the architecture works.

## Evaluation design requirements

### Incumbent acceptance and the missing verifier contract

There is no single demonstrated semantic verifier to plug into the proposed architecture. The current
mechanisms have different purposes [R2/R5/R6/R10]:

| Current mechanism | What it establishes | What it does not establish |
|---|---|---|
| Local AC checks and PR `ci-ok` | Declared checks pass on the identified head; required CI gates merging. | That the ACs/tests cover the intended behavior, or that worker-authored tests are independent. |
| PR review and authorized merge | A recorded delivery/acceptance event; review may add substantive scrutiny. Repository rules require `ci-ok`, but do not require a GitHub approving review. | A uniform independent semantic review or defect-free delivery. Review presence, scope and findings must be distinguished from merge status. |
| Program `unit-accepted` / landed unit, ledger `accepted` | Delivery accounting and gate inputs; `first_pass_share` uses accepted units and recorded CI/failure evidence. | An independent correctness label or a complete denominator of failed/abandoned work. |
| Socrates | An optional, read-only critique of a Markdown document using a chosen profile/model. | A mandatory implementation verifier, executable regression suite, calibrated quality score or acceptance authority. |

**Proposed extension:** retain those signals separately and define who checks requirement completeness,
behavior and integration consequences for each eligible role. Independent rubric/reference checks, trace
review, capable review and delayed defect observation are candidate layers [D4]. A false-acceptance measure
needs a separate audit of provisionally accepted work and an observation window; counting green CI cannot
estimate it. The verifier contract and its coverage are prerequisites for claiming a route preserves quality,
not proof supplied by the routing ledger or this Socrates pass.

A defensible later evaluation must specify eligible task populations and dispatch granularity separately for
manual, BATCH and children. Include code, tests, docs/research and review strata where eligible, task risk/size,
context/tool demands and role. A short benchmark task is not interchangeable with an Orbit unit or a child.
Pin baseline/candidate configuration, environment, harness/tool versions, prompts, policies and source snapshots.
Require an acceptance contract whose coverage is not defined solely by the candidate worker. Include independent
requirements review, integration/behavioral checks and delayed defect observations where relevant. A different
reviewer model can still share errors; independence and evaluator competence need evidence.

Required comparisons: current defaults plus `headroom.modelAdvice`/`models.prefer` as consumed by the planning
brief, with its snapshot/no-in-flight-switch semantics; best fixed eligible configuration; simple static
rules; the retained selector alternatives. Distinguish portfolio, selector, effort and harness effects. Keep
assignment independent of post-outcome knowledge; separate training/calibration/test and time or repository
holdouts. Prevent shared-worktree/context contamination and duplicate-task leakage. Predefine how operator
intervention, retries, failed infrastructure and abandoned attempts enter accounting.

Outcome measures proposed for specification:

| Dimension | Necessary observation / caution |
|---|---|
| Quality | Accepted work against independent criteria; false acceptance, missing requirements, severity-weighted defects and post-merge regressions. Report observation windows and unresolved/censored outcomes; CI green alone is incomplete. |
| Repairs | First-pass with explicit denominator, correction attempts, rework tokens, reviewer/operator time; distinguish test flake, billing block and code defect. |
| Routing/recovery | Abstentions, overrides, invalid choices, eligible coverage and calibrated predictions; conditional rescue, harmful/wasted escalation, repair-versus-replan outcomes and false-stop rates. |
| Resources | Input/cache-write/cache-read/output/reasoning tokens; measured bill vs estimates; quota/time-window effects; all attempts, profiling/training and judge/router costs. |
| Speed | Selector and launch overhead; active task/child time; end-to-end accepted delivery; median and tail latency; useful throughput under concurrency. |
| Reliability | Tool/format/context failures, loops, unavailable models, unexpected versions and continuity loss; no success-only reporting. |

Compare upstream complexity prediction with incremental post-attempt information [S6/S13]. Distinguish detecting
a weak answer from predicting successful rescue; include an initial-feature baseline and shared-failure ceiling
only where joint outcomes exist. Audit whether a recovery dataset excludes unsolved cases [S14]. Do not mistake
a mean-cost guarantee for a quality guarantee or generated-token savings for wall-clock improvement [S14/S15].

Report denominators and missingness beside every metric. Use task-paired comparisons where possible and
uncertainty that respects clustering by task/repository/run; repeat stochastic executions where needed.
A power/sample-size or sequential-method analysis requires observed variance, failure rates and a chosen
minimum meaningful difference/non-inferiority margin. The gate's five-unit minimum cannot stand in for it.
Multiple pools/efforts and repeated looks require controls against selecting a lucky winner. No exact sample
size, arm list, numeric threshold or live assignment schedule is justified yet.

Supported now: measurements and control dimensions above; integration distinctions; comparative hypotheses.
Specification/further evidence must settle workload, acceptance rubric, causal design, feasible samples and
numeric decisions. Passing structural report checks proves none of these empirical hypotheses.

## Controls and observability

**Proposed requirements, not schema changes:** reconstruct each decision without retaining hidden reasoning
traces or secrets. Keep task/parent/child identifiers, role, eligible candidates/exclusions, requested and actual
harness/host/model snapshot/effort, unknown/default markers, tool/context/permission contract version, policy
version, reason/confidence where meaningful, override and fallback, assignment propensity if randomized,
latency/usage/outcomes and their provenance. Actuals currently omit effort/host; the existing group key can
conflate materially different configurations. Historical records must not be backfilled from current defaults.

Override alternatives to resolve: explicit task/plan lock; child policy inherited from the operator-approved
parent; and bounded per-role choices. In each case local hard eligibility remains enforced. An unavailable
explicit selection should visibly refuse or use an explicitly permitted fallback, never silently reinterpret
an override. Automatic classification should be bypassable and the actual choice inspectable. Disable/rollback
should restore a known fixed configuration without mutating in-flight sessions unexpectedly.

Budgets need independent limits for paid spend, subscription consumption, latency and exploration/repair burden.
Decider calls/retries must fit them. Alternatives include an absolute cap, per-work allowance, or aggregate
budget with reservations; unknown costs need an explicit conservative policy. Quality/non-inferiority and
promotion criteria need strata, uncertainty and independent outcomes. Stop/abstain on unsupported tools/effort,
unapproved destinations, invalid decisions, exhausted budget or sufficiently evidenced regression; exact values
and escalation ownership remain specification decisions.

Fallback design must distinguish decision-service failure, worker/provider failure and quality failure. A
fixed eligible incumbent, local-rule fallback or refusal are alternatives. Do not let a gateway retry and a
harness retry multiply attempts invisibly. Mid-trajectory changes require context/tool-state and cache continuity
validation; child routing requires real parent-child identity and bounded authority. Drift checks should cover
model snapshots, provider behavior, tool lists, task mix and outcome coverage, not just rising latency.

The acceptance contract must remain stable across retries: a worker cannot delete or weaken the criterion
that exposed its error and call that success. Record verifier origin/version, coverage, review identity and
result separately from worker-generated tests. Preserve failed artifacts as evidence while keeping unverified
claims out of authoritative handoffs. Recovery permissions and budgets are owned by the controller; no worker
self-escalation or quiet expansion of authority is implied by a request for help.

## Specification handoff

**Subsequent operator requirement (2026-11-02):** reconcile this specification with
[EN-MVZ2GQPWX1P7 — durable agent plans](../plans/durable-agent-plans.md#model-routing-crossover).
Model/effort choices, potentially different per stable plan stage, must persist when dispatching new tasks or
initiatives within the assignment’s explicit scope and across session recovery. Dispatch alone must not repeat
selection. New facts or changes requiring a different plan/effort can revise affected assignments with history;
requested versus actual settings and authorized fallback remain visible. This is a shared persistence/dispatch
requirement, not a selected routing algorithm or an implementation breakdown.

**The spec session should fill out the proposed architecture map, with targeted native-harness integration as
the preferred scope.** It should not begin with a blank page or with a presumption that cheap-first rules are
correct. Preserve automatic model-and-effort selection **as the intended direction**, operator override,
independent acceptance and trusted fallback. Activation needs evidence; fixed/default execution or defer can
win. Start from proven session/plan controls; extend automatic coverage to native children and Claude effort
only when their controls are qualified. Apply the exclusions in Recommendation and sensitivity unless their
reopening condition is met.

| Specification decision | Research-backed starting position | Evidence still needed / decision owner |
|---|---|---|
| Success and quality constraint | Sound accepted engineering, with downstream defects/repair included; provisional outcomes explicitly marked | Operator quality tolerance, observation windows and credible acceptance rubric; no numerical margin selected here. |
| Work taxonomy and paths | Mechanical tools; bounded factual work; judgment-heavy reasoning; implementation; independent review; qualified recovery | Which facts can be obtained reliably at manual/BATCH/child boundaries; test role-level usefulness instead of assuming task kind captures difficulty. |
| Authority and interfaces | Orbit owns eligibility, override, grants and dispatch; predictors advise; workers cannot self-route | Concrete contracts, caller identity and override precedence. No new resident coordinator. |
| Native feasibility | Apply and observe exact execution tuples; respect current BATCH engine scope and native child APIs | Verify child selection and applied effort per harness; inability may narrow coverage or justify explicit policy/rework comparison. |
| Admission and outcomes | Preserve gate policy, repair dispatch attribution and resolve missing-refusal handling; distinguish registration from qualification | EN-MVXJ2FMF7G4P or equivalent evidence path, plus lifecycle/role coverage the enhancement does not itself supply. |
| Suitability predictor | Compare rules, adapted scoring and decision-only buy behind one boundary | Representative data, calibrated quality predictions, service identity/privacy/commercial terms. No chosen algorithm or model count. |
| Evaluation and recovery | Acceptance contract precedes attempts; keep CI, review, merge and ledger labels distinct; cascades need verification, rescue, information, economics and containment evidence | Extend the incumbent acceptance map with independent failure-mode coverage, context handoff, meaningful recovery actions and stop semantics. Otherwise direct trusted path. |
| Evidence and operating controls | Record complete attempt chain, parent effects, delayed defects, cost/quota and latency; keep unknowns | Feasible schema/export, provenance, drift, retention and budgets; record changes remain proposed. |

Sufficiency: the architecture responsibilities, candidate mechanisms, failure modes and exclusion boundaries are
supported well enough to specify. Numeric thresholds, exact roster/effort policy, verifier performance and
measured lifecycle gains are not. Missing data must lead to a narrower qualified behavior or an explicit
inconclusive result, not invented precision.

Deferred-planning checklist for after specification:

- Define eligible workloads and role/configuration comparisons; preserve trusted fixed, best-qualified fixed,
  simple-rule and relevant learned/bought baselines.
- Resolve train/calibration/test or time splits, independent acceptance, counterfactual support, uncertainty,
  pass/fail/inconclusive interpretation and sample-size or sequential methodology.
- Include false acceptance, harmful/wasted escalation, conditional rescue, downstream repair and parent outcome.
- Set trial authorization, spend/quota/latency/repair caps, failure containment, stopping and rollback criteria.
- Validate complete native dispatch/child/evaluation flows and actual settings, not merely requested arguments.
- After research and specification are complete, synthesize one combined delivery plan. This report does not
  mint follow-ups, dispatch agents, freeze experiment arms or supply an implementation roadmap.

## Coverage map

Each question maps to a conclusion or named gap, not just a heading. Q IDs refer to the single claim register.

| Requirement / operator question | Report sections | Evidence / disposition |
|---|---|---|
| AC1 one owner, research-first ordering, neutral objectives, search/stop | Investigation plan; Search and coverage | S0–S12; phases reconciled; no delivery plan. |
| AC2 launch/host/model/effort/tools/context/resume/credentials/quota, three scenarios | Orbit boundary; Configuration and compatibility | Q2/Q3/Q10, R1–R6/P4; U2/U3 open. |
| AC3 existing options, build/buy, controls, licence/data/pricing/full cost | Options and economics; Orbit boundary | Q4/Q11, P1–P6; U4/U8 qualification gaps. |
| AC4 conditional ranking/alternatives/exit/sensitivity | Recommendation and sensitivity; Proposed architecture shape | Q4/Q16/Q19/Q21; targeted native controller recommended, predictor alternatives retained, exclusions explicit. |
| AC5 dated claim/source map, inference ownership and policy conflict | Evidence and integration; Decision and conflicts | Q1–Q21, source/access register; no gateway called a session selector without adaptation. |
| AC6 full method families, tracing, negative evidence/maturity | Search and coverage | S1–S15; bounded stop rationale, A1–A3. |
| AC7 pool/version/effort, samples/splits/baselines/effects/cost/uncertainty | Evidence matrix | S2–S15; missing exact manifests/splits explicitly limit claims, A2. |
| AC8 long tasks/manual/children, model vs effort, start vs trajectory | Transfer to Orbit | Q2/Q3/Q10; supported versus hypotheses stated. |
| AC9 leading approaches/contradictions/revisited conclusions | Research conclusions | Q5, S1–S15/P2/P4; no universal winner. |
| AC10 too many/few models, errors/specialists/dominated/unseen | Pool evidence | Q6, S4–S6/S12; no universal optimum, U5. |
| AC11 comparison units, hard requirements, Jev/Beam/registration | Configuration and compatibility | Q3/Q7/Q14, R1/R7/R9; applied-effort U3. |
| AC12 prior testing versus trial/error, cold start, drift/retirement | Admission and learning | Q7–Q9/Q13, S5/S7/S8/R6; U5–U7/U9. |
| AC13 portfolio vs algorithm, small/broad rosters and controls | Pool evaluation questions | Q6/Q15; holdouts/cost/uncertainty required, no frozen arms. |
| AC14 conflicts, conditional recommendation, policy revisions | Decision and conflicts | Q4/Q12/Q16; native/admission policies remain operational. |
| AC15 later evaluation, strata/baselines/outcomes/power | Evaluation design requirements | Q1/Q5/Q15; U1/U5/U6/U8; no fabricated sample sizes. |
| AC16 budgets/quality/stops/fallback/override/observability | Controls and observability | Q3/Q11–Q13; proposed fields, numeric policy open U9. |
| AC17 sufficient/gaps, automatic-with-override, deferred checklist | Proposed architecture shape; Specification handoff | Q15/Q19; component map and decisions to fill out; qualification gaps remain, no delivery plan. |
| AC18 suite evidence | Repository claim checks and PR CI evidence | Local targeted checks separate from required final-head ci-ok; never infer research quality from tests. |
| Operator: faster/high-quality work and token conservation at dispatch | Opening; Transfer; Recommendation; Evaluation | Q1/Q2/Q16, S10/S11/R3/R5; critical-path and whole-work cost retained. |
| Operator: EN-MVXJ2FMF7G4P first? | Admission and learning, dedicated subsection | Q9/R6; not research prerequisite; relevant before relying on dispatch gate; missing-refusal discrepancy. |
| Operator: persisted memory relevance | Opening; Transfer; Specification handoff | Q14; operational evidence distinct from memory; no memory/corpus changes. |
| Operator: whole-pipeline quality and weak worker-written tests | Research conclusions; Cascade applicability; Evaluation; Controls | Q1/Q18, D4/S6/S13; quality constraint, independent coverage, false passes and downstream rework. |
| Operator: ideal complexity map, deterministic operations and effort ladder | Transfer to Orbit; Proposed architecture shape | Q3/Q19/Q20, D1/D2/S9; concrete role/path map, exact model/effort assignments remain hypotheses. |
| Operator: what should and should not cascade? | When to cascade, route directly, or change the recovery action | Q17/Q18, S6/S13–S15/D3/D4; five applicability questions, recovery alternatives and direct-path cases. |
| Operator: neglected design-map guidance and clear scope | Design-map evidence and its limits; Recommendation and sensitivity | Q19/Q21, D1–D4; sources applied, exclusions and reopening criteria explicit. |
| Cross-cut: incomplete feedback/counterfactuals | Admission; Pool evaluation; Controls | Q8/Q15, S7/S8; shadow cannot observe unchosen outcomes. |
| Cross-cut: maintenance and full operating costs | Options; Recommendation; Controls | Q11/Q13, P1–P6/S10; drift, training, cache, repair and quota included. |
| Cross-cut: override/fallback/subagent authority | Configuration; Orbit boundary; Controls | Q2/Q10/Q12, R5/P4; local authority and no worker self-routing preserved. |

## Repository claim checks

Read-only structural checks pair report claims with code anchors. They do not prove source interpretation,
research sufficiency, live compatibility or model quality. No operator-facing command/help behavior changed,
so no new operational-doc tests are needed. Run the task's AC1–AC17 commands plus affected tests and the specified
operator-docs/operator-help/scan tests. AC18 stays pending until final PR-head required CI passes.

```sh
grep -q 'The registry chooses nothing' chain/harnesses.mjs &&
  grep -q 'The registry chooses nothing' docs/research/model-routing.md
grep -q 'reasoning_effort' chain/plan-check.mjs &&
  grep -q 'applied effort' docs/research/model-routing.md
grep -q 'const groupKey' ops/backlog_ledger.mjs &&
  grep -q 'existing group key' docs/research/model-routing.md
grep -q 'ACTUALS_FIELDS' ops/backlog_cli.mjs &&
  grep -q 'Actuals currently omit effort/host' docs/research/model-routing.md
grep -q "checks.some((x) => x.pass === null)" ops/backlog_ledger.mjs &&
  grep -q 'missing-refusal' docs/research/model-routing.md
```
