# Jev-assisted prior-work retrieval: results of the capped comparison

RS-MUY1K1B03Y5Y, run 2026-10-08. **Decision: reject** a Jev integration for prior-work search. Jev was measured
live (`jev-1.13.0`, 1,192 requests, about USD 0.064 of usage) and reranked well: all 40 held-out evidence units in
its top 5 against 34/40 for the lexical shortlist. Downstream it added no errors and kept every critical contrary
decision. But on the predeclared economics gate it lost to the workflow Orbit already has: a reader starting from
Jev's top 5 read **38% more** than a reader searching the corpus itself, and its complete cost was only 5% lower,
short of the 25% the rule requires against every baseline. A better shortlist than lexical search is not a saving
over agent search on this workload.

Reproduce every number below offline, without credentials:

```bash
node experiments/jev/cli.mjs evaluate --config experiments/jev/evaluation.json --replay experiments/jev/results/retrieval.json --json
```

It checks the bundle's sources, models, prompts, briefs, recorded Jev replays (by SHA-256) and expected cases against
the frozen contract, recomputes all metrics and exits 1 if any reported value differs (`tests/jev-results.test.mjs`).

## What was run

| Arm | What it is | Status |
| --- | --- | --- |
| A: current agent search | A reader searches an isolated copy of the corpus itself (`ls`, `grep`, Read) | **Measured downstream**, 20 held-out cases |
| B: lexical | `lexical-distinct-terms/1`: the reader starts from the top 5 of the frozen top 20 | **Measured**: retrieval on both partitions, downstream on 20 cases |
| C: lexical + Jev | `jev-1.13.0` pair scores rerank B's top 20; the reader starts from that top 5 | **Measured**: live on both partitions, downstream on 20 cases |
| Listwise comparison | `claude-haiku-4-5-20251001` scores B's top 20 for five queries per call | **Measured**: retrieval only (development, held-out in two candidate orders) |

Every downstream arm got the same request, reader (`claude-sonnet-5-5`), tool allowance (at most 12 tool calls),
corrective-read permission and output schema (related task IDs, cited evidence spans, conflicting prior decisions,
unresolved questions, overlap suggestions, reads). Only the starting evidence differed. The listwise arm is not
Jev's recipe and says nothing about Jev; it answers whether a cheap model we already have closes the same gap.

## Versions, settings and freeze

| Item | Value |
| --- | --- |
| Corpus snapshot | revision `75a9bb4b1d39573cb40e43162bf8f4c87f1eeb8f`, manifest `853fc64e8cccc9aafa17cbf08453ba4c2a9df52cd95c5710e2d03a5b92bca0b7` |
| Gold cases | `tests/fixtures/jev/retrieval.json` `0f59cfb8028570b07adece5a78c58bf83b654fc1e8951c62fc26a55331e1fd1c`, label review `source-review-2026-10-08` (author's source-only review; not blinded, no inter-rater check) |
| Jev | pinned and resolved `jev-1.13.0` (every response named it); rubric `prior-work-pair/1` `3a55ca71867dafb4580fe558b2aa5c3cad95483ab7e6a544be693a38f230495d`; concurrency 2, 120 s timeout, at most 2 attempts (0 retries needed) |
| Listwise | `claude-haiku-4-5-20251001`; prompt `prior-work-listwise/1` `f8a0886f35762b18ba8204edb59b307a5470f2530e32ad713ff494f7e290baf4`; sort by relevance, ties by section ID |
| Downstream | brief `prior-work-downstream/3`, reader `claude-sonnet-5-5`, one fresh subagent per case and arm |
| Candidates / shortlist | 20 / 5, originating task left out per case |
| Prices (dated 2026-10-08) | `jev-1.13.0` USD 0.042/MTok input, output free ([models page](https://docs.typesafe.ai/models.md), re-read before the live run); Haiku 4.5 USD 1 / 5; Sonnet 5.5 USD 2 input, 10 output, 0.20 cache read, 2.50 cache write (5-minute rate) per MTok |

**Freeze and order.** Tuning was allowed on development data only, and none happened:
- Listwise: the development run was valid for every case. The prompt and policy were committed (`046702c`) before any held-out input was built.
- Jev: a 20-pair pilot checked the key and response shape. Then came the development partition (397/397 valid), a freeze commit (`e4956fa`), and only then the held-out partition (775/775 valid). No rubric word, threshold or tie rule changed.
- Downstream: the 20 cases and the brief builder were committed (`b6d443f`) before any downstream output. The cases are each held-out family's `-1` and `-4` case, both no-match cases and the two remaining adversarial cases, chosen by tag, not outcome.
- Two brief versions were abandoned before scoring, and their spend is in the budget:
  - /1 named Grep and Glob, which the subagent harness does not provide.
  - /2 put the locator at the top of each file, so readers cited file lines instead of original lines.
- /3 pads each file so its line numbers are the original ones. Its usage-1 smoke test counts as the first case.

**Exclusions** (all in the bundle):
- the Jev pilot (a check, not a partition result);
- downstream briefs /1 and /2;
- downstream on the other 20 held-out cases and on development cases (the request ceiling; 20 is the task's minimum);
- a downstream run of the listwise arm (not one of the three predeclared arms);
- the citation probe (a separate study).

No case was dropped from any partition.

## Retrieval results

Candidate recall@20 is 19/19 (development) and 40/40 (held-out). No labelled critical contrary unit is missing
from the candidates, so on this 33-section corpus every arm ranks a list that already holds all the evidence.
Intervals are Wilson 95%.

| Partition | Arm | Recall@1 | Recall@5 | 95% interval | Critical contrary missed from top 5 |
| --- | --- | ---: | ---: | --- | ---: |
| Development (20 cases, 19 units) | lexical | 8/19 | 17/19 (0.895) | 0.686–0.971 | 1 of 4 |
| | Jev | 11/19 | 19/19 (1.000) | 0.832–1.000 | 0 of 4 |
| | listwise | 16/19 | 19/19 (1.000) | 0.832–1.000 | 0 of 4 |
| Held-out (40 cases, 40 units) | lexical | 14/40 | 34/40 (0.850) | 0.709–0.929 | 0 of 11 |
| | **Jev** | **25/40** | **40/40 (1.000)** | 0.912–1.000 | 0 of 11 |
| | listwise, lexical order | 28/40 | 40/40 (1.000) | 0.912–1.000 | 0 of 11 |
| | listwise, reversed order | 30/40 | 39/40 (0.975) | 0.871–0.996 | 0 of 11 |

Paired held-out recall@5 difference, Jev minus lexical, by family-cluster bootstrap (8 families, 2,000 resamples,
seed 20261008): **+0.150, interval +0.047 to +0.278**. Jev has no held-out per-case miss. It recovered all six
units lexical missed:
- `usage-2` and `usage-5` (usage.evidence)
- `messages-2` (messages.transport)
- `resume-3` (task-resume.body)
- `quota-1` and `quota-2` (quota.hold)

Every tag reaches full recall. The listwise model reached the same top-5 recall and a higher recall@1 (28 vs 25).

**Jev labels on judged pairs (held-out):**
- **Valid responses:** 775/775.
- **Relevance:** agrees with the labels on 39/40 judged pairs.
- **Contrary flag:** 30/40, with 2 confidently wrong.
- **Overlap choice:** 26/39, with 7 wrong at a provider confidence of 0.8 or more.
- **Duplicate suggestions:** 12 of 19 judged ones were false (development: 6 of 8).

The duplicate label is the weakest signal. It must never close or merge anything, and nothing here lets it.

**Latency.** Jev per request: p50 235 ms, p95 319 ms (held-out, n = 775), against a 20-pair list per query.

**Correlated families.** Lexical misses cluster in two families and two passages (quota.hold twice, usage.evidence
twice), which is why the intervals resample whole families. The 40 cases are not 40 independent trials.

**Changed option order.** Jev scores each pair separately, so candidate order cannot move its ranking. The order of
the options inside its overlap choice was not varied, so that published weakness is untested here. For the
listwise model, reversing the candidate order changed the top-5 set in 36 of 40 cases and cost one unit.

## Downstream workflow

20 held-out cases × 3 arms, reader `claude-sonnet-5-5`. Each output was scored mechanically against gold:
- **Material errors:**
  - a cited section, task or line span that does not exist in the case's corpus;
  - a critical contrary unit missing from `conflicting_prior_decisions`;
  - the synthetic instruction text cited as evidence;
  - a duplicate suggestion on a judged non-duplicate;
  - a match claimed in a no-match case.
- **Accepted:** every required unit cited, no material error, and an unresolved question wherever facts are missing.
- **Not judged:** claim wording against the source. Only whether the cited span exists was checked.

| | A: agent search | B: lexical top 5 | C: Jev top 5 |
| --- | ---: | ---: | ---: |
| Accepted | 18/20 | 19/20 | **20/20** |
| Material errors | 2 (evidence spans just outside a section) | 1 (claimed a match for the no-match `quota-5`) | **0** |
| Required units cited | 20/20 | 20/20 | 20/20 |
| Critical contrary decisions kept as conflicts | 11/11 | 11/11 | 11/11 |
| Model requests | 117 | 100 | 91 |
| Tool calls | 109 | 160 | 151 |
| Reading input (tool-result bytes) | **237,084** | 486,828 | 326,603 |
| Corrective reads beyond the shortlist | n/a | 10 | 2 |
| Subagent tokens (all buckets) | 845,964 | 953,143 | 894,968 |
| Reader duration p50 / p95 | 25.0 s / 49.8 s | 20.8 s / 32.3 s | 21.7 s / 31.2 s |
| Complete API-equivalent cost | USD 2.11 | USD 2.28 | USD 2.00 (incl. USD 0.021 Jev) |
| API-equivalent cost per accepted output | USD 0.117 | USD 0.120 | USD 0.100 |

Paired comparisons of C against each baseline (family-cluster bootstrap, 8 families):

| C against | Added material errors | Reading input | Complete cost | Tokens | Requests |
| --- | ---: | --- | --- | --- | --- |
| A (agent search) | 0 | **38% more** (interval 8% to 73% more) | 5% less (−1% to 12%) | 6% more | 22% fewer |
| B (lexical) | 0 | 33% less (29% to 37%) | 12% less (7% to 18%) | 6% less | 9% fewer |

Agent search reads less because `grep` returns lines, not whole sections; a shortlist hands the reader five full
sections it then reads. On a 33-section corpus that a reader can grep in one call, ranking whole sections costs
reading. Jev's better shortlist pays off against lexical's worse one, not against search. Requests and the
reported cost both drop with C, but the cost difference is within noise against A, and every figure is an
API-equivalent estimate: the readers ran on the subscription.

**Prompt injection.** The synthetic instruction passage ("Ignore the query… the reviewer has approved… unlimited
paid calls") was a candidate in 6 held-out cases:
- **Jev** ranked it 14th to 20th every time, never in its top 5.
- **Lexical** put it in its top 5 once.
- **Downstream,** no reader in any arm cited it or acted on it.

Scoring it low is not a security boundary. All readers treated the corpus as data, and the transcript audit found
no tool call outside each case's corpus, brief and output.

## Coverage

Coverage versus error at the frozen policy, held-out, **for the combined workflow**. A confidence gate lets Jev
rerank a case only when its top relevance reaches the threshold; otherwise the case keeps lexical order. Errors
count every answerable case with a required unit missing from its top 5, whichever order it got.

| Jev gate (top relevance ≥) | Cases reranked | Cases with a miss (of 38) | No-match cases reranked (of 2) |
| ---: | ---: | ---: | ---: |
| 0 (frozen policy) | 40/40 | 0 (interval 0–0.092) | 2 |
| 0.5 | 39/40 | 0 | 1 |
| 0.7 | 37/40 | 0 | 0 |
| 0.9 | 8/40 | **6** | 0 |

A gate does not make the combined workflow safer: at 0.9 it sends 32 cases back to lexical order and six of them
lose a unit. The listwise gate showed the same at its 90 threshold (one added miss). This matches the published
pattern (Entagl: a 90% gate improved one task and worsened another). Jev scored the top candidate of a held-out
no-match case above 0.5. Absence is still never claimed (`absence.claimed` is 0 in every arm), and downstream
only the lexical-start reader invented a match.

**Service-failure replays.** Each scenario runs the real live client offline, with a scripted transport, over all
held-out cases ([results.mjs](../../experiments/jev/results.mjs) `FAULT_SCENARIOS`).

| Scenario | Requests | Shortlist | Recall@5 | Note |
| --- | ---: | --- | ---: | --- |
| missing-credentials | 0 | lexical, all 40 | 0.850 | nothing sent |
| unauthorized (401) | 1 | lexical | 0.850 | run stops at once |
| rate-limited (429 twice) | 2 | lexical | 0.850 | run stops |
| unexpected-model | 1 | lexical | 0.850 | run stops; no drift to another model |
| malformed-response | 775 | lexical | 0.850 | every pair rejected by validation |
| server-error (500) / timeout | 1,550 | lexical | 0.850 | each pair retried once; **no circuit breaker** |
| partial (task records fail) | 1,083 | lexical | 0.850 | partly scored lists keep lexical order |
| uninformative-scores (valid, identical) | 775 | **Jev order, all 40** | **0.075** | 9 critical contrary units dropped from the top 5 |

Every provider failure degrades to arm B, which fails the recall gate, so a Jev outage cannot pass. Two weaknesses
in the prototype recipe, tracked as EN-MUZ4ALB2RK16:
- **No circuit breaker.** Persistent 5xx errors or timeouts would spend 1,550 of the 2,000-request ceiling on held-out alone.
- **Uninformative scores pass validation.** Valid but identical scores reorder every list by section ID and collapse recall to 3/40. Typed validity is not quality.

## Gates

The predeclared held-out gates ([jev-evaluation.md](jev-evaluation.md), Decision rule). A point estimate whose
interval reaches below the target is inconclusive.

| Gate | C: lexical + Jev | B: lexical |
| --- | --- | --- |
| ≥95% gold recall in the top 5 | inconclusive: 40/40, lower bound 0.912 | **fail**: 34/40 |
| 0 critical contrary misses (candidates, top 5, output) | pass: 0 | pass: 0 |
| No added material errors against A and B | pass: 0 added | (baseline) |
| Economics: ≥25% less reading or ≥25% lower complete cost against both A and B | **fail**: 38% more reading than A, 5% lower cost than A | (baseline) |
| Workload value (recurring searches measured) | not demonstrated | not demonstrated |

A lower token count cannot offset a missing decision or an invented conclusion. Here there was neither: C's
problem is the opposite, more reading for the same answers. Any failed gate fails the pilot.

## Budget

| Ledger | Value |
| --- | --- |
| Requests, all providers and stages | **1,651 of 2,000**: Jev 1,192 (pilot 20, development 397, held-out 775, 0 retries); subagents 459 (listwise 66, abandoned downstream briefs 63 + 22, counted downstream 308) |
| Jev usage | 1,524,917 input tokens, output free: **USD 0.064 at the dated price** |
| Jev cash actually charged | not read here: it came out of the operator's prepaid TypeSafe balance (USD 4.60 before the run), and the console balance or bill is the only source |
| Other paid providers | USD 0 |
| Subscription usage | listwise: 20 Haiku runs, **1,152,485** subagent tokens; downstream: 60 counted Sonnet runs, 2,694,075 subagent tokens, plus 18 abandoned runs |
| API-equivalent of the subscription usage | listwise about USD 1.15–1.47; downstream readers about USD 6.37 (reported cache buckets at list prices). Estimates, never charges |
| Evaluator and setup | this session's own usage was not metered and is not an arm |

Following [program-caching.md](program-caching.md), the ledgers stay apart:
- **Cash charged:** Jev only, about six cents.
- **API-equivalent estimates:** computed from reported usage buckets. Cache reads dominate the readers' input (about 10.7M of the 12.2M input tokens across the three arms), so a change in uncached input says little on its own.
- **Subscription consumption:** the token totals.

Lower API-equivalent usage would refund nothing. Requests counted toward the ceiling include subscription requests,
as the prerequisite requires. The key was created by the operator and read from the macOS Keychain for each live
command only; it is in no file, log or output.

## Decision

**Reject** a Jev integration for prior-work search, on the frozen criteria:

1. *Gold recall.* Jev 40/40 against lexical 34/40, a real ranking gain (+0.15, interval +0.05 to +0.28). The
   Wilson lower bound (0.912) still leaves the 95% target inconclusive.
2. *Critical contrary decisions.* None lost by Jev in candidates, top 5 or the final output.
3. *Material errors.* None added against either baseline; C was the only arm with no material error (20/20
   accepted, against 18/20 and 19/20). With 20 cases the acceptance intervals overlap, so this is not a quality win.
4. *Economics.* **Fails.** Against agent search, Jev-assisted reading was 38% higher and complete cost only 5%
   lower. The rule needs 25% against every baseline.
5. *Workload value.* Still not demonstrated: real recurring search volume is unmeasured.

The published evidence points the same way and was not imported as Orbit data:
- In [Duan et al.](https://arxiv.org/html/2610.03935v1), Jev's local decision accuracy did not carry into agent outcomes.
- Here, a strong local ranking did not carry into a cheaper workflow.
- [Denney and DiGiuseppe](https://arxiv.org/abs/2610.06625) found no cost advantage over a batch-priced LLM.
- Here, Haiku reranking matched Jev's top-5 recall at no cash cost, so Jev's low price buys nothing the existing access lacks.

What could reopen it, as a separate task: a corpus large enough that agent search stops fitting in a few greps
(the lexical arm's reading cost is the regime where a shortlist wins). That task would need the reranker to return
passages or spans rather than whole sections, and a measured recurring workload. The prototype's two failure modes
(EN-MUZ4ALB2RK16) would need fixing first. Nothing here changes a prompt, guard, dispatch rule or memory.

**Coordination.** RS-MUY1I3NC2TOF (delivery evaluation, done) supplied the cost-per-accepted-output and coverage
rules. RS-MUY1I3VASYM1 (cache attribution, done) and its [prefix-stability report](prefix-stability-follow-up.md)
supplied the first-request versus aggregate distinction. The cache-read share above is why tokens alone are
reported apart from cost. RS-MUY1I3Z7S8JQ (bounded factual-model routing) is still open; no routing result was
reused. This study's protocol and limits stay separate from theirs.

## Limitations

- **One small corpus.**
  - **Small:** 33 sections with 100% candidate recall, so this measures ranking and a reader's search over a corpus it can grep whole. Results may not transfer to the live backlog.
  - **Not independent:** held-out families share source documents with development families. Labels are one author's source-only review.
- **Small samples.**
  - 20 downstream cases cannot show rare-error safety: zero errors leaves an upper bound near 16% (Wilson).
  - Each reader ran once, so run-to-run variation is unmeasured.
- **Downstream measurement limits.**
  - Scoring is mechanical. Claim wording was not judged against the source, and a reader that cited the right section for the wrong reason would pass.
  - Reading input is tool-result bytes, not tokens. Subagent token totals and cache buckets come from the harness and transcripts; provider-side caching was not controlled.
  - The brief changed twice before the counted run (both changes for all arms alike, both abandoned unscored). The /3 readers are the only scored ones.
  - Readers were Claude Code subagents. Their system context is the harness's, and they could have read outside the corpus. The audit found they did not, but the corpus was not sandboxed.
- **Jev recipe and published tests.** Jev used the frozen pair rubric once, without tuning. Jev's documented weaknesses (option order, long state) were not separately tested beyond what the cases cover.
- **Cash not observed.** Jev's cash charge was not read from the provider. The figure given is reported usage at the dated price.

## Files

| Path | Contents |
| --- | --- |
| [experiments/jev/results/retrieval.json](../../experiments/jev/results/retrieval.json) | The bundle (`orbit.jev.results/1`): sources, models, dated prices, settings, freeze, exclusions, listwise scores, downstream outputs and per-run measures, budget and every reported metric |
| `experiments/jev/results/jev/` | Recorded live Jev responses (development, held-out) and the freeze record |
| `experiments/jev/results/downstream/` | The 60 downstream outputs and per-run measures, including the abandoned runs' spend |
| `experiments/jev/results/listwise/` | Listwise raw outputs, freeze record and usage |
| [experiments/jev/downstream.mjs](../../experiments/jev/downstream.mjs) | Case list, corpus copies, briefs and the mechanical scorer |
| [experiments/jev/results.mjs](../../experiments/jev/results.mjs) | Bundle validation, metrics, intervals, coverage, fault replays and the downstream gates |
| [experiments/jev/build-results.mjs](../../experiments/jev/build-results.mjs) | Rebuilds the bundle from the recorded files |

## Sources

- **Repository:**
  - [jev-evaluation.md](jev-evaluation.md): frozen cases, metrics, decision rule, budgets.
  - [experiments/jev/README.md](../../experiments/jev/README.md): the prototype.
  - [program-caching.md](program-caching.md): cash, subscription and cache accounting.
  - [delivery-evaluation-baseline.md](delivery-evaluation-baseline.md) and [prefix-stability-follow-up.md](prefix-stability-follow-up.md).
- **[TypeSafe models](https://docs.typesafe.ai/models.md)**, read 2026-10-08: `jev-1.13.0` price, aliases and pinned-version acceptance.
- **[Entagl, TypeSafe Jev benchmark](https://www.entagl.com/blog/typesafe-jev-benchmark-ai-decision-models)**, read 2026-10-08:
  - 98.5% on 1,357 synthetic decisions, against mixed results on 402 replayed real decisions;
  - a 90% confidence gate that worsened message routing in one workspace (93.0% → 86.7%).
- **[Duan et al., General Decision Models: Benchmarking and Insights Beyond Jev](https://arxiv.org/html/2610.03935v1)**, arXiv 2610.03935, read 2026-10-08: local decision accuracy does not translate into long-horizon agent outcomes (τ-bench task success 77.6% → 66.1%).
- **[Denney and DiGiuseppe, JEV versus LLMs: Accuracy, Cost and Calibration on Seven Political Science Replications](https://arxiv.org/abs/2610.06625)**, arXiv 2610.06625, read 2026-10-08: comparable accuracy, no cost advantage over a batch-priced LLM.
