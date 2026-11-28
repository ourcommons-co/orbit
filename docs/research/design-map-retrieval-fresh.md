# Combined retrieval on a fresh query set

RS-MVROX0P4GQBJ, from RS-MVNGQRVXFXTJ ([design-map-test-validity.md](design-map-test-validity.md)). Registered on
2026-10-28 before any ranking was run or scored; registration takes effect at this document's first commit, which
also carries the frozen query set and the three study scripts.

RS-MVNG4HEFDNUH ([design-map-combined-retrieval.md](design-map-combined-retrieval.md)) kept the production retrieval
defaults: its combined arm raised design dev hit@10 from 0.630 to 0.693 and project correct answers from 15 to 17 of
40, but failed the project hit@10 and MRR non-regression rules. Every candidate there was chosen and confirmed on the
same 300 entry-written dev questions and the same 40 project questions, each with one labelled target. This study
decides the same two arms on data none of those studies touched, with multi-relevance labels.

## Pre-registered

**Query source.** The configured design-map query log (`designMap.log` in `.orbit/config.json`), snapshotted on
2026-10-28 (SHA-256 `03f0a847deabde399455cfb8d16d3f254eed7111b612925364caa31c88873302`, 211 rows, logged
2026-10-25 to 2026-10-26). The snapshot stays outside the repository: its rows carry session and request identifiers.
`metrics.mjs set` builds the committed set from it by these rules, in order:

1. Keep successful `cli-search` and `search` rows: no `error`, a nonempty query (127 rows; 16 failed searches and the
   `get` and `directives` rows are not queries).
2. Exclude every row of a session that builds or tests the map. A session is map work when any of its queries matches
   `design[-_ ]?map|project[-_ ]?map|knowledge (bank|base)|\breadmap|\bembedder|\brerank` (case-insensitive): its
   agent was changing the maps, their refresh, index or models, and its queries are about the retrieval system
   itself. A session whose every query repeats an earlier session's is a smoke test and is excluded too. 9 of 41
   sessions are map work, none repeat-only; 34 rows go.
3. Deduplicate on the query text after NFKC, lower case and whitespace folding, keeping the first occurrence
   (no duplicates remained).

The result is **93 distinct queries from 32 sessions**, above the registered floor of 60, so the study runs. Each
query keeps where it looked: 60 searched the design map (all with a domain filter, as the routed consultation step
asks), 33 the project map, none both. The frozen set is [queries.json](design-map-retrieval-fresh/queries.json),
SHA-256 `d31accae2e3c7d1873e6546f89715081de4ec5350d83f3fa4b5059bb08790fcc`; it carries query text, scope, domain and
tool only, and passes the generality scan. A set below 60 would have stopped the study with its count; it is never
topped up from entry-written questions.

**Maps.** Frozen copies of the live maps, taken on 2026-10-28 and byte-identical to them at copy time:

| Map | Entries | Entry hash (SHA-256) |
|---|---:|---|
| design | 17,072 | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` |
| project | 6,053 | `2d06589ef85e363f8712240e04da90f98d97f46caa5c65766bc81eab4c8b26ff` |

Both carry current E5 vectors (`intfloat/e5-base-v2`) for exactly these entries. Maps, indexes, the confined runtime
manifest and model assets are hashed before and after the run; any change stops it.

**Arms.** Two, and nothing else:

| Arm | Lexical fields | Fusion | MiniLM top-50 input |
|---|---|---|---|
| baseline | production short fields | equal weights, k=60 | production embedding text |
| combined | long-0.75 (RS-MVNG4HEFDNUH) | BM25 0.3, dense 0.7, k=10 | five fields |

The combined row is exactly `design-map-combined/measure.mjs`'s `combined` arm, reusing its `fuse`, the long-0.75
index of `compare-lexical.mjs` and the five-field input of `compare-rerank-inputs.mjs`. `rank.mjs` replays every query
under its logged scope and domain, the way production does: fuse over the whole map, drop deprecated entries and
those outside the domain, rerank the first 50 with `cross-encoder/ms-marco-MiniLM-L-6-v2`, keep the unscored tail.
Both arms run hybrid with reranking whatever flags the query was logged with (32 queries were logged from lexical-only
CLI calls), since the question is which hybrid pipeline to ship. A query that searched both maps fuses their rows by
reranker score (`fuseMapHits`). Each arm's top ten is kept. **Parity:** for every query the baseline's top ten must
equal the shipped resident searcher's (`createMapSearcher`, confined, reranking on) over the same frozen copy, or the
run stops.

**Pooled judgments.** For each query the pool is the union of both arms' top tens. One judge, `claude-sonnet-5-5`,
grades the whole pool in one fresh, isolated, tool-free turn (`judge.mjs`), blind to arm: the prompt names no arm and
lists entries in an order fixed by SHA-256 of `[20261028, query id, code]`, not by rank. Each entry gets 2 (useful:
addresses what the query asks, an agent would act on or cite it), 1 (related) or 0 (not useful), under the rubric
committed in `judge.mjs`. The judge sees the query and each entry's map, title, kind, directive, problem,
applies-when, does-not-apply-when and project details. An entry in both arms' lists is judged once, so the arms share
labels. Invalid structured output earns one retry with the identical prompt; a second failure, a provider or headroom
refusal, or USD 10 of reported cost (new turns stop at USD 9) ends the run, and incomplete judgments adopt nothing.

**Metrics, at five rows.** Five is what MCP search returns by default and what the consultation procedure reads.
nDCG@5 uses gain 2^grade − 1 and the ideal ordering of all of that query's pooled grades; a query with no relevant
entry in its pool scores 0 in both arms and stays in. hit@5 is a grade-2 entry among the top five. The paired test is
the exact two-sided McNemar test on hit@5: the binomial(b + c, ½) tail on queries one arm hits and the other misses.
With 93 queries it needs a lopsided split of those discordant queries, for example 8 to 1 or 10 to 2.

**Decision rule.** Adopt the combined arm only if all hold, over complete rankings and judgments:

1. Its mean nDCG@5 over all 93 queries is higher than the baseline's.
2. Its hit@5 count over all 93 queries is higher.
3. The exact McNemar p on hit@5 is below 0.05.
4. No fall on the project map's rows: on the 33 project-scoped queries, its mean nDCG@5 and its hit@5 count are each
   at least the baseline's.

Otherwise keep the production defaults. No threshold, grade, cutoff or exclusion changes after scoring. Reported but
ungated: per-scope tables, hit@5 counting a grade-1 entry, useful entries in the top five, per-query nDCG wins and
losses, and how often the two top fives are identical. Latency is not measured here: RS-MVNG4HEFDNUH put both arms
under its 2,000 ms gate. If the rule adopts, a follow-on task implements exactly these settings with regression tests
and lexical cache invalidation; this task changes no production module, default, map or configuration either way.

**Reproduction.** From the repository root, with the frozen copies and the registered confined runtime:

```sh
node docs/research/design-map-retrieval-fresh/metrics.mjs set "$LOG_SNAPSHOT" docs/research/design-map-retrieval-fresh/queries.json
node docs/research/design-map-retrieval-fresh/rank.mjs docs/research/design-map-retrieval-fresh/queries.json \
  "$FROZEN_DESIGN_MAP" "$FROZEN_PROJECT_MAP" "$RUNTIME_MANIFEST" .orbit/fresh/rank
node docs/research/design-map-retrieval-fresh/judge.mjs .orbit/fresh/rank/rankings.json \
  docs/research/design-map-retrieval-fresh/queries.json "$FROZEN_DESIGN_MAP" "$FROZEN_PROJECT_MAP" .orbit/fresh/judge
node docs/research/design-map-retrieval-fresh/metrics.mjs report docs/research/design-map-retrieval-fresh/queries.json \
  docs/research/design-map-retrieval-fresh/rankings.json docs/research/design-map-retrieval-fresh/judgments.json
```

The last command needs no network, model or map: it recomputes every figure below from the committed set, rankings
and judgments.

## Results

Ranked 2026-10-28T10:03:34Z–10:09:18Z and judged by 10:12:38Z, after the registration commit. All 93 queries were
ranked by both arms with ten rows each, and the **baseline matched the shipped resident searcher's top ten on all
93**. Maps, indexes, model assets and the runtime manifest were unchanged across the run. The judge graded all 1,215
pooled entries (11 to 18 per query) in 93 turns, with no invalid output and no retry; every turn reported the pinned
`claude-sonnet-5-5`. Grades: 641 not useful, 408 related, 166 useful. Reported cost: **USD 2.19**, under the USD 10
cap. Environment: Apple M1 Pro, darwin 25.3.0, Node v26.3.0, confined providers.

Evidence: [rankings.json](design-map-retrieval-fresh/rankings.json) (each arm's top ten per query, map and runtime
hashes, script digests, the parity record) and [judgments.json](design-map-retrieval-fresh/judgments.json) (every
pooled grade, prompt hash, cost and attempt count). Recomputed by `metrics.mjs report` from those two files and the
set, with no network:

| Scope | Queries | Baseline nDCG@5 | Combined nDCG@5 | Baseline hit@5 | Combined hit@5 | Gained | Lost | McNemar p |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| all queries | 93 | 0.538 | 0.527 | 50/93 | 48/93 | 4 | 6 | 0.754 |
| design scope | 60 | 0.469 | 0.481 | 23/60 | 24/60 | 4 | 3 | 1.000 |
| project scope | 33 | 0.664 | 0.611 | 27/33 | 24/33 | 0 | 3 | 0.250 |

| Diagnostic (all queries) | Baseline | Combined |
|---|---:|---:|
| hit@5, an entry graded 1 or 2 | 89/93 | 85/93 |
| useful entries (grade 2) in the top five, summed | 95 | 91 |

nDCG@5 per query: combined higher on 38, lower on 39, tied on 16. Judged entries: 1215; queries with no useful entry in the pool: 32; identical top five in both arms: 3.

| Rule condition | Holds |
|---|---|
| ndcg5_higher | no |
| hit5_higher | no |
| mcnemar_below_alpha | no |
| project_no_fall | no |
| **adopt the combined arm** | **no** |

The combined arm is not better on fresh queries. Across all 93 its nDCG@5 is 0.011 lower and it finds a useful
entry in the top five on two fewer queries (4 gained, 6 lost; exact McNemar p = 0.754). Per query the two arms split
almost evenly (38 higher, 39 lower). On the design map's 60 domain-filtered queries it is level within noise (24 hits
to 23, nDCG@5 0.481 to 0.469). On the project map's 33 it loses: 3 hits lost and none gained, nDCG@5 0.611 against
0.664. That is the same direction as RS-MVNG4HEFDNUH's project hit@10 and MRR falls, now on real agent queries with
multi-relevance labels. The two arms' top fives are identical on only 3 queries, so the comparison is not a no-op:
the arms rank differently and the judge does not prefer the combined ranking.

32 queries (29 design, 3 project) have no entry graded useful anywhere in either arm's top ten; both arms score
zero there, so they cannot separate the arms. Why the pools hold nothing useful (the corpus lacks the guidance, or
both pipelines miss it below rank ten) is not examined here.

### Run record and deviations

- **Startup assertion.** The first launch stopped before ranking any query: `rank.mjs` compared the confined
  reranker's resolved model *path* to the model id. The assertion now reads the manifest's model id, as
  `design-map-combined/measure.mjs` does; no ranking or scoring code changed.
- **Runtime manifest copy.** The second launch stopped on its first encoder call: the machine's confined runtime
  manifest, rewritten by `orbit design-map setup` on 2026-10-27, cannot load sentence-transformers under its Seatbelt
  profile, because the rebuilt venv's `huggingface_hub` imports `ssl` and Homebrew Python's `_ssl` links
  `/opt/homebrew/opt/openssl@3`, which the manifest does not grant. The run used a copy of that manifest with that one
  extra read-only grant (SHA-256 `6ee5862e04865346f282f2b31aa5e4464cbbeac36320a32b2dceb1be46b3658a`); interpreter,
  models, adapters and every other grant are the machine's. The baseline parity check ran under the same copy. The
  machine's manifest was left unchanged; T-MVRY5OMOTYJ1 tracks the setup fault, which also makes the MCP server's
  confined searchers fall back to BM25 alone.
- No query, threshold, grade, cutoff, exclusion, arm or judge setting changed after registration.

### Limits

One judge model, one sample per pooled entry, and the judge sees only the query, not the task the agent was doing,
so a grade is the judge's reading of what the query asks. The queries span two days of logging (2026-10-25 and 26)
from 32 sessions, many of them four routed queries from one dispatch, so they are not independent draws of agent
need; the paired test treats each query as one pair. 32 queries were logged from lexical-only CLI calls; both arms
replay them as hybrid, so this decides which hybrid pipeline to ship, not whether those agents saw better rows.
The maps are today's, not the ones each query originally ran against. Warm latency was not measured.

## Decision

**Keep the production retrieval defaults.** The combined arm (long-0.75 lexical fields, BM25 0.3 / dense 0.7 fusion
at k=10, five-field MiniLM input) fails every registered condition: its nDCG@5 and hit@5 are lower than the
baseline's over all 93 fresh queries, the McNemar p is 0.754, and it falls on the project map's rows (hit@5 27 to 24
of 33, nDCG@5 0.664 to 0.611). This closes the revisit RS-MVNGQRVXFXTJ opened on RS-MVNG4HEFDNUH's decision: the
design dev gain did not carry over to real agent queries, and the project-map loss did. No follow-on implementation
task is minted, and no production module, default, map or configuration changes.
