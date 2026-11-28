# Design-map faithfulness audit

RS-MV82K9IPPN2P, 2026-10-14. This audit measures fidelity to the cited books, not whether the books are correct or the advice is current.

## Method

Plan: freeze the sample and source hashes; read every citation with twenty lines of context on either side; record independent directive, rationale and citation judgments; aggregate weakest grades; publish rates and findings; test arithmetic and artifact completeness, run the suite, then land the report.

The named seed is `RS-MV82K9IPPN2P-faithfulness-20261014`. Selection uses SHA-256 of seed, newline and entry code, ascending, within each domain × source-count stratum. Single-book means one distinct cited book (including same-book consolidation); merged means multiple distinct books. Allocate two per stratum, then distribute the remaining 152 proportionally to remaining population capacity using largest remainders, breaking ties lexically by stratum. This gives 200 entries across all 24 strata. Source and map folders are explicit inputs, never repository content. The snapshot includes directive, rationale, confidence, citation coordinates and SHA-256 hashes, not book passages.

The auditor is OpenAI GPT-6 (Codex), distinct from the Claude Sonnet/Haiku distillers. Every grade is a semantic judgment made by this auditor after reading the source window; the utility only selects, exposes text and calculates statistics. No overlap scoring, retrieval score or book-memory judgment substitutes for reading. Windows are inclusive, one-based and clipped only at file boundaries; blank lines count. Each citation is assessed separately, even repeated citations to the same book. The entry's directive and rationale grades are each the weakest of its citation grades; overall is the weaker of those two. Citation location is assessed separately and is negative if any citation fails to locate a relevant passage.

Rubric: **faithful** preserves the passage's material meaning and qualifications; **partial** has a supported central idea but adds, omits or strengthens a material clause; **unsupported** lacks support for the central claim in the window; **contradicted** asserts something the window explicitly opposes. An inferred confidence label permits a reasonable implication, not an unrelated claim. A citation **locates** when its numbered span identifies the relevant discussion, even if the entry overstates it; **does-not-locate** means the span is irrelevant or misses that discussion. Context can clarify meaning without silently moving the citation. Faithfulness is not a verdict on external scientific truth.

**Repair rule (specified before results): when unsupported plus contradicted exceed five percent of the 200 entry-level weakest grades, mint a repair task naming the failing mode(s).** Count each entry once, even when several citations fail. Partial grades do not trigger this threshold but remain reported. No stopping early or resampling on a bad grade.

Report each grade's observed sample rate and Wilson 95 percent interval, separately for directive, rationale, weakest overall and citation location, overall and for each crossed stratum. Overall intervals describe the deliberately stratified audit sample, not a simple-random estimate of map prevalence; tiny merged strata have wide intervals. A population-weighted point estimate may be reported separately, without calling its interval Wilson. Intervals quantify binomial sampling uncertainty only, not auditor error, correlation among entries or simultaneous comparisons.

## Results

The frozen map contains 10,991 entries. All 200 selected entries (173 single-book, 27 merged), spanning 38 source books, were read and graded across **251 citation windows**. The map hash is `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`. The sample includes 190 stated and 10 inferred entries.

Weakest entry grades are **123 faithful (61.5%)**, **67 partial (33.5%)**, **7 unsupported (3.5%)** and **3 contradicted (1.5%)**. Unsupported plus contradicted is **10/200 = 5.0%**, Wilson 95 percent interval **[2.7%, 9.0%]**. Exactly five percent does **not** exceed five percent, so the mandatory repair trigger did not fire. This is not evidence that the map's population error rate is below five percent. A separate found-work task, [BF-MV83LRVTYSFQ](../../backlog/bf-mv83lrvtysfq.md), preserves all ten severe findings for repair anyway.

Citation location succeeds for 198/200 entries (99.0%, Wilson [96.4%, 99.7%]); correct location therefore does not establish faithful meaning. Directive faithfulness is 137/200 (68.5%), while rationale faithfulness is 145/200 (72.5%). All rates and intervals, including zero-count grades, follow below. Each cell is **count/denominator: percent [Wilson lower, upper]**, with interval endpoints also in percent. The denominator is entries, never citations.

### Sampling allocation

| Domain/source stratum | Map population | Audited |
|---|---:|---:|
| ai-engineering-and-agents/merged | 80 | 3 |
| ai-engineering-and-agents/single-book | 1538 | 23 |
| architecture-and-boundaries/merged | 29 | 3 |
| architecture-and-boundaries/single-book | 1502 | 23 |
| code-design-and-refactoring/merged | 14 | 2 |
| code-design-and-refactoring/single-book | 717 | 12 |
| concurrency/merged | 10 | 2 |
| concurrency/single-book | 269 | 6 |
| data-and-storage/merged | 18 | 2 |
| data-and-storage/single-book | 795 | 13 |
| distributed-coordination/merged | 10 | 2 |
| distributed-coordination/single-book | 371 | 7 |
| interfaces-and-apis/merged | 9 | 2 |
| interfaces-and-apis/single-book | 512 | 9 |
| performance/merged | 21 | 2 |
| performance/single-book | 553 | 10 |
| process-and-delivery/merged | 22 | 2 |
| process-and-delivery/single-book | 1526 | 23 |
| reliability-and-operations/merged | 45 | 3 |
| reliability-and-operations/single-book | 1217 | 19 |
| security/merged | 21 | 2 |
| security/single-book | 490 | 9 |
| testing-and-verification/merged | 25 | 2 |
| testing-and-verification/single-book | 1197 | 19 |

<!-- BEGIN GENERATED GRADE TABLES -->
### Directive grades

| Stratum | faithful | partial | unsupported | contradicted |
|---|---|---|---|---|
| overall | 137/200: 68.5% [61.8, 74.5] | 59/200: 29.5% [23.6, 36.2] | 1/200: 0.5% [0.1, 2.8] | 3/200: 1.5% [0.5, 4.3] |
| ai-engineering-and-agents/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| ai-engineering-and-agents/single-book | 18/23: 78.3% [58.1, 90.3] | 4/23: 17.4% [7.0, 37.1] | 1/23: 4.3% [0.8, 21.0] | 0/23: 0.0% [0.0, 14.3] |
| architecture-and-boundaries/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| architecture-and-boundaries/single-book | 19/23: 82.6% [62.9, 93.0] | 4/23: 17.4% [7.0, 37.1] | 0/23: 0.0% [0.0, 14.3] | 0/23: 0.0% [0.0, 14.3] |
| code-design-and-refactoring/merged | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] |
| code-design-and-refactoring/single-book | 10/12: 83.3% [55.2, 95.3] | 2/12: 16.7% [4.7, 44.8] | 0/12: 0.0% [0.0, 24.2] | 0/12: 0.0% [0.0, 24.2] |
| concurrency/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| concurrency/single-book | 4/6: 66.7% [30.0, 90.3] | 2/6: 33.3% [9.7, 70.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| data-and-storage/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| data-and-storage/single-book | 12/13: 92.3% [66.7, 98.6] | 0/13: 0.0% [0.0, 22.8] | 0/13: 0.0% [0.0, 22.8] | 1/13: 7.7% [1.4, 33.3] |
| distributed-coordination/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| distributed-coordination/single-book | 7/7: 100.0% [64.6, 100.0] | 0/7: 0.0% [0.0, 35.4] | 0/7: 0.0% [0.0, 35.4] | 0/7: 0.0% [0.0, 35.4] |
| interfaces-and-apis/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| interfaces-and-apis/single-book | 6/9: 66.7% [35.4, 87.9] | 3/9: 33.3% [12.1, 64.6] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| performance/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| performance/single-book | 6/10: 60.0% [31.3, 83.2] | 4/10: 40.0% [16.8, 68.7] | 0/10: 0.0% [0.0, 27.8] | 0/10: 0.0% [0.0, 27.8] |
| process-and-delivery/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| process-and-delivery/single-book | 16/23: 69.6% [49.1, 84.4] | 7/23: 30.4% [15.6, 50.9] | 0/23: 0.0% [0.0, 14.3] | 0/23: 0.0% [0.0, 14.3] |
| reliability-and-operations/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| reliability-and-operations/single-book | 16/19: 84.2% [62.4, 94.5] | 2/19: 10.5% [2.9, 31.4] | 0/19: 0.0% [0.0, 16.8] | 1/19: 5.3% [0.9, 24.6] |
| security/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| security/single-book | 7/9: 77.8% [45.3, 93.7] | 2/9: 22.2% [6.3, 54.7] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| testing-and-verification/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| testing-and-verification/single-book | 16/19: 84.2% [62.4, 94.5] | 3/19: 15.8% [5.5, 37.6] | 0/19: 0.0% [0.0, 16.8] | 0/19: 0.0% [0.0, 16.8] |

### Rationale grades

| Stratum | faithful | partial | unsupported | contradicted |
|---|---|---|---|---|
| overall | 145/200: 72.5% [65.9, 78.2] | 46/200: 23.0% [17.7, 29.3] | 8/200: 4.0% [2.0, 7.7] | 1/200: 0.5% [0.1, 2.8] |
| ai-engineering-and-agents/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| ai-engineering-and-agents/single-book | 17/23: 73.9% [53.5, 87.5] | 5/23: 21.7% [9.7, 41.9] | 1/23: 4.3% [0.8, 21.0] | 0/23: 0.0% [0.0, 14.3] |
| architecture-and-boundaries/merged | 2/3: 66.7% [20.8, 93.9] | 1/3: 33.3% [6.1, 79.2] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| architecture-and-boundaries/single-book | 19/23: 82.6% [62.9, 93.0] | 2/23: 8.7% [2.4, 26.8] | 2/23: 8.7% [2.4, 26.8] | 0/23: 0.0% [0.0, 14.3] |
| code-design-and-refactoring/merged | 1/2: 50.0% [9.5, 90.5] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] |
| code-design-and-refactoring/single-book | 12/12: 100.0% [75.8, 100.0] | 0/12: 0.0% [0.0, 24.2] | 0/12: 0.0% [0.0, 24.2] | 0/12: 0.0% [0.0, 24.2] |
| concurrency/merged | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| concurrency/single-book | 3/6: 50.0% [18.8, 81.2] | 3/6: 50.0% [18.8, 81.2] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| data-and-storage/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| data-and-storage/single-book | 12/13: 92.3% [66.7, 98.6] | 1/13: 7.7% [1.4, 33.3] | 0/13: 0.0% [0.0, 22.8] | 0/13: 0.0% [0.0, 22.8] |
| distributed-coordination/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| distributed-coordination/single-book | 7/7: 100.0% [64.6, 100.0] | 0/7: 0.0% [0.0, 35.4] | 0/7: 0.0% [0.0, 35.4] | 0/7: 0.0% [0.0, 35.4] |
| interfaces-and-apis/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| interfaces-and-apis/single-book | 7/9: 77.8% [45.3, 93.7] | 2/9: 22.2% [6.3, 54.7] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| performance/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| performance/single-book | 8/10: 80.0% [49.0, 94.3] | 2/10: 20.0% [5.7, 51.0] | 0/10: 0.0% [0.0, 27.8] | 0/10: 0.0% [0.0, 27.8] |
| process-and-delivery/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| process-and-delivery/single-book | 19/23: 82.6% [62.9, 93.0] | 4/23: 17.4% [7.0, 37.1] | 0/23: 0.0% [0.0, 14.3] | 0/23: 0.0% [0.0, 14.3] |
| reliability-and-operations/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| reliability-and-operations/single-book | 17/19: 89.5% [68.6, 97.1] | 0/19: 0.0% [0.0, 16.8] | 2/19: 10.5% [2.9, 31.4] | 0/19: 0.0% [0.0, 16.8] |
| security/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| security/single-book | 5/9: 55.6% [26.7, 81.1] | 4/9: 44.4% [18.9, 73.3] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| testing-and-verification/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| testing-and-verification/single-book | 16/19: 84.2% [62.4, 94.5] | 2/19: 10.5% [2.9, 31.4] | 1/19: 5.3% [0.9, 24.6] | 0/19: 0.0% [0.0, 16.8] |

### Weakest overall grades

| Stratum | faithful | partial | unsupported | contradicted |
|---|---|---|---|---|
| overall | 123/200: 61.5% [54.6, 68.0] | 67/200: 33.5% [27.3, 40.3] | 7/200: 3.5% [1.7, 7.0] | 3/200: 1.5% [0.5, 4.3] |
| ai-engineering-and-agents/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| ai-engineering-and-agents/single-book | 15/23: 65.2% [44.9, 81.2] | 7/23: 30.4% [15.6, 50.9] | 1/23: 4.3% [0.8, 21.0] | 0/23: 0.0% [0.0, 14.3] |
| architecture-and-boundaries/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| architecture-and-boundaries/single-book | 17/23: 73.9% [53.5, 87.5] | 4/23: 17.4% [7.0, 37.1] | 2/23: 8.7% [2.4, 26.8] | 0/23: 0.0% [0.0, 14.3] |
| code-design-and-refactoring/merged | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] |
| code-design-and-refactoring/single-book | 10/12: 83.3% [55.2, 95.3] | 2/12: 16.7% [4.7, 44.8] | 0/12: 0.0% [0.0, 24.2] | 0/12: 0.0% [0.0, 24.2] |
| concurrency/merged | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| concurrency/single-book | 2/6: 33.3% [9.7, 70.0] | 4/6: 66.7% [30.0, 90.3] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| data-and-storage/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| data-and-storage/single-book | 12/13: 92.3% [66.7, 98.6] | 0/13: 0.0% [0.0, 22.8] | 0/13: 0.0% [0.0, 22.8] | 1/13: 7.7% [1.4, 33.3] |
| distributed-coordination/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| distributed-coordination/single-book | 7/7: 100.0% [64.6, 100.0] | 0/7: 0.0% [0.0, 35.4] | 0/7: 0.0% [0.0, 35.4] | 0/7: 0.0% [0.0, 35.4] |
| interfaces-and-apis/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| interfaces-and-apis/single-book | 6/9: 66.7% [35.4, 87.9] | 3/9: 33.3% [12.1, 64.6] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| performance/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| performance/single-book | 6/10: 60.0% [31.3, 83.2] | 4/10: 40.0% [16.8, 68.7] | 0/10: 0.0% [0.0, 27.8] | 0/10: 0.0% [0.0, 27.8] |
| process-and-delivery/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| process-and-delivery/single-book | 13/23: 56.5% [36.8, 74.4] | 10/23: 43.5% [25.6, 63.2] | 0/23: 0.0% [0.0, 14.3] | 0/23: 0.0% [0.0, 14.3] |
| reliability-and-operations/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| reliability-and-operations/single-book | 16/19: 84.2% [62.4, 94.5] | 1/19: 5.3% [0.9, 24.6] | 1/19: 5.3% [0.9, 24.6] | 1/19: 5.3% [0.9, 24.6] |
| security/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| security/single-book | 5/9: 55.6% [26.7, 81.1] | 4/9: 44.4% [18.9, 73.3] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| testing-and-verification/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| testing-and-verification/single-book | 14/19: 73.7% [51.2, 88.2] | 4/19: 21.1% [8.5, 43.3] | 1/19: 5.3% [0.9, 24.6] | 0/19: 0.0% [0.0, 16.8] |

### Citation grades

| Stratum | locates | does-not-locate |
|---|---|---|
| overall | 198/200: 99.0% [96.4, 99.7] | 2/200: 1.0% [0.3, 3.6] |
| ai-engineering-and-agents/merged | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] |
| ai-engineering-and-agents/single-book | 22/23: 95.7% [79.0, 99.2] | 1/23: 4.3% [0.8, 21.0] |
| architecture-and-boundaries/merged | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] |
| architecture-and-boundaries/single-book | 23/23: 100.0% [85.7, 100.0] | 0/23: 0.0% [0.0, 14.3] |
| code-design-and-refactoring/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| code-design-and-refactoring/single-book | 12/12: 100.0% [75.8, 100.0] | 0/12: 0.0% [0.0, 24.2] |
| concurrency/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| concurrency/single-book | 6/6: 100.0% [61.0, 100.0] | 0/6: 0.0% [0.0, 39.0] |
| data-and-storage/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| data-and-storage/single-book | 13/13: 100.0% [77.2, 100.0] | 0/13: 0.0% [0.0, 22.8] |
| distributed-coordination/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| distributed-coordination/single-book | 7/7: 100.0% [64.6, 100.0] | 0/7: 0.0% [0.0, 35.4] |
| interfaces-and-apis/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| interfaces-and-apis/single-book | 9/9: 100.0% [70.1, 100.0] | 0/9: 0.0% [0.0, 29.9] |
| performance/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| performance/single-book | 10/10: 100.0% [72.2, 100.0] | 0/10: 0.0% [0.0, 27.8] |
| process-and-delivery/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| process-and-delivery/single-book | 23/23: 100.0% [85.7, 100.0] | 0/23: 0.0% [0.0, 14.3] |
| reliability-and-operations/merged | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] |
| reliability-and-operations/single-book | 18/19: 94.7% [75.4, 99.1] | 1/19: 5.3% [0.9, 24.6] |
| security/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| security/single-book | 9/9: 100.0% [70.1, 100.0] | 0/9: 0.0% [0.0, 29.9] |
| testing-and-verification/merged | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] |
| testing-and-verification/single-book | 19/19: 100.0% [83.2, 100.0] | 0/19: 0.0% [0.0, 16.8] |
<!-- END GENERATED GRADE TABLES -->

### Every unsupported or contradicted entry

Grades below are the entry's weakest grade. Reasons identify the failing citation; the JSON retains grades for every other citation too. Citation indexes are zero-based. Locations refer to the exact file/chapter/section/line coordinates in the frozen sample and grades.

| Entry | Grade | Failing citation | Mode | Reason |
|---|---|---|---|---|
| `KGLA-S026-METAPATH_FEATURES_FOR_PAIRS` | unsupported | 0: knowledge-graphs-and-llms-in-action, lines 37240–37245 | citation-span | The window introduces Hetionet and drug repurposing but never specifies metapaths, lengths 2–4 or per-pair feature values. |
| `LLMF-07-LLM_AUGMENTS_CREDIT_SCORING` | unsupported | 0: large-language-models-in-finance, lines 26398–26410 | invented-rationale | The augmentation workflow is explicit, but validation and regulatory acceptance as its justification are not given in the window. |
| `KGLA-S005-AUTONOMOUS_VS_ADVISORY_SYSTEMS` | unsupported | 0: knowledge-graphs-and-llms-in-action, lines 7011–7012 | invented-rationale | The autonomous/advisory distinction is stated, but timing, explanation/validation design and category-determined risk requirements are added. |
| `PP-07A-REFACTORING_DEFINITION_DISCIPLINE` | contradicted | 3: working-effectively-with-legacy-code, lines 1665–1677 | dropped-exception | The context explicitly allows safe tool-only refactoring without tests, opposing the entry’s unconditional tests-first requirement and no-tests impossibility rationale. |
| `JCAP-S002-RESTORE_INTERRUPT_FLAG` | unsupported | 2: java-concurrency-and-parallelism, lines 2989–2990 | merge-scope | The best-practice bullet requires restoration, but the merged exceptions and causal explanation are not supplied. |
| `HFDP-05-DOUBLE_CHECKED_LOCKING` | unsupported | 1: java-concurrency-and-parallelism, lines 3003–3005 | merge-scope | The bullet mentions volatile double-checked locking but does not explain lock savings, partial construction or the alternatives. |
| `FDSD-09A-RELATIONAL_DB_AS_SOURCE_OF_TRUTH` | contradicted | 0: fundamentals-of-devops-and-software-delivery, lines 29616–29624 | dropped-exception | Relational defaults match, but never building a store conflicts with the explicit rare massive-scale exception; the full bug/failure rationale is elsewhere. |
| `AALM-S001-INSTRUMENT_WITH_TRACING_EARLY` | unsupported | 0: ai-agents-and-applications-with-langchain-langgraph-and-mcp, lines 2023–2029 | citation-span | The book introduction promises tracing and debugging but supplies neither early-instrumentation timing nor the claimed necessity of traces over output inspection. |
| `BRAS-S034-FAIL_CLOSED_ON_PIPELINE_ERROR` | contradicted | 0: building-reliable-ai-systems, lines 44121–44123 | corrective-inference | The cited exception handler explicitly returns safe=True without error logging; the entry reverses that behavior and supplies an unexpressed critique. |
| `FDSD-04B-WRITE_TESTS_EARLY` | unsupported | 0: fundamentals-of-devops-and-software-delivery, lines 14767–14772 | invented-rationale | The source compares early and late testing costs but does not attribute them to fading code knowledge or greater thoroughness. |

### Error modes

Counts are distinct entries with at least one citation assigned that mode; an entry can contribute to more than one mode. These are descriptive diagnoses, not independent failure rates. In particular, **merge-scope** often means the union of sources supports a combined rule while an individual citation does not; the required weakest-source method penalizes that lack of independent support. It does not mean the whole combined rule was invented.

| Mode | Entries | Interpretation and repair |
|---|---:|---|
| merge-scope | 33 | A combined rule contains clauses absent from an individual citation. Split the rule, narrow it, or attach citations to specific clauses. |
| strengthened-claim | 14 | A possibility, preference or example becomes categorical. Restore the original strength. |
| citation-span | 7 | The range misses relevant support or only covers a subset. Relocate or expand the citation after checking the source. |
| invented-rationale | 7 | The recommendation has support but the causal justification adds unsupported material. Remove or independently support that explanation. |
| dropped-qualification | 7 | Conditions, workload assumptions or allowed variations disappear. Restore those limits. |
| added-prescription | 6 | The entry adds an action or procedural requirement. Remove it or label and support it as an inference. |
| inference-as-stated | 4 | A plausible implication is presented as explicitly stated. Narrow the wording or correct the confidence label. |
| dropped-exception | 2 | An unconditional rule conflicts with an explicit exception. Restore the exception before reuse. |
| scope-generalization | 2 | A case-specific statement is expanded to a broader population. Retain its original scope. |
| corrective-inference | 1 | The entry silently corrects rather than describes its example. Separate critique from source-backed guidance. |

### Limits and interpretation

This is one auditor's semantic review, not a human-adjudicated benchmark or an inter-rater agreement study. The independent model family reduces one shared-author risk; it does not establish unbiased grading. The fixed 20-line context can exclude support elsewhere in a book. Converted text sometimes retains duplicate PDF text layers or omits figure content; this audit assesses the cited text, not unseen figures. A missing rationale is not proof that a book never explains it elsewhere.

The weakest-citation rule is deliberately strict: same-book complementary citations are also graded separately, and a merged entry can receive partial even when its sources jointly support all clauses. Thus 61.5% is the proportion fully supported at every cited window under this rubric, not the proportion of useful advice. Some partials reflect missing qualifications rather than false central claims. The snapshot contains 38 of the 40 build books; selection was stratified by domain and source count, not guaranteed per-book coverage. No external map or book was changed.

## Artifacts and reproduction

- [Frozen sample](design-map-faithfulness/sample.json): seed, allocation, entry text, exact citations and source/window hashes.
- [All grades](design-map-faithfulness/grades.json): auditor provenance, per-citation directive/rationale/location grades, one-line reasons, modes and weakest entry aggregates.
- [Audit utility](design-map-faithfulness/audit.mjs): deterministic selection, hash-checked reading, validation, Wilson arithmetic and table rendering; it never assigns semantic grades.
- [Integrity tests](../../tests/design-map-faithfulness.test.mjs): allocation, windows, rejection of incomplete judgments, aggregation and report/data agreement.

Supply `MAP_DIR` and `BOOKS_DIR` explicitly as the external map and converted-book folders. Run from the repository root. Sampling reproduces the snapshot only when the input map and books match the recorded hashes; write a fresh sample elsewhere rather than overwrite the audited one.

```sh
node docs/research/design-map-faithfulness/audit.mjs sample --map "$MAP_DIR" --sources "$BOOKS_DIR" --out /tmp/faithfulness-sample.json
cmp docs/research/design-map-faithfulness/sample.json /tmp/faithfulness-sample.json
node docs/research/design-map-faithfulness/audit.mjs read --sample docs/research/design-map-faithfulness/sample.json --sources "$BOOKS_DIR" --start 0 --count 1
node docs/research/design-map-faithfulness/audit.mjs stats --sample docs/research/design-map-faithfulness/sample.json --grades docs/research/design-map-faithfulness/grades.json
node docs/research/design-map-faithfulness/audit.mjs tables --sample docs/research/design-map-faithfulness/sample.json --grades docs/research/design-map-faithfulness/grades.json
node --test tests/design-map-faithfulness.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs tests/scan.test.mjs
```

Reading uses zero-based sample indexes and prints all citations of each selected entry. Book text is emitted only for local review; it is not stored in these artifacts. Re-running selection and statistics reproduces artifacts and arithmetic, not an independent semantic regrade.

## Paired audit of the repaired map

RS-MV85NF5KKJWY, 2026-10-15. The earlier results above are unchanged. This follow-up measures the repair on **identical entries**, with fresh grades for both versions; the earlier 61.5% is a reference, not the control arm.

### Protocol fixed before results

**Comparison rule: keep the repair when severe (unsupported plus contradicted) does not rise and faithful rises on the identical entries.** This is a descriptive acceptance rule, not a significance test. A regression is any worsening of directive, rationale, weakest overall or citation-location grade, including individual citation judgments; the report lists all such entries, including component declines hidden by an unchanged weakest grade.

The new named seed is `RS-MV85NF5KKJWY-paired-20261015`. The coordinating session supplied a processed-code list without repair judgments. At the freeze it contained **2,310 unique codes**. The existing `audit.mjs` selects **150 entries** from that eligible population, using the first audit's SHA-256 ranking, domain × distinct-book-count strata, two-per-stratum minimum and largest-remainder allocation. The remaining 102 slots are allocated proportionally to residual stratum capacity. All 24 strata are represented. Both snapshots contain identical codes and citations: **37 merged and 113 single-book entries, 226 windows per version**. Eligibility records, ranks and source/window hashes are committed so selection can be checked without access to repair records.

The original snapshot's map hash is `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`, identical to the first audit's build. The repaired snapshot's hash is `67e439a613f18dc3e930af665be1f9d4028a0680446e8b420c3741bc75f6c638`. Snapshot timestamps and byte hashes are in the [protocol](design-map-faithfulness/paired-protocol.json). The repair was still running, so these results concern the frozen processed subset, not its eventual completion. The copied map's metadata hash still names the original build; the computed entry-file hash identifies the repaired snapshot.

Three fresh OpenAI GPT-6 Codex grader sessions each receive 100 entries with the condition masked, 50 from each map. A cyclic assignment sends each entry's two versions to different graders. Within packets, entries are ordered by a separate fixed hash. Graders see neither counterpart entries, prior audit grades, comparison results, nor repair grades, reasons or before-and-after records. The coordinator combines their saved judgments only after all grading is complete. Independence here means separate contexts and no exposure to repair judgments; it does not mean a different model family from the Codex repair.

The rubric, confidence treatment, twenty-line context, inclusive one-based windows and weakest-citation aggregation are exactly those above. Each directive and rationale is judged against **every** citation independently, including complementary same-book citations. Title and editorial fields are outside this audit's scored fields. The utility reads and hash-checks source windows and calculates statistics; semantic grades come from the graders. No book passages or external map edits are committed.

### Paired results

Each cell is count/denominator: percent [Wilson 95% lower, upper], with interval endpoints in percent. Overall intervals describe the deliberately stratified sample, not a simple-random prevalence estimate. They do not measure grader disagreement or uncertainty in the paired difference.

<!-- BEGIN PAIRED SUMMARY -->
| Sample | faithful | partial | unsupported | contradicted | severe |
|---|---|---|---|---|---|
| First audit (reference) | 123/200: 61.5% [54.6, 68.0] | 67/200: 33.5% [27.3, 40.3] | 7/200: 3.5% [1.7, 7.0] | 3/200: 1.5% [0.5, 4.3] | 10/200: 5.0% [2.7, 9.0] |
| Original, same 150 | 59/150: 39.3% [31.9, 47.3] | 84/150: 56.0% [48.0, 63.7] | 4/150: 2.7% [1.0, 6.7] | 3/150: 2.0% [0.7, 5.7] | 7/150: 4.7% [2.3, 9.3] |
| Repaired, same 150 | 87/150: 58.0% [50.0, 65.6] | 59/150: 39.3% [31.9, 47.3] | 3/150: 2.0% [0.7, 5.7] | 1/150: 0.7% [0.1, 3.7] | 4/150: 2.7% [1.0, 6.7] |
<!-- END PAIRED SUMMARY -->

**Decision under the prespecified rule: keep the repair.** Faithful changes from 59/150 to 87/150 (18.7 percentage points); severe changes from 7/150 to 4/150 (-2.0 points). This is an audit recommendation; neither external map is changed by this task.

Weakest grades improve on **35** pairs, worsen on **3**, and remain equal on **112**. The transition matrix uses original grades as rows and repaired grades as columns.

<!-- BEGIN PAIRED TRANSITIONS -->
| Original → repaired | faithful | partial | unsupported | contradicted |
|---|---:|---:|---:|---:|
| faithful | 56 | 3 | 0 | 0 |
| partial | 31 | 53 | 0 | 0 |
| unsupported | 0 | 2 | 2 | 0 |
| contradicted | 0 | 1 | 1 | 1 |
<!-- END PAIRED TRANSITIONS -->

### Allocation and weakest-grade rates by stratum

| Stratum | Processed population | Audited pairs |
|---|---:|---:|
| ai-engineering-and-agents/merged | 80 | 6 |
| ai-engineering-and-agents/single-book | 301 | 15 |
| architecture-and-boundaries/merged | 29 | 3 |
| architecture-and-boundaries/single-book | 274 | 14 |
| code-design-and-refactoring/merged | 14 | 3 |
| code-design-and-refactoring/single-book | 131 | 8 |
| concurrency/merged | 10 | 2 |
| concurrency/single-book | 57 | 4 |
| data-and-storage/merged | 18 | 3 |
| data-and-storage/single-book | 165 | 9 |
| distributed-coordination/merged | 10 | 2 |
| distributed-coordination/single-book | 83 | 6 |
| interfaces-and-apis/merged | 9 | 2 |
| interfaces-and-apis/single-book | 87 | 6 |
| performance/merged | 21 | 3 |
| performance/single-book | 100 | 6 |
| process-and-delivery/merged | 22 | 3 |
| process-and-delivery/single-book | 279 | 15 |
| reliability-and-operations/merged | 45 | 4 |
| reliability-and-operations/single-book | 206 | 11 |
| security/merged | 21 | 3 |
| security/single-book | 86 | 6 |
| testing-and-verification/merged | 25 | 3 |
| testing-and-verification/single-book | 237 | 13 |

#### Original map

<!-- BEGIN PAIRED ORIGINAL TABLE -->
| Stratum | faithful | partial | unsupported | contradicted |
|---|---|---|---|---|
| overall | 59/150: 39.3% [31.9, 47.3] | 84/150: 56.0% [48.0, 63.7] | 4/150: 2.7% [1.0, 6.7] | 3/150: 2.0% [0.7, 5.7] |
| ai-engineering-and-agents/merged | 0/6: 0.0% [0.0, 39.0] | 5/6: 83.3% [43.6, 97.0] | 1/6: 16.7% [3.0, 56.4] | 0/6: 0.0% [0.0, 39.0] |
| ai-engineering-and-agents/single-book | 8/15: 53.3% [30.1, 75.2] | 5/15: 33.3% [15.2, 58.3] | 1/15: 6.7% [1.2, 29.8] | 1/15: 6.7% [1.2, 29.8] |
| architecture-and-boundaries/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| architecture-and-boundaries/single-book | 5/14: 35.7% [16.3, 61.2] | 9/14: 64.3% [38.8, 83.7] | 0/14: 0.0% [0.0, 21.5] | 0/14: 0.0% [0.0, 21.5] |
| code-design-and-refactoring/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| code-design-and-refactoring/single-book | 5/8: 62.5% [30.6, 86.3] | 3/8: 37.5% [13.7, 69.4] | 0/8: 0.0% [0.0, 32.4] | 0/8: 0.0% [0.0, 32.4] |
| concurrency/merged | 1/2: 50.0% [9.5, 90.5] | 1/2: 50.0% [9.5, 90.5] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| concurrency/single-book | 1/4: 25.0% [4.6, 69.9] | 2/4: 50.0% [15.0, 85.0] | 0/4: 0.0% [0.0, 49.0] | 1/4: 25.0% [4.6, 69.9] |
| data-and-storage/merged | 1/3: 33.3% [6.1, 79.2] | 2/3: 66.7% [20.8, 93.9] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| data-and-storage/single-book | 3/9: 33.3% [12.1, 64.6] | 6/9: 66.7% [35.4, 87.9] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| distributed-coordination/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| distributed-coordination/single-book | 4/6: 66.7% [30.0, 90.3] | 2/6: 33.3% [9.7, 70.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| interfaces-and-apis/merged | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] |
| interfaces-and-apis/single-book | 4/6: 66.7% [30.0, 90.3] | 2/6: 33.3% [9.7, 70.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| performance/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| performance/single-book | 5/6: 83.3% [43.6, 97.0] | 1/6: 16.7% [3.0, 56.4] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| process-and-delivery/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| process-and-delivery/single-book | 8/15: 53.3% [30.1, 75.2] | 7/15: 46.7% [24.8, 69.9] | 0/15: 0.0% [0.0, 20.4] | 0/15: 0.0% [0.0, 20.4] |
| reliability-and-operations/merged | 0/4: 0.0% [0.0, 49.0] | 3/4: 75.0% [30.1, 95.4] | 1/4: 25.0% [4.6, 69.9] | 0/4: 0.0% [0.0, 49.0] |
| reliability-and-operations/single-book | 5/11: 45.5% [21.3, 72.0] | 6/11: 54.5% [28.0, 78.7] | 0/11: 0.0% [0.0, 25.9] | 0/11: 0.0% [0.0, 25.9] |
| security/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| security/single-book | 4/6: 66.7% [30.0, 90.3] | 2/6: 33.3% [9.7, 70.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| testing-and-verification/merged | 0/3: 0.0% [0.0, 56.1] | 2/3: 66.7% [20.8, 93.9] | 1/3: 33.3% [6.1, 79.2] | 0/3: 0.0% [0.0, 56.1] |
| testing-and-verification/single-book | 5/13: 38.5% [17.7, 64.5] | 8/13: 61.5% [35.5, 82.3] | 0/13: 0.0% [0.0, 22.8] | 0/13: 0.0% [0.0, 22.8] |
<!-- END PAIRED ORIGINAL TABLE -->

#### Repaired map

<!-- BEGIN PAIRED REPAIRED TABLE -->
| Stratum | faithful | partial | unsupported | contradicted |
|---|---|---|---|---|
| overall | 87/150: 58.0% [50.0, 65.6] | 59/150: 39.3% [31.9, 47.3] | 3/150: 2.0% [0.7, 5.7] | 1/150: 0.7% [0.1, 3.7] |
| ai-engineering-and-agents/merged | 0/6: 0.0% [0.0, 39.0] | 6/6: 100.0% [61.0, 100.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| ai-engineering-and-agents/single-book | 11/15: 73.3% [48.0, 89.1] | 3/15: 20.0% [7.0, 45.2] | 1/15: 6.7% [1.2, 29.8] | 0/15: 0.0% [0.0, 20.4] |
| architecture-and-boundaries/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| architecture-and-boundaries/single-book | 12/14: 85.7% [60.1, 96.0] | 2/14: 14.3% [4.0, 39.9] | 0/14: 0.0% [0.0, 21.5] | 0/14: 0.0% [0.0, 21.5] |
| code-design-and-refactoring/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| code-design-and-refactoring/single-book | 7/8: 87.5% [52.9, 97.8] | 1/8: 12.5% [2.2, 47.1] | 0/8: 0.0% [0.0, 32.4] | 0/8: 0.0% [0.0, 32.4] |
| concurrency/merged | 1/2: 50.0% [9.5, 90.5] | 1/2: 50.0% [9.5, 90.5] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| concurrency/single-book | 2/4: 50.0% [15.0, 85.0] | 1/4: 25.0% [4.6, 69.9] | 0/4: 0.0% [0.0, 49.0] | 1/4: 25.0% [4.6, 69.9] |
| data-and-storage/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| data-and-storage/single-book | 4/9: 44.4% [18.9, 73.3] | 5/9: 55.6% [26.7, 81.1] | 0/9: 0.0% [0.0, 29.9] | 0/9: 0.0% [0.0, 29.9] |
| distributed-coordination/merged | 0/2: 0.0% [0.0, 65.8] | 2/2: 100.0% [34.2, 100.0] | 0/2: 0.0% [0.0, 65.8] | 0/2: 0.0% [0.0, 65.8] |
| distributed-coordination/single-book | 4/6: 66.7% [30.0, 90.3] | 2/6: 33.3% [9.7, 70.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| interfaces-and-apis/merged | 0/2: 0.0% [0.0, 65.8] | 1/2: 50.0% [9.5, 90.5] | 1/2: 50.0% [9.5, 90.5] | 0/2: 0.0% [0.0, 65.8] |
| interfaces-and-apis/single-book | 4/6: 66.7% [30.0, 90.3] | 2/6: 33.3% [9.7, 70.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| performance/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| performance/single-book | 6/6: 100.0% [61.0, 100.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| process-and-delivery/merged | 1/3: 33.3% [6.1, 79.2] | 2/3: 66.7% [20.8, 93.9] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| process-and-delivery/single-book | 12/15: 80.0% [54.8, 93.0] | 3/15: 20.0% [7.0, 45.2] | 0/15: 0.0% [0.0, 20.4] | 0/15: 0.0% [0.0, 20.4] |
| reliability-and-operations/merged | 0/4: 0.0% [0.0, 49.0] | 3/4: 75.0% [30.1, 95.4] | 1/4: 25.0% [4.6, 69.9] | 0/4: 0.0% [0.0, 49.0] |
| reliability-and-operations/single-book | 9/11: 81.8% [52.3, 94.9] | 2/11: 18.2% [5.1, 47.7] | 0/11: 0.0% [0.0, 25.9] | 0/11: 0.0% [0.0, 25.9] |
| security/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| security/single-book | 5/6: 83.3% [43.6, 97.0] | 1/6: 16.7% [3.0, 56.4] | 0/6: 0.0% [0.0, 39.0] | 0/6: 0.0% [0.0, 39.0] |
| testing-and-verification/merged | 0/3: 0.0% [0.0, 56.1] | 3/3: 100.0% [43.9, 100.0] | 0/3: 0.0% [0.0, 56.1] | 0/3: 0.0% [0.0, 56.1] |
| testing-and-verification/single-book | 9/13: 69.2% [42.4, 87.3] | 4/13: 30.8% [12.7, 57.6] | 0/13: 0.0% [0.0, 22.8] | 0/13: 0.0% [0.0, 22.8] |
<!-- END PAIRED REPAIRED TABLE -->

### Every observed regression

This list includes any entry-level or individual-citation decline, even when its weakest grade stays equal. “Text changed” compares the scored directive and rationale only. A decline on unchanged text is grader disagreement, not evidence of damage by an edit. Changed text with a lower grade is a candidate regression, not independently adjudicated causation. Citation indexes below are zero-based. No grades were revised after unmasking.

<!-- BEGIN PAIRED REGRESSIONS -->
| Entry | Weakest original → repaired | Declining entry fields | Declining citation fields | Text changed |
|---|---|---|---|---|
| `BRAS-S023-DEFAULT_WHEN_NO_TOOL_CALL` | faithful → partial | directive, overall | 0: directive | no |
| `MDD-03-PLATFORM_API_NORMALIZATION` | partial → partial | none | 1: rationale | yes |
| `JCAP-S008-FORKJOIN_FORK_AND_JOIN` | contradicted → contradicted | rationale | 0: rationale | no |
| `DDIA-04B-COLUMNAR_STORAGE_FOR_ANALYTICS` | faithful → partial | directive, rationale, overall | 0: directive; 1: rationale | no |
| `AALM-S002-GRAPH_DB_FOR_RELATIONSHIPS` | partial → partial | none | 0: rationale | yes |
| `PODS-02-LOG_DETERMINISM_ENABLES_REPLICATION` | faithful → partial | rationale, overall | 1: rationale | no |
| `SDI-12-RAFT_REPLICATE_EVENT_LOG` | partial → partial | rationale | 0: rationale | yes |
| `ADP-10-MCP_TRANSPORT_SELECTION` | partial → partial | none | 2: directive | yes |
| `LLMF-03C-TEMPORAL_SPLITS_AND_DECISION_TIME_ADMISS` | partial → partial | none | 0: rationale | yes |
<!-- END PAIRED REGRESSIONS -->

- `BRAS-S023-DEFAULT_WHEN_NO_TOOL_CALL`: Citation 0, building-reliable-ai-systems lines 29674–29676: original faithful/faithful, repaired partial/faithful. 29665–29676 shows guarding calls and falling back to a raw query for a search-parameter extractor, supporting the automatic-choice failure rationale; directive generalizes that fallback to arbitrary tool-calling requests.
- `MDD-03-PLATFORM_API_NORMALIZATION`: Citation 1, model-driven-devops lines 10389–10451: original faithful/faithful, repaired faithful/partial. 10389–10451 supports normalization, vendor gaps, rollback/state, dry-run offloading and sufficient-support direct access, but says multiple models remain possible rather than unmanageable.
- `JCAP-S008-FORKJOIN_FORK_AND_JOIN`: Citation 0, java-concurrency-and-parallelism lines 7941–7954: original contradicted/partial, repaired contradicted/unsupported. The example forks both children then returns without joining, opposite the prescribed join/one-half pattern; completion and failure rationale is not discussed.
- `DDIA-04B-COLUMNAR_STORAGE_FOR_ANALYTICS`: Citation 0, ddia lines 2838–2872: original faithful/faithful, repaired partial/faithful. Column grouping and reduced loading/parsing of unused attributes are supported, but the additional instruction to retain row storage for whole-row queries is not established in this window. Citation 1, fundamentals-of-devops-and-software-delivery lines 32280–32379: original faithful/faithful, repaired faithful/partial. The examples explicitly favor columns for aggregates and rows for SELECT-all, but explain random versus sequential reads rather than forced reading of every attribute and extra CPU work.
- `AALM-S002-GRAPH_DB_FOR_RELATIONSHIPS`: Citation 0, ai-agents-and-applications-with-langchain-langgraph-and-mcp lines 3615–3621: original partial/faithful, repaired partial/partial. Vectors for similarity and graphs for entity reasoning are explicit, but temporal tracking and planning are cut off outside this window.
- `PODS-02-LOG_DETERMINISM_ENABLES_REPLICATION`: Citation 1, patterns-of-distributed-systems lines 1935–1963: original faithful/faithful, repaired faithful/partial. Consensus per entry and identical sequential execution are explicit; catch-up by comparing lagging logs is not described in this window.
- `SDI-12-RAFT_REPLICATE_EVENT_LOG`: Citation 0, system-design-interview lines 7898–7943: original partial/faithful, repaired partial/partial. Replicated event lists, majority availability and resends are supported, but heartbeat/term election details and immediate readiness are absent.
- `ADP-10-MCP_TRANSPORT_SELECTION`: Citation 2, ai-agents-and-applications-with-langchain-langgraph-and-mcp lines 41382–41384: original faithful/partial, repaired partial/partial. Local STDIO and production HTTP with authentication are explicit; named HTTP variants, shared access and authorization/efficiency details are absent.
- `LLMF-03C-TEMPORAL_SPLITS_AND_DECISION_TIME_ADMISS`: Citation 0, large-language-models-in-finance lines 15159–15167: original partial/faithful, repaired partial/partial. Held-out temporal testing and lookahead bias are explicit; embargo, all-artifact restrictions and loss-consistency sampling assumptions are absent.

### Residual findings and grader disagreement

Of the 150 pairs, 103 have changed directive or rationale text and 47 are unchanged. The changed-text pairs have 34 weakest-grade improvements and no weakest-grade declines. The unchanged-text pairs have one improvement, three declines and 43 equal weakest grades; their faithful count moves from 29 to 27. This observed disagreement is why individual declines are listed without claiming that every one was caused by the repair.

Nine entries have at least one declining grade at any level: five have changed scored text and four do not. Four severe grades remain in the repaired snapshot: `BRAS-S021-RETURN_SIMPLE_JSON_STRUCTURES`, `JCAP-S008-FORKJOIN_FORK_AND_JOIN`, `AALM-S028-MCP_TOOL_FAIL_LOUDLY_STRUCTURED`, and `FDSD-02B-SERVER_TEMPLATING_IMMUTABLE_IMAGES`. Their per-citation evidence is in the repaired judgments. [T-MV8A7KLIXIKK](../../backlog/t-mv8a7klixikk.md) preserves these four severe findings and the five changed-text decline candidates for source-backed adjudication against the current repair state.

The repaired rate of 58.0% is still below the earlier audit's 61.5%, while improving by 18.7 points over the 39.3% original rate on these same entries. The changed eligibility mix and fresh grader sessions prevent treating the difference from 61.5% as the repair effect.

### Interpretation and limits

This is a paired sample comparison, not a randomized trial or human-adjudicated benchmark. Masking avoids a grader seeing an entry's before-and-after text; different graders for the two versions introduce inter-grader variation. Balanced assignment reduces condition-wide grader confounding but cannot eliminate it, particularly within strata. No inter-rater reliability estimate is available because each entry/version has one grader. Unchanged-text pairs provide a visible check on that limitation, not a calibrated correction. The first audit and this audit also use different auditor sessions, so their raw rates should not be treated as an experimental effect.

The sample spans 38 books. Seven codes also appeared in the first audit by chance; the graders did not receive their earlier judgments. Merged entries were processed first, so the eligible population and its allocation differ from the full map. Neither the frozen processed subset nor these unweighted rates establish a map-wide prevalence. The fixed twenty-line context and weakest-citation rule still penalize complementary citations, unsupported rationales and missing qualifications; a better score does not prove external correctness or usefulness.

### Paired artifacts and reproduction

- [Protocol and snapshot fingerprints](design-map-faithfulness/paired-protocol.json).
- [Original snapshot](design-map-faithfulness/paired-original-sample.json) and [repaired snapshot](design-map-faithfulness/paired-repaired-sample.json), each with the frozen eligible population, selection ranks and source hashes.
- [Original judgments](design-map-faithfulness/paired-original-grades.json) and [repaired judgments](design-map-faithfulness/paired-repaired-grades.json), with per-citation reasons and grader identities.
- [Paired results](design-map-faithfulness/paired-results.json): transitions, every decline, and Wilson intervals for directive, rationale, overall and location, overall and in every stratum.
- [Integrity tests](../../tests/design-map-faithfulness.test.mjs) pin unchanged baseline text, processed eligibility, deterministic selection, paired windows, balanced grader assignment, grade coverage, intervals, transitions, decision and regression completeness.

Supply `ORIGINAL_MAP_DIR`, `REPAIRED_MAP_DIR`, `BOOKS_DIR`, `FROZEN_CODES` and `SCRATCH_DIR` explicitly. `FROZEN_CODES` must contain the JSON array of codes at the audit freeze, not the repair's expanding live list. The committed snapshots' `eligible` arrays retain those codes and their sampling strata. The maps must match their frozen entry-file hashes to reproduce the snapshots; a later repair state constitutes a new audit input. Write new samples to scratch, preserving these audited artifacts.

```sh
node docs/research/design-map-faithfulness/audit.mjs sample --map "$ORIGINAL_MAP_DIR" --sources "$BOOKS_DIR" --codes "$FROZEN_CODES" --seed RS-MV85NF5KKJWY-paired-20261015 --size 150 --out "$SCRATCH_DIR/original.json"
node docs/research/design-map-faithfulness/audit.mjs sample --map "$REPAIRED_MAP_DIR" --sources "$BOOKS_DIR" --codes "$FROZEN_CODES" --seed RS-MV85NF5KKJWY-paired-20261015 --size 150 --out "$SCRATCH_DIR/repaired.json"
node docs/research/design-map-faithfulness/audit.mjs read --sample docs/research/design-map-faithfulness/paired-repaired-sample.json --sources "$BOOKS_DIR" --start 0 --count 1
node docs/research/design-map-faithfulness/audit.mjs compare --sample docs/research/design-map-faithfulness/paired-original-sample.json --grades docs/research/design-map-faithfulness/paired-original-grades.json --repaired-sample docs/research/design-map-faithfulness/paired-repaired-sample.json --repaired-grades docs/research/design-map-faithfulness/paired-repaired-grades.json
node --test tests/design-map-faithfulness.test.mjs
```

The `compare` command validates both grade envelopes and refuses different sampled codes, strata or citation windows. It reproduces the committed arithmetic, not the independent semantic judgments.
