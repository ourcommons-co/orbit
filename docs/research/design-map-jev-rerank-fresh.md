# Jev 1.14 reranking on the fresh design-map queries

T-MVRUOQDU6TZU, from T-MVQBNLWO24T9 ([design-map-jev-rerank.md](design-map-jev-rerank.md)). Registered on
2026-10-29 before any Jev request was sent or any entry judged. Registration takes effect at this document's first
commit, which also carries the frozen candidate windows and the four study scripts. Research only: no production
module, default, map or configuration changes here, whatever the verdict.

## Why

On the 300 entry-written development questions, Jev 1.14 pointwise over the fused top-50 reached MRR 0.6757 and
hit@10 0.7667, against the production MiniLM stub's 0.4466 and 0.6300. Three things keep that from deciding
production. The questions were written from their target entries and carry one target each
([design-map-test-validity.md](design-map-test-validity.md), findings 21, 23 and 24), and a reader of the whole
passage may gain more from that idiom than a cross-encoder does. Hit@10 sat on first-stage recall@50, so a 100-wide
window is the next lever. And the p95 margin under 2 s was 591 ms, from one pass. This study asks the same question
of real agent queries with multi-relevance labels, at windows 50 and 100.

## Pre-registered

**Queries.** RS-MVROX0P4GQBJ's frozen set ([queries.json](design-map-retrieval-fresh/queries.json), SHA-256
`d31accae2e3c7d1873e6546f89715081de4ec5350d83f3fa4b5059bb08790fcc`): 93 logged agent queries, of which **the 60
design-scoped ones** are this study's queries. The 33 project-scoped queries are not sent: sending project-map
queries to OpenRouter needs its own decision. No query is added, dropped or reworded. The 300 development
questions and the held-out forty are not read, run or tuned on.

**Map.** A frozen copy of the live design map, byte-identical to it at copy time on 2026-10-29: 17,072 entries,
entry hash `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12`, the same map RS-MVROX0P4GQBJ ranked
and judged. The runners refuse any other.

**Pooled judgments.** RS-MVROX0P4GQBJ's [judgments.json](design-map-retrieval-fresh/judgments.json) (SHA-256
`93e9191809de8b03f09223c8313b09dcbfeb889ccc8b1050e2597dade7eff9bb`), over the pool of its two arms' top tens in
[rankings.json](design-map-retrieval-fresh/rankings.json) (SHA-256
`55fe9abcb70a8d635c6ecbdf38a18eee84e362c0d217787b86fecc5881f7e2bb`). Its pooled grades are used unchanged.

**Candidate windows, frozen before registration.** [candidates.mjs](design-map-jev-rerank-fresh/candidates.mjs)
replays each design-scoped query through the production hybrid, as RS-MVROX0P4GQBJ's baseline arm does: production
BM25 and confined E5 (`intfloat/e5-base-v2`) fused by equal-weight RRF at k=60 over the whole map, then deprecated
and out-of-domain entries dropped. It keeps the first 100 of that filtered list as the query's window and reranks the
first 50 with the confined MiniLM stub. For **all 60 queries the MiniLM top ten equals RS-MVROX0P4GQBJ's committed
baseline top ten**, so the windows below are exactly what production reranks. Every filtered list holds at least 814
entries, so every window is full. The windows are committed as
[candidates.json](design-map-jev-rerank-fresh/candidates.json) (SHA-256
`2a2bbd42c43f72b0bc7011b60f07d0c71d4b3eb770205182caacf1226cbe14be`), with each query's first-stage time (query
embedding, both searches, fusion and filter, after one warm-up embedding of a fixed string outside the set). It ran
under the machine's own confined runtime manifest (SHA-256
`d2cf5133d491e2462106730b55b87f7874d25e0e322c6237e9183729f4cd9857`), with no extra grant. Nothing in that step
leaves the machine.

**Arms.** Three, and nothing else, all over the same 60 queries:

| Arm | Reranker | Window |
|---|---|---|
| baseline | production hybrid + `cross-encoder/ms-marco-MiniLM-L-6-v2` over the embedded stub | first 50 |
| jev-50 | Jev 1.14 pointwise | first 50 |
| jev-100 | Jev 1.14 pointwise | first 100 |

The baseline's top five is RS-MVROX0P4GQBJ's committed baseline row. Each Jev arm asks
[design-map-jev-rerank.md](design-map-jev-rerank.md)'s question unchanged: rubric `design-map-rerank/1`, one Noul
per query-candidate pair, state `{ query, candidate }` with the candidate passage title, directive, problem,
applies-when and does-not-apply-when joined by newlines, question sha256
`5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b`. The query is the logged query text. The two Jev
arms are separate passes with separate requests, so each window's latency is its own. Ranking is that study's: sort
the window by Noul with the production rerank sort, ties in fused order, an unscored pair below every scored one,
and the rest of the window after it in fused order.

**Door, replay and budget.** T-MVQBNLWO24T9's, reused: OpenRouter's Decisions API with the model pinned to
`typesafe/jev-1.14`, every response required to name `typesafe/jev-1.14-20261014`; the key read from
`OPENROUTER_API_KEY` and sent only in the bearer header; the Jev client with recipe `prior-work-rerank/2`, at most
two attempts per request and 30 s per attempt; every 200 response written raw to a replay keyed by model, question
sha256 and the exact query and passage bytes, with its window and latency. The runner is
[design-map-rerank-fresh.mjs](../../experiments/jev/design-map-rerank-fresh.mjs).

**Concurrency, and the latency gate.** Queries run one at a time in set order. For each, the 50-wide window is sent
with all 50 pairs in flight, and then the 100-wide window with all 100 in flight. The door caps one client at 50,
so the 100-wide window runs two clients of 50 side by side, sharing one budget. That is **concurrency 50 for jev-50
and 100 for jev-100**: one query's whole window at once, as a brief-time lookup would need. A query's end-to-end
time is its committed first-stage time plus the measured wall time of its Jev fan-out; the gate is its **p95 over
the 60 queries, strictly under 2,000 ms**, per window. The first-stage times were measured on a loaded machine
(load average about 18 on 8 cores): p50 137 ms, p95 870 ms. They are what the gate uses. Per-request and fan-out
percentiles are reported apart. There is no Jev warm-up. One pass, from one machine, over the public internet.

**Ceilings.** Jev: at most **12,000 requests** (retries included), 50,000,000 input tokens and **USD 2** at the
provider. The plan is 60 × (50 + 100) = 9,000 requests, about 4.2 million input tokens at the previous run's 463
per request, or about USD 0.18 at the listed USD 0.042 per million. The run stops on any ceiling, a 401/403 or
other 4xx, an unexpected snapshot, 429/529 after its retry, or four consecutive failed attempts. Judge: **USD 5**
of reported cost; no new turn starts past USD 4. A stopped Jev run or an incomplete judgment makes the verdict
inconclusive, with the reason stated.

**Unjudged entries, judged before scoring.** RS-MVROX0P4GQBJ's pool covers only its own two arms. An entry that
only Jev puts in its top five would be unjudged and would score as irrelevant, biasing the comparison against Jev
exactly where it finds something new. So after the Jev run and before any metric is computed,
[judge.mjs](design-map-jev-rerank-fresh/judge.mjs) collects, per query, every entry in either Jev arm's top five
that the committed pool never graded. For each query with at least one, it runs one judge turn with
RS-MVROX0P4GQBJ's judge, rubric, prompt, schema, isolation and retry rule (`claude-sonnet-5-5`, one fresh tool-free
turn, one retry of invalid output), **over the query's whole original pool plus its new entries**, listed in that
study's order (SHA-256 of `[20261028, query id, code]`). The judge sees no arm, rank or marker of which entries are
new. A new entry takes this turn's grade; a pooled entry keeps its committed grade, and this turn's re-grade of it
is reported only as agreement. The report gives the count of unjudged entries, the queries they fall in and their
grades. The extended pool, committed grades plus new ones, is what every arm is scored against.

**Metrics, at five rows,** as RS-MVROX0P4GQBJ defines them: nDCG@5 with gain 2^grade − 1 against the ideal ordering
of the query's extended pool; hit@5 is a grade-2 entry in the top five; the paired test is the exact two-sided
McNemar test on hit@5. The baseline is also reported on the committed pool alone, which must reproduce
RS-MVROX0P4GQBJ's design-scope figures (nDCG@5 0.469, hit@5 23/60).

**Decision rule.** Each Jev window qualifies only if all hold, over a complete run and complete judgments:

1. Its hit@5 count over the 60 queries is higher than the baseline's.
2. The exact McNemar p on hit@5 against the baseline is **below 0.025**: two windows are tested, and Bonferroni
   keeps the family-wise level at 0.05.
3. Its mean nDCG@5 is higher than the baseline's.
4. Its end-to-end p95, at its registered concurrency, is strictly under 2,000 ms.
5. Every pair it sent was scored.

The per-query USD is stated for each window. If neither window qualifies, **keep MiniLM**. If one does, adopt it.
If both do, adopt window 100 only if its hit@5 count is higher than window 50's, otherwise window 50. "Adopt" means
a follow-on task to implement Jev reranking for design-map searches only, with its own regression tests; it is not
done here. No threshold, grade, window, cutoff or exclusion changes after scoring. Reported but ungated: hit@5
counting a grade-1 entry, useful entries in the top five, window 100 against window 50, and the re-grade agreement.

**Reproduction.** From the repository root:

```sh
# Frozen windows and baseline parity (local; needs the frozen map and the confined runtime).
node docs/research/design-map-jev-rerank-fresh/candidates.mjs docs/research/design-map-retrieval-fresh/queries.json \
  docs/research/design-map-retrieval-fresh/rankings.json "$FROZEN_DESIGN_MAP" "$RUNTIME_MANIFEST" "$SCRATCH/candidates"
# The Jev run (spends; needs OPENROUTER_API_KEY).
node experiments/jev/design-map-rerank-fresh.mjs --live --map "$FROZEN_DESIGN_MAP"
# Judge the unjudged entries (spends; needs the Claude CLI).
node docs/research/design-map-jev-rerank-fresh/judge.mjs docs/research/design-map-retrieval-fresh/queries.json \
  docs/research/design-map-retrieval-fresh/rankings.json docs/research/design-map-retrieval-fresh/judgments.json \
  "$FROZEN_DESIGN_MAP" "$SCRATCH/judge"
# Recompute every figure from the committed files; no network, model or map.
node experiments/jev/design-map-rerank-fresh.mjs
node docs/research/design-map-jev-rerank-fresh/metrics.mjs
node --test tests/jev-design-map-rerank-fresh.test.mjs
```

## Results

Registered in commit `252fb61` at 2026-10-28T23:27:58Z. The Jev run went from 23:28:17Z to 23:29:40Z: all 60
queries at both windows, 9,000 requests, every one HTTP 200 on its first attempt, every response naming
`typesafe/jev-1.14-20261014`, nothing stopped. The supplementary judge then ran 60 turns, one per query, finishing
at 23:43:41Z, with no invalid output and no retry; every turn reported the pinned `claude-sonnet-5-5`. Only then was
anything scored. Environment: Apple M1 Pro, darwin 25.3.0, Node v26.3.0; load average 13.2 at the start of the Jev
run and 12.6 at its end.

Evidence: [candidates.json](design-map-jev-rerank-fresh/candidates.json) (the frozen windows),
[results](../../experiments/jev/results/design-map-rerank-fresh.json) (every Noul, top ten, fan-out time, passage
hash, the budget and both windows' client ledgers), the [replay](../../experiments/jev/replay/design-map-rerank-fresh.json)
(all 9,000 raw responses) and [judgments-jev.json](design-map-jev-rerank-fresh/judgments-jev.json) (every
supplementary grade, prompt hash, order and cost). `node experiments/jev/design-map-rerank-fresh.mjs` recomputes every
Noul and ranking from the replay, and `node docs/research/design-map-jev-rerank-fresh/metrics.mjs` every figure
below, with no network, model or map:

| Arm | nDCG@5 | hit@5 | Gained | Lost | McNemar p | hit@5, grade ≥ 1 | Useful in top five |
|---|---:|---:|---:|---:|---:|---:|---:|
| baseline (hybrid + MiniLM stub) | 0.373 | 23/60 | | | | 57/60 | 29 |
| jev, window 50 | 0.585 | 30/60 | 11 | 4 | 0.118 | 56/60 | 50 |
| jev, window 100 | 0.636 | 31/60 | 13 | 5 | 0.096 | 58/60 | 54 |

| Jev window | Requests | Unscored | First stage p95 ms | Fan-out p50 ms | Fan-out p95 ms | End-to-end p50 ms | End-to-end p95 ms | Request p95 ms | In flight | Provider USD | USD per query |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 | 3000 | 0 | 870 | 571 | 962 | 767 | 1526 | 546 | 50 | 0.0578 | 0.00096 |
| 100 | 6000 | 0 | 870 | 642 | 1227 | 864 | 1914 | 663 | 100 | 0.1156 | 0.00193 |

Unjudged entries in a Jev arm's top five: 278, over 60 of 60 queries; graded 0/1/2: 116/131/31. Pooled entries re-graded alongside them: 772, same grade on 696 (14 higher, 62 lower). Baseline on the committed pool alone: nDCG@5 0.469, hit@5 23/60. Window 100 against window 50: 4 gained, 3 lost (McNemar p 1.000). Queries with no useful entry in the extended pool: 21. Supplementary judge cost: USD 1.45.

Window 50: nDCG@5 higher than the baseline on 43 queries, lower on 14; a Noul tie between ranks 5 and 6, cut by fused order, on 8. Window 100: nDCG@5 higher than the baseline on 45 queries, lower on 12; a Noul tie between ranks 5 and 6, cut by fused order, on 14.

| One-turn labels (unregistered sensitivity) | nDCG@5 | hit@5 | Gained | Lost | McNemar p |
|---|---:|---:|---:|---:|---:|
| baseline | 0.322 | 20/60 | | | |
| jev, window 50 | 0.578 | 29/60 | 13 | 4 | 0.049 |
| jev, window 100 | 0.651 | 30/60 | 15 | 5 | 0.041 |

| Rule condition | window 50 | window 100 |
|---|---|---|
| hit5_higher | yes | yes |
| mcnemar_below_alpha | no | no |
| ndcg5_higher | yes | yes |
| p95_under_gate | yes | yes |
| all_pairs_scored | yes | yes |
| **qualifies** | **no** | **no** |

Verdict: **keep MiniLM**.

**Unjudged entries.** Jev surfaced a lot the two-arm pool never saw: **278 unjudged entries** in a Jev arm's top
five, in every one of the 60 queries. The judge graded 31 of them useful, 131 related and 116 not useful. Scored as
irrelevant, as the brief warned, those 31 useful entries would have been counted against Jev. Mixed among them, the
judge re-graded 772 pooled entries and gave the committed grade to 696 (90%); where it differed it was mostly
stricter (62 lower, 14 higher). So a pooled entry's committed grade and a new entry's grade come from turns of
different strictness; the one-turn sensitivity below shows which way that leans. Extending the pool lowers the baseline's nDCG@5 from 0.469 (committed pool alone, matching
RS-MVROX0P4GQBJ) to 0.373, because the ideal ordering now includes the useful entries Jev found; its hit@5 stays
23/60.

**Quality.** Both Jev windows beat the baseline on hit@5, nDCG@5 and useful entries in the top five. Jev at window 50 finds a
useful entry in the top five on 30 queries against the baseline's 23 (11 gained, 4 lost), and window 100 on 31
(13 gained, 5 lost). Their mean nDCG@5 is 0.585 and 0.636 against 0.373; per query, nDCG@5 is higher on 43 and 45
queries and lower on 14 and 12. The top fives hold 50 and 54 useful entries against 29. Counting a related entry
as a hit, all three arms are near the ceiling, and window 50 is one query behind the baseline (baseline 57, window
50 56, window 100 58 of 60). The registered paired test is McNemar on hit@5, and its discordant splits, 11 to 4 and
13 to 5, give **p = 0.118 and 0.096**. Neither is below the corrected 0.025, nor below an uncorrected 0.05: the
Bonferroni choice did not decide the outcome. It is the split that decides, not the net difference: a 7-to-0 split
would give p = 0.016, but 11 to 4 is not distinguishable from chance. Window 100 against window 50 is level (4
gained, 3 lost). In 8 queries at window 50 and 14 at window 100, the fifth and sixth Nouls tie (Nouls come in steps
of 0.01), so fused order decides the last place in the top five, as registered.

**One-turn sensitivity, unregistered.** Every one of the 60 queries had a supplementary turn that judged its whole
extended pool together, so every arm can also be scored on that single turn's grades alone, with no mix of turns.
On those labels the gap widens: the baseline falls to 20/60 and nDCG@5 0.322, Jev reaches 29/60 (13 gained, 4 lost,
p = 0.049) and 30/60 (15 to 5, p = 0.041). Both remain above the registered 0.025, so the verdict does not change.
But the registered mixed labels, committed grades for pooled entries and later grades for new ones, leaned against
Jev rather than for it: the later turn was stricter with the pooled entries the baseline relies on.

**Latency and cost.** Both windows pass the gate. At window 50 the end-to-end p95 is 1,526 ms (fan-out p95 962 ms
at 50 in flight); at window 100 it is 1,914 ms (fan-out p95 1,227 ms at 100 in flight), a margin of 86 ms. The
p95 of the per-query sums is not the sum of the two p95s: the slowest first stages and the slowest fan-outs fall on
different queries. The end-to-end figure is reconstructed, as registered: the first stage was measured before
registration (load about 18), the fan-out in the run (load about 13), not one measured path. Per query, window 50 cost **USD 0.00096** and
window 100 **USD 0.00193** at the provider (provider-reported cost equals the listed price × reported tokens: 1,376,129
and 2,753,080 input tokens). The whole run used 9,000 of 12,000 requests and USD 0.17 of the USD 2 ceiling; the
judge USD 1.45 of USD 5.

### Run record and deviations

- **Scoring fix before any figure was read.** The first `metrics.mjs` run stopped with an error before printing
  anything: the reused `ndcg` grades the whole list it is given before cutting at five, and the Jev arms' ranks 6 to
  10 were, as registered, never judged. The arms are now passed their top five. nDCG@5 reads only the top five, so
  no definition changed.
- No query, window, threshold, grade, cutoff, judge setting or exclusion changed after registration.

### Review (2026-10-29)

After merging, the study went through a Socrates critique (`ops/socrates.mjs`, one Claude and one Codex turn) of
the findings and tests. No registered figure or the verdict changed. What it found, and what was done:

- **Overclaims, corrected above.** "Every quality measure" was false (window 50 is 56 against 57 on hit@5 counting a
  related entry). "A difference of about 7 queries" misread the test, which turns on the discordant split.
  "Most of that sum" misread summed percentiles. The guess that the new grades understate Jev is replaced by the
  one-turn sensitivity, which tests it.
- **Checks run after the fact, all passing.**
  - Every one of the 100 window positions equals the shipped searcher's fused, filtered order (reranking off) on
    all 60 queries ([window-parity.mjs](design-map-jev-rerank-fresh/window-parity.mjs)); candidates.mjs had
    proved parity only on the MiniLM top ten.
  - Every supplementary prompt rebuilt from the frozen map hashes to its committed `prompt_sha256` (60 of 60).
  - Every recorded passage hash matches the frozen map.
- **Safeguards added to the recompute, which this run passes.**
  - A stop that a client latched on a request that still succeeded (`budget-exceeded`) now ends the run, and
    makes a committed run incomplete. Before, a breach on the last requests could have reached a verdict. Here
    every ledger shows no stop, nothing refused by the budget and no usage underestimate.
  - A stored fan-out time shorter than its slowest replayed request is refused. Wall times themselves cannot be
    recomputed from the replay.
  - The supplementary judgments must name the committed set, rankings, pooled judgments, Jev results, judge model
    and rubric.
  - Missing judging turns give an inconclusive verdict, as registered, instead of an error.
  - The per-query nDCG@5 splits, the boundary ties and the one-turn sensitivity are now rendered by
    `metrics.mjs`, so the test pins them.
- **Power.** By exact enumeration at the observed rates (11 gained and 4 lost per 60 queries), this study had about
  25% power at its own 0.025 threshold, and 35% at 0.05. 80% at 0.05 needs about 150 to 160 queries, more if 60
  queries overstate the effect. That was not computed before the run; T-MVSRHPC595QM now carries it.

```sh
node docs/research/design-map-jev-rerank-fresh/metrics.mjs --map "$FROZEN_DESIGN_MAP"          # also checks every prompt hash
ORBIT_DESIGN_MAP_RUNTIME="$RUNTIME_MANIFEST" node docs/research/design-map-jev-rerank-fresh/window-parity.mjs "$FROZEN_DESIGN_MAP"
node experiments/jev/design-map-rerank-fresh.mjs --map "$FROZEN_DESIGN_MAP"                    # also checks every passage hash
```

### Limits

- 60 queries from two days of logging and 32 sessions, many of them routed queries from one dispatch; the paired
  test treats each query as independent. The study had about 25% power for the registered hit@5 test at the effect
  seen (Review, above).
- 21 of the 60 queries have no useful entry even in the extended pool, so no arm can reach a hit@5 on them: the
  test is decided on the other 39.
- One judge, one sample per entry, reading the query without the agent's task. The re-grade agreement (90%) bounds
  how stable a grade is between turns.
- Latency is one pass, from one loaded machine, over the public internet. The first stage was measured once, before
  the run, under load; window 100's 86 ms margin would not survive a slower network or a busier machine.
- The maps are today's, not the ones each query originally ran against. The project map is untested: its queries
  were not sent.

## Decision

**Keep MiniLM.** Under the registered rule neither Jev window qualifies: both raise hit@5 (30 and 31 of 60 against
23) and nDCG@5 (0.585 and 0.636 against 0.373), both stay under 2 s, and every pair was scored, but the exact
McNemar p on hit@5 is 0.118 at window 50 and 0.096 at window 100, above the registered 0.025. Production retrieval,
its defaults, maps and configuration are unchanged.

What carries forward is the direction, not a verdict. On real agent queries with multi-relevance labels, Jev again
ranks better on hit@5, nDCG@5 and useful entries, for about USD 0.001 per lookup at window 50, and the gap widens
when every entry is graded in one turn (p = 0.049 and 0.041, still above the registered 0.025). The deeper window
adds little at twice the requests. "Not significant" here is low power, not evidence of no difference. The confirmation this task asked for needs more fresh queries; found work in this
pull request registers that rerun.
