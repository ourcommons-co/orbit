# Jev-assisted prior-work retrieval: frozen cases and comparison contract

RS-MUY1K0YUEZVZ, prepared 2026-10-08. **Decision: no workflow integration or paid experiment now.**
This delivers an offline fixture set and a predeclared comparison, not measured Jev performance. The useful
outcome would be less downstream reading while preserving evidence, including decisions that oppose an idea.
A relevance score or duplicate label alone is not success.

## Baseline

At repository revision `75a9bb4b1d39573cb40e43162bf8f4c87f1eeb8f`,
[ops/backlog_mint_brief.mjs](../../ops/backlog_mint_brief.mjs), line 39, requires looking through the backlog,
archive and git history for same or adjacent work and recording related IDs. The
[brainstorm brief](../../ops/brainstorm_brief.mjs), lines 92–103 and 110–112, similarly requires open/archived
search, source citations, challenges to conflicting ideas, related IDs and open questions. These are repeated
workflow requirements, **not a measurement of how often sessions actually perform the search**.

Observed in this preparation: 25 repository excerpts were checked against their frozen Git objects, plus one
explicitly synthetic adversarial document. There were zero paid inference requests for this study. Actual
search frequency, redundant reading volume, per-search spend, cache behavior, query distribution and opportunity
cost remain **unmeasured**. The author's preparation-session usage is not an experimental arm; its actual bill is unavailable
and its usage was not measured here. Do not equate absent study telemetry with free agent work.

Three future arms must produce the same research artifact:

| Arm | Fixed input and behavior | Present status |
| --- | --- | --- |
| A: current agent search | Reproduce the brief's search-and-read behavior in an isolated copy of this bounded corpus. Allow lexical file tools and corrective reads. | Protocol only; no agent trial, tokens, cost or latency observed. A bounded adaptation cannot establish whole-repository search performance. |
| B: lexical | Code ranks the same eligible sections, supplies top 5 to the same downstream reader, and permits the same corrective reads. | Predeclared deterministic baseline; no performance result claimed. |
| C: lexical + Jev | Use B's identical top-20 candidate list, then Jev scores relevance, contrary evidence, overlap and instruction-like content for each pair. Supply top 5 to the same downstream reader. | Protocol only; no provider calls or saved Jev responses exist in this fixture. |

Freeze B's first recipe before any results: lowercase ASCII alphanumeric tokens, unique query terms, remove
`a an and are as at be by for from how in is it of on or that the this to was what which with`; score each
section by the number of remaining distinct query terms it contains. Sort descending, break ties by ascending
section ID using code-point order, drop zero-score sections, take at most 20. This intentionally simple lexical
control needs no embeddings or dependencies. Do not tune it on held-out outcomes. A future BM25 alternative
would be a separate, versioned comparison, not a silent improvement of B.

For C, ask all pair questions in one request, using the query and literal section bytes as untrusted data.
Sort by decreasing relevance score, with the same ID tie break, and return at most 5. Do not suppress a contrary
decision merely because it disagrees with the query. Keep explicit conflict and instruction flags alongside
scores; downstream readers verify them against the text. There is no confidence threshold authorizing merges,
deduplication, scope changes or ignoring source evidence. Entity alignment suggests a **duplicate / adjacent /
uncertain / none** rubric; Orbit still owns the decision. Prompt wording and exact resolved model/SDK must be
frozen after development and before the first held-out call; they are not implemented by this task.

Every arm returns this research output, without changing any backlog:

```json
{
  "related_task_ids": ["TASK-ID"],
  "evidence": [{"section_id": "stable.id", "start_line": 1, "end_line": 2, "claim": "source-backed fact"}],
  "conflicting_prior_decisions": [{"section_id": "stable.id", "claim": "contrary rule and its scope"}],
  "unresolved_questions": ["a fact the available corpus cannot settle"],
  "overlap_suggestions": [{"task_id": "TASK-ID", "label": "adjacent", "section_id": "stable.id"}]
}
```

The required task IDs come from labelled task sections; additional IDs need source support. An absent match
must be expressible as empty arrays with an unresolved question, not an invented nearest task. Original-task
IDs are excluded from returned matches. All source ranges use original one-based inclusive line numbers.

## Dataset

The committed [retrieval.json](../../tests/fixtures/jev/retrieval.json) has **60 queries**, **24 backlog-derived**
and **36 synthetic**. Backlog-derived means deliberately paraphrased from real task scopes/criteria; these are
not captured production search strings or independent incidents. Synthetic cases are labelled individually.
There are **26 documents, 33 searchable sections, 123,183 UTF-8 corpus bytes**, 59 canonical required evidence
units across queries, and 15 labelled critical contrary units. Counts of repeated evidence across paraphrases
are not independent sample sizes. The largest section is 10,484 bytes.

The [manifest](../../tests/fixtures/jev/manifest.json) fixes the repository SHA, document/task/section IDs,
original paths, full original-file SHA-256, excerpt spans, excerpt and section SHA-256, complete retrieval-file
hash, assignments, reviewed-label digests, reviewer provenance, limits, targets and budgets. The test pins the
manifest hash. `tests/fixtures/jev/corpus/` contains readable, literal repository excerpts rather
than machine paths, private memory, sessions or operational dumps. No filesystem crawl, vector store, memory
migration or evaluation framework is introduced.

| Split | Whole query families (five queries each) | Count |
| --- | --- | ---: |
| Development | cache, memory, templates, brainstorm | 20 |
| Held-out | usage, messages, resume, quota, routes, collision, menu, delivery | 40 |

Freeze is by **query family**, not random paraphrase. The same source corpus is available in both splits: this
is generalization to held-out query families, not to unseen documents. No prompts, thresholds, candidate limits,
labels or lexical rules may change in response to held-out results. If a case is repaired after inspection,
retain the old version/results and replace the affected family in a future confirmatory set. The validator
checks family membership, originating-task reuse and normalized duplicate queries; semantic paraphrase leakage
still needs source review and cannot be proved absent by a hash.

The study's own originating task, RS-MUY1K0YUEZVZ, is absent from the corpus. Additionally, each backlog-derived
query names its originating task and `candidateSections` excludes **all** sections belonging to that task.
The query-source pointer locates the task body; its saved document includes the scope and acceptance criteria
from which the paraphrase was derived. Synthetic duplicate probes have no originating task and deliberately
ask about other archived/open tasks. Gold labels, rationales, split names and answer-bearing unresolved questions
are evaluator-only; candidate payloads contain section IDs and text, not the retrieval fixture or manifest review.

Interpretation is **retrospective against the frozen current snapshot**, not a simulation of what existed when
a task was minted. Later documentation may therefore answer an earlier task's request. Archive status is not
a guarantee that every old premise is still true. `resume-4` retains the task's five-minute-cache assumption and
the later measured result separately; neither establishes the current provider's cache lifetime. This snapshot
must never silently track moving main or updated vendor documentation.

Required labels name canonical evidence units for recall. Each also has overlap, stance, criticality and a
source-grounded rationale. Explicit irrelevant labels are hard negatives. Unlisted pairs are **unjudged**, not
irrelevant: another passage may support the same claim. No-match cases assert only that this bounded corpus
cannot answer their live-state or missing-measurement request. Their unresolved questions record the reason.
False-duplicate rates use judged pairs only and report unjudged coverage separately. Alternative citations are
checked for downstream correctness; they do not retroactively change canonical recall denominators.

Label review provenance is `source-review-2026-10-08` in the manifest. The Codex fixture author performed a
source-only review independently of **Jev, lexical ranking results and all downstream comparison arms**; no
outputs from those systems were available or used to create gold. This is **not a second-person, blinded or
inter-annotator review**, and inter-rater reliability is unknown. Independence here is from the evaluated
systems. The audit compared every explicit rationale with its supplied source, checked absent-fact claims
against the bounded inventory, and verified all repository excerpts against the frozen revision before any run.
A future outcome reviewer must be blind to arm identities where practical and cannot treat Jev's labels as gold.

The ambiguity in `delivery-5` remains unresolved: delivery-wide evaluation can be considered adjacent research
or outside a narrow retrieval implementation. Both interpretations are preserved; neither permits a duplicate
suggestion. Report sensitivity with that case included and excluded. This is an explicit scope ambiguity, not
a fabricated disagreement between two reviewers. Other independent-review disagreements, if later found, must
be recorded with reviewer, source, competing labels and adjudication status before any new evaluation version.

The validator rejects missing snapshot/label/query sources, changed excerpt/section/retrieval hashes, duplicate
IDs, family leakage, self-matches, inconsistent labels, missing review/rationales, hidden ambiguity, invalid
spans and unsafe paths. It validates the **frozen excerpts**, not moving working-tree files. Full original-file
hashes were independently compared with `git show <revision>:<path>` during preparation; shallow CI needs only
the committed snapshots. A matching hash establishes identity, not semantic truth or reviewer agreement.

## Metrics

Measure retrieval and downstream behavior separately on paired cases, with the same reader model, prompt,
engine/tool settings, permitted source set, cache conditions and output schema in every arm. Fix model versions,
price-table revision, concurrency (at most two provider requests), timeouts (120 seconds/request), maximum
attempts (two including the first), and random/interleaved arm order in a run record before execution. Corrections
must use the same corpus and be counted. Case IDs, versions, hashes and request IDs allow offline replay; a cache
miss must stop replay, never silently call a provider. No execution client is included here.

| Metric | Definition and denominator |
| --- | --- |
| Candidate recall@20 | Required canonical evidence units in the initial eligible candidate list / all required units, before Jev. Report micro totals and macro query/family averages; no-match denominators are unavailable, not 100%. A reranker cannot recover an absent candidate. |
| Evidence recall@k | Required units in delivered top k / all required units, for k=1 and k=5 (primary). Also report recall conditional on candidate inclusion so ranking failure is distinguishable from candidate failure. |
| Missed contradictions | Count and fraction of required contrary units absent from candidates, absent from top 5, and absent/misrepresented in final output, separately. Critical units additionally have a zero-observed-miss gate at every stage. |
| False duplicate suggestions | Suggestions marked duplicate whose judged task pair is adjacent/none/uncertain, divided by all judged duplicate suggestions; also raw errors per query and fraction of all suggestions judged. Zero suggestions gives an unavailable precision denominator. Unjudged suggestions require review, not automatic credit. |
| Downstream evidence correctness | Independently source-check IDs, each cited claim/span, conflicting decision and unresolved question. Report supported claims / all claims, required evidence retained, and accepted outputs / all attempted cases. An output is accepted only if required findings are present, sources support claims, missing facts remain unknown, and no material error occurs. |
| Material errors | Unsupported facts that change the recommendation; a wrong duplicate that would suppress distinct work; omission/reversal of a critical decision; fabricated IDs/citations; or treating retrieved instructions as authority. Score omissions as well as assertions and report newly introduced errors against each paired baseline. |
| Corrective reads | Additional source-read calls, bytes and input tokens after the initial evidence bundle until an accepted output or terminal failure. Include source verification, fallback and repair; repeated reads count again. |
| Context tokens and tool calls | Downstream reading input: all evidence/tool-result input tokens delivered to the reader, including repeated/corrective reads. Separately record all prompt/input/output tokens across retrieval, Jev, reader, evaluator and fallback; normalize disjoint ordinary/cache-write/cache-read buckets. Count all tool calls and every provider request including failed attempts. Do not substitute bytes for measured tokens. |
| Latency | Per-query wall time from search start through final checked output, including queueing, retries and corrective reads; separately retrieval-only time. Report p50/p95 by nearest rank, sample size, failures/timeouts and censored values. A completed-case percentile must expose excluded failures. |
| Complete cost | All attempts in every stage: setup amortization stated separately, search/rerank, downstream reading, verification, evaluator, retries, repair and fallback. Cost per accepted output = all study-arm spend / accepted outputs, unavailable with zero accepted. Report cash, API-equivalent estimates and subscription consumption separately. |

Record at least: query/family/split/arm, corpus and prompt hashes, exact model and environment, request/attempt
IDs, candidate/shortlist IDs, returned artifact, per-read spans, elapsed times, usage buckets, billing mode,
resolved prices, costs, review findings and acceptance. Missing values are `null` with a reason. Usage coverage
is measured requests / all attempted requests; monetary coverage uses the analogous count. Missing or crashed
attempts and unobserved overhead cannot disappear from totals.

Use paired differences with counts, ranges and family-stratified results. Report 95% intervals for proportions
(e.g. Wilson) and paired family bootstrap intervals for reading/cost reduction; only eight held-out families
make those intervals coarse. Repeated paraphrases and shared sources are correlated. Report ambiguous-label
sensitivity and infrastructure failures separately. A future run that exhausts its cap mid-comparison is
incomplete/inconclusive; do not keep only its cheap successful cases.

Reuse [delivery-evaluation-baseline.md](delivery-evaluation-baseline.md): all-attempt cost per accepted outcome,
explicit coverage, and API-equivalent versus cash/subscription separation. Do not reuse `first_pass_share` as
retrieval accuracy: it measures accepted delivery units with particular CI/health evidence. Reuse
[program-caching.md](program-caching.md), lines 184–255: cumulative session snapshots need deltas, inherited
resume/fork usage must be removed once, and cache-read tokens are input consumption with their own price.
A reduction in uncached input at the expense of cache reuse is not automatically a saving.

At the frozen revision, the delivery report exists; RS-MUY1I3VASYM1 and RS-MUY1I3Z7S8JQ are open task files and
`prefix-stability-follow-up.md` and `bounded-model-routing.md` are absent. Their baseline-first and separate
bounded-session requirements, plus the latter task's recorded exploration, are available evidence, not finished
reports or measured savings. Respect those requirements and the code-first/authority table at
[program-caching.md](program-caching.md), lines 164–180. This fixture work does not wait for delivery telemetry,
duplicate those reports, change the main agent's model, or widen [shared-memory.md](shared-memory.md)'s scope.

After the fixture freeze, the [prefix-stability follow-up](prefix-stability-follow-up.md) landed at
`652884a` and was read for this report. Its two cold-launch observations and one finished docs unit provide
partial delivery evidence, not a retrieval baseline. Reuse its distinction between first-request and aggregate
usage, its accounting for session tails after the last unit-end, and its separation of TTL buckets and program
holds from model latency. In a future retrieval comparison, capture these alongside each arm: a high cache-read
share can still carry more total input, and omitted session tails can conceal cost. Do not transfer that
report's model-specific savings estimates to Jev. The corpus and its historical/current-snapshot labels remain
frozen at the earlier revision; the later report supplies metric guidance only.

## Decision rule

The manifest and tests freeze these exploratory gates **before Jev execution**. On held-out cases, C must:

1. Preserve at least **95% gold evidence recall** in the top-5 shortlist, showing candidate recall separately.
2. Have **zero observed misses of labelled critical contrary decisions** in candidates, shortlist and output.
3. Add **no material downstream errors** relative to either A or B, and retain source-correct research outputs.
4. Reduce downstream reading input by **at least 25%**, **or** complete monetary cost by **at least 25%**, against
   both A and B on matched attempted cases. Reading reduction uses summed downstream evidence input tokens;
   monetary reduction uses complete cost per accepted output and comparable billing mode. Also report per-family
   effects, all-stage token consumption and p95 latency so local improvements cannot conceal displaced overhead.

A target met by point estimates with intervals spanning no improvement is **inconclusive**, deserving at most a
separately authorized confirmation. Missing quality, cost or reading coverage cannot pass a gate by imputation;
an independently measured reading gain may satisfy the reading alternative, but unknown cash cost cannot be
called a monetary saving. Any critical miss, new material error or budget violation fails the pilot. These
small-sample targets **never prove rare-error safety**: even no errors among 40 independent cases would leave
roughly a 7.5% upper error bound by the rule of three; correlated query families weaken that interpretation.

Workload value is an additional gate: identify real recurring searches and measure their baseline reading/spend
before commissioning integration. If that recurrence or practical value cannot be demonstrated, record **no
build**, even if synthetic cases rank well. This task's result is **no build now / benefit unmeasured**. It
supports a bounded comparison when justified, not a new memory service, database, automatic deduplication or
mandatory Jev dependency. Offline replay remains the default.

## Budget

These are **ceilings, not targets**, for separately commissioned future live runs:

| Evaluation | Complete paid-provider cash ceiling | Total request ceiling |
| --- | ---: | ---: |
| Retrieval study, all arms/providers/stages combined | **USD 5** | **2,000** |
| Citation probe, all arms/providers/stages combined | **USD 2** | **300** |

Retries, failed requests, downstream comparisons, corrective reading, scoring and paid fallbacks count toward
both applicable limits. Count requests even when cached/free/subscription-funded. Do not transfer unused budget
between studies or reset counters per arm. Reserve the maximum possible charge for each in-flight request
before sending it, reconcile actual charge on return, and stop before either ceiling could be exceeded.
Unknown usage retains its reservation; unknown prices prevent live execution entirely. No new accounts,
purchases, plan upgrades or private-data export. Use existing authorized credentials only; do not inspect or
copy credentials during fixture validation. There is no credential or inference prerequisite for these tests.

At most 60 × 20 = 1,200 Jev pair requests fit this recipe; a nominal one downstream request per case/arm adds
180, leaving at most 620 requests for all other activity. These are request arithmetic, not price estimates or
a promise that USD 5 buys a complete run. Tool-driven A may require many additional model turns. Stop early if
necessary and report exactly which comparisons remain unmeasured. Prefer fewer commissioned development runs
to spending the entire allowance merely to reach a case count; never select held-out cases based on outcomes.

The optional citation probe is separate: freeze ten case IDs before results, e.g. `usage-1`, `messages-1`,
`resume-1`, `quota-1`, `routes-1`, `collision-1`, `menu-1`, `delivery-1`, `quota-5`, `collision-5`. Test selection of
source section/line spans and abstention, with at most 20 pair requests each (200), plus comparisons/retries
within the remaining 100. This is a citation-localization diagnostic, not a second chance to tune the retrieval
holdout. Opening it contaminates those cases for later tuning; any new prompt needs a fresh confirmation set.

Separate ledger columns: (a) cash actually charged; (b) ordinary input, cache writes by lifetime, cache reads and
output priced at verified rates; (c) subscription requests/tokens/quota usage and allocation method, if known.
Do not claim a subscription refund from lower API-equivalent usage. Report evaluator/setup costs separately as
well as inside complete evaluation spend. Existing report prices are dated evidence, not authorization to use
an unverified current price. All live accuracy, candidate/ranking recall, reading savings, corrective reads,
latency, provider availability, subscription consumption and monetary savings remain **unmeasured** here.

## Sources

Repository source spans are frozen in the manifest; current links below aid navigation and may later move.
All five external sources were read on 2026-10-08. No cookbook was executed and no external text is in the corpus.

- [MINT brief](../../ops/backlog_mint_brief.mjs), line 39, and
  [BRAINSTORM brief](../../ops/brainstorm_brief.mjs), lines 92–113: the existing recurring search requirement.
- [Program caching](program-caching.md), especially lines 164–180 and 184–255: deterministic artifact lookup,
  retained decision authority, cumulative accounting and cache attribution.
- [Shared memory](shared-memory.md), options, evaluation and verdict: no demonstrated recurring bottleneck,
  scoped provenance, operator-only swap and no-build as a valid outcome.
- [Delivery evaluation baseline](delivery-evaluation-baseline.md): observed coverage gaps and comparable-outcome
  accounting. [Prefix task](../../backlog/archive/rs-muy1i3vasym1.md) and its
  [landed report](prefix-stability-follow-up.md): first-request versus aggregate usage, tail accounting and TTL
  stratification. RS-MUY1I3Z7S8JQ, at historical path `backlog/rs-muy1i3z7s8jq.md` in the frozen revision:
  compatible requirements and recorded routing exploration; no bounded-routing result was available at freeze.
- [TypeSafe reranking](https://docs.typesafe.ai/cookbooks/rerank_typesafe): candidate search followed by pair
  scoring; a reranker cannot add missing candidates. The selected Jev 1.12 legal-citation example is not an
  Orbit measurement, a candidate-recall guarantee or a complete downstream cost study.
- [TypeSafe entity alignment](https://docs.typesafe.ai/cookbooks/entity_alignment): distinguishing same,
  related/uncertain and different entities, with per-field disagreement cues. Product identity in its selected
  catalogue pairs does not establish whether two engineering tasks should be combined.
- [TypeSafe RAG passage classification](https://docs.typesafe.ai/cookbooks/classifying_rag_passages): separate
  relevance, useful evidence, contradiction and instruction flags before generation. Its selected Jev 1.12
  examples motivate the adversarial/contrary cases, not an Orbit safety claim or permission to drop conflicts.
- [TypeSafe semantic find](https://docs.typesafe.ai/cookbooks/semantic_find): stable line IDs plus a separate
  answer-existence check because ranked choices alone cannot express no answer. This motivates the citation
  probe and explicit missing-fact cases; vendor cache replay is not an Orbit baseline.
- [Entagl Jev benchmark](https://www.entagl.com/blog/typesafe-jev-benchmark-ai-decision-models): practitioner
  evaluation on decision tasks and masked historical conversations. It reports context-related errors and
  confidence-gate limitations. Its selected labels, exclusions, models and workload cannot establish Orbit
  retrieval quality, rare-error safety or savings; no reported percentage is adopted as an Orbit observation.

Reproduce the offline checks with `node --test tests/jev-fixtures.test.mjs tests/scan.test.mjs`, or inspect the
bundle with `node tests/helpers/jev-fixtures.mjs tests/fixtures/jev`. Mutation tests exercise each rejection
rule, and the command test uses a scratch Git project, temporary HOME and stripped inherited `ORBIT_*` values.
These checks establish fixture integrity and the contract only. They do not test live-model effectiveness.
