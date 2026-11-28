# Design-map fusion

RS-MVIX280KQR8R. Protocol registered on 2026-10-24 before measurement.
Research only; production retrieval remains unchanged.

## Pre-registered

Use the unchanged [300 dev questions](design-map-dev/queries.json), original 10,991-entry map
`c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`, existing E5 vectors,
current BM25 and original passage text. Neither unit 6's lexical candidate nor unit 7's text arms
are combined here. Validate source bytes and split through the existing evaluator, validate the
configured embedding command against the index, and hash entries, map metadata, lexical indexes,
embedding metadata and vectors before/after. Use the configured offline E5/MiniLM commands read-only;
install nothing and write no map, runtime or client configuration. Record and route any refusal ops.

1. **Domain:** all 300 dev questions carry a domain. Treat it as a supplied, correct filter;
   do not infer domains from questions or use relevance to rank entries. Compare full equal-weight
   RRF(k=60) followed by domain filtering with domain-filtering each full leg and renumbering ranks
   before that same fusion. Measure fused and reranked hit@10/MRR, actual in-domain candidates
   entering the 50-deep reranker, and in-domain count in the global unfiltered top 50. The current
   code filters after full fusion but **before reranking**; a global top-50 truncation before filtering
   would be a different algorithm. Prefer prefilter only if reranked hit@10 strictly improves and
   reranked MRR does not fall; otherwise retain postfilter. This does not measure incorrect domain guesses.
2. **Weights:** independently, no domain filter or cutoff. Score `w_bm25/(k+rank_bm25)` plus
   `(1-w_bm25)/(k+rank_dense)`; ranks start at one, missing leg contributes zero, code order breaks
   ties. Sweep `w_bm25` in `{0.3,0.4,0.5,0.6,0.7}` and `k` in `{10,30,60}`. Every entry remains
   eligible. Report fused hit@10/MRR per cell, including full target ranks beyond ten. Select highest
   hit@10, then MRR, then weight closest to 0.5, then k closest to 60, then ascending weight.
   Compare the chosen cell against equal-weight k=60 once on the unchanged forty-question held-out
   benchmark, using its original 1,099 held-out-only candidates and multi-relevance labels. Report
   first-relevant hit@10/MRR and recall@10 for answerable questions; retain all-query hit@10 too.
   This already-exposed held-out set is confirmation only, not a fresh unbiased test. Do not sweep it.
3. **Cutoff:** independently, unfiltered baseline equal-weight RRF(k=60) and the configured MiniLM
   reranker over its top 50. Return at most 20 scored rows; exclude the unscored tail. Sweep raw
   model-score thresholds `none,-10,-7.5,-5,-2.5,0,2.5,5,7.5,10`, accepting score >= threshold.
   Report hit@10, mean returned count, empty results, and macro precision@5 defined as labelled
   targets in first `min(5,n)` returned rows divided by `min(5,n)` (empty contributes zero).
   Also report fixed-denominator precision@5, dividing by five including empty slots, and micro
   returned-row precision. The dev labels identify only one target each: other entries are unjudged,
   so these are known-target precision proxies, not comprehensive relevance judgments. A cutoff cannot
   raise fixed-denominator precision by deleting a score-sorted suffix; returned-row precision exposes
   reduced padding. Choose highest macro returned-row precision@5 subject to hit@10 >= no cutoff;
   require a strict precision gain, then fewer returned rows, then lowest threshold. If none qualifies,
   retain no cutoff. No threshold adaptation or reranker change after viewing scores.

Commit target ranks/top tens for each weighted cell, both domain orders and scored rerank windows;
tests independently recompute every metric and decision. Full leg ranks at each selected top-ten entry
make weighted scores inspectable. Confirm baseline rank/count/top-ten parity with the prior per-leg
artifact before interpreting variants. Keep raw held-out rankings and labels in the confirmation artifact.

Reproduction from the repository root (existing inputs only):

```sh
node docs/research/design-map-dev/compare-fusion.mjs \
  "$FROZEN_MAP_DIR" "$EMBED_COMMAND" "$RERANK_COMMAND" .orbit/fusion/measurement \
  > docs/research/design-map-dev/results-fusion.json
node --test tests/design-map-dev.test.mjs
```

Commands come from `orbit config get designMap`; its expanded live directory is separate from the
original frozen corpus. The script uses one offline CPU thread and resident children, closes both,
reserves a fresh scratch output directory, and records the selected dev setting before any held-out
request. A partial held-out attempt is preserved and never automatically repeated.

## Results

Measured 2026-10-24T08:56:43.170Z–2026-10-24T09:02:03.135Z, after protocol/test commit `9bb972e`.
The [artifact](design-map-dev/results-fusion.json) retains all 4,500 weighted query rows,
600 domain-order rows, 300 scored 50-entry windows, and the once-only forty-query confirmation.
Baseline full-corpus fused target ranks/counts/top tens and reranked top tens exactly reproduce
[results-legs.json](design-map-dev/results-legs.json). No fallback or runtime refusal occurred.
Original entry, metadata, lexical-index, embedding-index and vector hashes are unchanged before/after.
No production retrieval, live-map/configuration, model installation or client registration changed.

### Domain filtering

| Order | Fused hit@10 | Fused MRR | Reranked hit@10 | Reranked MRR | Mean in-domain rerank candidates |
|---|---:|---:|---:|---:|---:|
| after | 0.7467 | 0.4483 | 0.7767 | 0.5635 | 50.00 |
| before | 0.6500 | 0.4153 | 0.7567 | 0.5588 | 50.00 |

Selected domain order: **after** under the registered strict hit@10/MRR rule.
The global unfiltered top 50 contain a mean 13.50 in-domain entries;
both actual domain arms pass 50 in-domain entries to the reranker. Current full fusion followed by
filtering already replenishes from deeper candidates. The comparison measures changed leg ranks,
not removal of out-of-domain reranker inputs. These are correct-domain, known-target results;
they do not establish behavior under an incorrect domain guess or on unjudged alternatives.

### Weighted reciprocal rank fusion

| BM25 weight | k | Fused hit@10 | Fused MRR |
|---:|---:|---:|---:|
| 0.3 | 10 | 0.6133 | 0.3867 |
| 0.3 | 30 | 0.6133 | 0.3647 |
| 0.3 | 60 | 0.6100 | 0.3475 |
| 0.4 | 10 | 0.5967 | 0.3766 |
| 0.4 | 30 | 0.6100 | 0.3561 |
| 0.4 | 60 | 0.5667 | 0.3400 |
| 0.5 | 10 | 0.5733 | 0.3539 |
| 0.5 | 30 | 0.5467 | 0.3311 |
| 0.5 | 60 | 0.5000 | 0.3159 |
| 0.6 | 10 | 0.4900 | 0.2860 |
| 0.6 | 30 | 0.4133 | 0.2913 |
| 0.6 | 60 | 0.4300 | 0.2926 |
| 0.7 | 10 | 0.3567 | 0.2501 |
| 0.7 | 30 | 0.3600 | 0.2651 |
| 0.7 | 60 | 0.3800 | 0.2683 |

Selected RRF: **BM25 weight 0.3, dense weight 0.7, k=10**.
Dev hit@10 changes from 0.5000 to 0.6133
(150 to 184 targets); MRR changes from
0.3159 to 0.3867. These are fused scores before reranking and without domain filters;
no combined-arm or production-adoption claim follows from selecting the dev winner.

### Reranker score cutoff

| Minimum score | Hit@10 | Returned-row P@5 | Fixed P@5 | Micro P@5 | Mean returned | Empty queries |
|---|---:|---:|---:|---:|---:|---:|
| none | 0.6300 | 0.1153 | 0.1153 | 0.1153 | 20.00 | 0 |
| -10 | 0.6300 | 0.1153 | 0.1153 | 0.1155 | 18.95 | 0 |
| -7.5 | 0.5967 | 0.1445 | 0.1107 | 0.1248 | 10.59 | 2 |
| -5 | 0.4867 | 0.2063 | 0.0953 | 0.1723 | 4.14 | 46 |
| -2.5 | 0.3167 | 0.2159 | 0.0633 | 0.2639 | 1.34 | 128 |
| 0 | 0.1867 | 0.1696 | 0.0373 | 0.5657 | 0.33 | 221 |
| 2.5 | 0.0600 | 0.0583 | 0.0120 | 0.9000 | 0.07 | 281 |
| 5 | 0.0033 | 0.0033 | 0.0007 | 1.0000 | 0.00 | 299 |
| 7.5 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.00 | 300 |
| 10 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.00 | 300 |

Selected cutoff: **none**. No tested threshold strictly improves macro returned-row precision@5 while preserving baseline hit@10. Retain no cutoff.

Fixed-denominator precision cannot increase by deleting a suffix of this score-sorted window.
Returned-row precision can rise when fewer low-scoring rows occupy the denominator; empty results
still contribute zero and all 300 questions remain in the mean. The single-target labels do not
identify other useful entries. A higher proxy therefore does not prove better general context relevance.
Threshold behavior may differ for another model, passage representation, domain filter or fusion setting.

### One held-out confirmation

The selected dev RRF setting was written to scratch before held-out requests. Exactly one attempt
compares it with equal-weight k=60 on the original 1,099 held-out-only candidates. The 40 questions,
labels, relevance lists and held-out split remain unchanged. No weight/threshold grid was run on
held-out data, and this confirmation does not retune the choice. Domain filtering and cutoff were
kept separate; the held-out comparison isolates the required selected RRF cell.

| RRF | Answerable hit@10 | Answerable MRR | Answerable recall@10 | All-query hit@10 |
|---|---:|---:|---:|---:|
| baseline | 0.4857 | 0.2515 | 0.2867 | 0.4250 |
| selected | 0.5143 | 0.2908 | 0.2771 | 0.4500 |

The selected cell improves first-relevant hit@10 and MRR, while recall@10 falls from 0.2867
to 0.2771. It finds a first relevant entry on one additional answerable question, but retrieves a
smaller fraction of all labelled relevant entries. This confirms a ranking tradeoff, not a general
recall improvement; retain this distinction when considering a separate production proposal.

There are 35 answerable questions and five with no labelled relevant entries. Hit@10 means at least
one labelled relevant entry in ten; recall@10 divides by each question's full relevance-list size.
The already-exposed held-out set is not an unbiased estimate and its candidate universe differs
from the all-entry dev set. No confirmation result is used to select another weight or k.

### Reproduction and limits

The committed tests independently recompute every dev cell, cutoff proxy, domain summary, selection
rule and held-out summary from the ranking/score evidence. Small hand-derived fixtures check the
weighted formula, filtered-leg rank renumbering, missing lexical matches, code ties, threshold equality,
empty outputs and hit-preserving selection. Baseline parity binds the experiment to the prior runtime.
The JSON records source/tool digests and one-thread CPU/runtime identity. There is no latency claim:
this study compares retrieval quality and candidate counts on resident offline providers.

Only the three registered isolated comparisons were run. The evidence does not select a combination
with the lexical candidate, richer embeddings or other rerankers. Any production adoption requires
a separate change and appropriate validation. All vectors remain original and all scratch output
stays inside the ignored unit worktree.
