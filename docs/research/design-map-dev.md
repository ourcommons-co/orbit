# Design-map development retrieval set

RS-MV82K8YXM3PQ, 2026-10-14. This is a **development** benchmark for comparing and tuning retrievers,
embedding models and rerankers. It does not estimate general retrieval recall or answer quality.
The [frozen forty-question evaluation](design-map-retrieval.md) remains untouched: compare a proposed hybrid
on it once, after development, rather than tuning against its questions or labels.

## Query set

[queries.json](design-map-dev/queries.json) contains 300 questions with one distinct target entry apiece.
The writer was **GPT-6 (Codex), the model executing this task session**; the map distiller was **Claude/Sonnet**.
The session read the substantive front-matter fields of each sampled entry's own Markdown file, in twelve
batches of 25 by domain, and wrote each question from that entry alone. It did not read the cited book passages,
search for alternative relevant entries, or see retrieval results during writing. Questions describe practical
concerns in fresh wording rather than reproduce titles or directives; technical names were allowed where a
practitioner would use them. This is author judgment, not a property established by a heading check.

The complete set was committed as `69640dd` **before the first retrieval run**. No questions were revised after
observing scores. Each row records the target code, domain, map-relative source path and SHA-256 of that file.
The repository contains these derived artifacts, not the external map or book text.

Sampling uses the named string seed **`orbit-design-map-dev-v1-2026-10-14`**. Sort domain names lexicographically;
within each domain exclude every `held_out` code in the build's `map.json`, sort by the hexadecimal SHA-256 of
`seed + "\n" + domain + "\n" + code` (code breaks any hash tie), and take the first 25. The evaluator's exported
`sample` function reproduces the selection and its validator checks the complete ordered target list.
No targets were replaced based on familiarity, question difficulty or retrieval performance.

Map hash: `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`.
There are 10,991 entries, 1,099 held-out codes, and 9,892 eligible targets. The query manifest also pins the
sorted held-out list's digest; the evaluator refuses changed entry bytes, mismatching `map.json` hashes,
changed held-out membership, duplicate targets and targets that do not reproduce the seeded sample.

| Domain | All entries | Eligible targets | Questions |
|---|---:|---:|---:|
| ai-engineering-and-agents | 1618 | 1459 | 25 |
| architecture-and-boundaries | 1531 | 1363 | 25 |
| code-design-and-refactoring | 731 | 663 | 25 |
| concurrency | 279 | 251 | 25 |
| data-and-storage | 813 | 737 | 25 |
| distributed-coordination | 381 | 342 | 25 |
| interfaces-and-apis | 521 | 461 | 25 |
| performance | 574 | 532 | 25 |
| process-and-delivery | 1548 | 1390 | 25 |
| reliability-and-operations | 1262 | 1137 | 25 |
| security | 511 | 457 | 25 |
| testing-and-verification | 1222 | 1100 | 25 |

This is equal allocation, not a corpus-proportional sample. Overall means weight each domain equally because
all domains have 25 queries. Small domains are deliberately overrepresented; the per-domain results below
allow comparisons without hiding that choice. Twenty-five observations per domain are too few for fine-grained
claims about domain differences.

### Wording audit

The evaluator uses the **production analyzer and the full-corpus phrase table**. It lowercases, removes the
production stop words and combines recognized adjacent terms. It analyzes title and directive separately,
then intersects each set with the distinct analyzed question terms. It does not stem or use semantic similarity.
“Any overlap” means at least one common analyzed term, not a copied title, sentence or directive.

- Title overlap: **82/300 (27.33%)**.
- Directive overlap: **187/300 (62.33%)**.
- Either title or directive: **202/300 (67.33%)**; neither: **98/300 (32.67%)**.
- Mean fraction of a question's distinct terms shared with either field: **9.74%**.

The [per-query results](design-map-dev/results-bm25.json) retain question terms, intersecting terms by field,
union and fraction. These diagnostics show that paraphrasing did not eliminate lexical overlap. They do not
prove independence: questions derived from an entry retain its conceptual framing even with no shared terms.
The analyzer's phrase behavior also means ordinary word overlap can be greater than analyzed-term overlap.
The writing rule bans copying wording; it does not require unnatural avoidance of every shared technical word.

## Evaluator and reproduction

From the repository root, with the existing dependencies installed, supply the map folder explicitly:

```sh
node docs/research/design-map-dev/evaluate.mjs "$MAP_DIR" > results-bm25.json
node --test tests/design-map-dev.test.mjs
```

`MAP_DIR` is the expanded folder configured by `designMap.dir` in `.orbit/config.json`; set it before running.
The evaluator does not infer a default directory or rewrite the map. `--queries FILE` selects an alternate
manifest with the same schema, primarily for fixtures. The default is the committed `queries.json`.
Results record the map, query, evaluator and production ranker SHA-256 identities, as well as per-query rank,
returned count, top ten codes, aggregate scores, domain scores and overlap diagnostics. Historical results
retain their ranker identity when the production implementation later changes; compare runs with the same
question digest and map hash, and record the changed tooling.

The lexical, embedding-text, fusion and rerank-input artifact checks retain the measured
`ops/design_map.mjs` digest as provenance. If the current module differs, the tests report
`stale provenance` with both digests and continue checking the recorded results. This does
not establish that the current module reproduces those scores. Measurement scripts, frozen
query/label inputs and the other recorded dependency digests remain pinned; changing those
bytes still fails the artifact checks and requires re-measurement.

BM25 calls `buildTermIndex` and `searchEntries` from `ops/design_map.mjs` over **all entries**, with no domain,
sample or held-out candidate filter: **every entry is a candidate**, the production condition. Held-out exclusion
applies only to question targets. Index weights, phrases, scoring and code-order ties are therefore the same
as production search. Search is requested without a top-ten truncation. A target with no scored match has
`rank: null`, hit scores zero and reciprocal rank zero; zero-score documents are not appended in arbitrary order.
A retrieved target at rank 11 or later still contributes its full reciprocal rank to MRR.

For N questions with target rank r, hit@k is `sum(1[r <= k]) / N` for k = 1, 5, 10, and MRR is
`sum(1/r) / N`, taking missing ranks as zero contributions. Every question stays in the denominator.
This is single-target **known-item hit**, not multi-relevance recall: another useful entry receives no credit.

### Original hybrid handoff (2026-10-14)

NF-MV7QZURPHQJ9 had not landed on `origin/main` when this evaluator and BM25 run were ready (checked at
`161fc74`). No embedding job was run and no hybrid score is claimed. EN-MV82KAM7R02C owns the measured
hybrid comparison if that prerequisite remains pending.

The initial evaluator was ready for this adapter invocation; production hybrid support is now available:

```sh
node docs/research/design-map-dev/evaluate.mjs "$MAP_DIR" --hybrid > results-hybrid.json
```

It invokes `ops/design_map.mjs search QUESTION --dir MAP_DIR --hybrid --max ENTRY_COUNT --json` for each question,
with every entry eligible. At that baseline commit production rejected that flag, and the evaluator propagates the error rather
than inventing a hybrid row. Successful search output with any stderr diagnostic is also refused, including the planned missing/stale
embedding fallback warning. This deliberately conservative check prevents saving BM25 results as hybrid.
The model comparison below records the production hybrid contract and embedding identities. A fused
candidate pool may still return fewer than all entries: absent targets score zero, and MRR describes the ranking
the retriever actually returns. Do not restrict candidates to the 300 target entries for speed.

## Results

Real-map BM25 run, 300 questions and 10,991 eligible candidates per question.

| Retriever | Hit@1 | Hit@5 | Hit@10 | MRR |
|---|---:|---:|---:|---:|
| BM25 | 0.1300 | 0.2267 | 0.2800 | 0.1799 |


That is 39 targets at rank 1, 68 within 5 and 84 within 10. Another 132 were retrieved below rank 10;
84 were not returned at any rank. A null rank is a lexical retrieval miss, not a claim that the entry is irrelevant.

| Domain | Questions | Hit@1 | Hit@5 | Hit@10 | MRR |
|---|---:|---:|---:|---:|---:|
| ai-engineering-and-agents | 25 | 0.0000 | 0.0000 | 0.0000 | 0.0033 |
| architecture-and-boundaries | 25 | 0.0800 | 0.2000 | 0.2000 | 0.1258 |
| code-design-and-refactoring | 25 | 0.0400 | 0.0800 | 0.1600 | 0.0695 |
| concurrency | 25 | 0.0400 | 0.2400 | 0.3600 | 0.1466 |
| data-and-storage | 25 | 0.0800 | 0.2000 | 0.2400 | 0.1442 |
| distributed-coordination | 25 | 0.2400 | 0.2800 | 0.3600 | 0.2806 |
| interfaces-and-apis | 25 | 0.1200 | 0.2000 | 0.2000 | 0.1630 |
| performance | 25 | 0.1600 | 0.2400 | 0.2800 | 0.1912 |
| process-and-delivery | 25 | 0.0800 | 0.3200 | 0.4400 | 0.1802 |
| reliability-and-operations | 25 | 0.2800 | 0.3600 | 0.4400 | 0.3259 |
| security | 25 | 0.1600 | 0.2400 | 0.2800 | 0.2034 |
| testing-and-verification | 25 | 0.2800 | 0.3600 | 0.4000 | 0.3247 |

Use this baseline for paired development comparisons, keeping question IDs and map bytes fixed. In particular,
the AI domain's zero hits within ten is an observed weakness of this lexical baseline on these paraphrases,
not evidence that the map has no useful AI entries. The original baseline did not tune a retriever; the subsequent model selection below uses this development surface.

Known-item construction can overstate absolute quality because the writer knows the target's concern and
framing. Conversely, exact-target scoring undercounts useful retrieval when another entry answers the question,
including near-duplicate principles. There are no judgments of those alternative entries. Synthetic session-model
questions are not a sample of actual user traffic, and these scores cannot be compared directly with the frozen
set's held-out-only, multi-relevance recall figures. Keep that set separate for the final once-only comparison.

## CPU embedding-model comparison

EN-MV82KAM7R02C compares the four preselected cached models with BM25 + exact cosine + RRF (`k=60`).
Only the **300 development questions** contribute scores or timings. The frozen forty, its questions,
labels and evaluator were neither run nor modified for model selection.

**Chosen default: `intfloat/e5-base-v2`**, with `query: ` and `passage: ` prefixes.
The rule was declared before measurements: keep models within **0.01 absolute development MRR** of the best,
then choose the lowest measured **p95 complete CLI query latency**, breaking exact ties by full-map embedding
time, then index bytes. The 0.01 margin is an operational tolerance, not a claim of statistical equivalence.
E5, BGE-base and MiniLM meet the quality margin; BGE-small does not. E5 wins on the observed p95.

All rows below are **BM25 + the named model, fused with RRF**, on the same 300 questions and full map.

| Model | Hit@1 | Hit@5 | Hit@10 | MRR | Embed full map (s) | Query p50 (s) | Query p95 (s) | Index (MiB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| sentence-transformers/all-MiniLM-L6-v2 | 0.2167 | 0.4000 | 0.4933 | 0.3091 | 83.2 | 7.13 | 12.18 | 84.8 |
| BAAI/bge-small-en-v1.5 | 0.2033 | 0.3700 | 0.4600 | 0.2945 | 65.4 | 20.23 | 27.71 | 85.1 |
| BAAI/bge-base-en-v1.5 | 0.2200 | 0.4067 | 0.5233 | 0.3158 | 270.2 | 18.07 | 28.39 | 170.4 |
| intfloat/e5-base-v2 | 0.2233 | 0.3833 | 0.5000 | 0.3159 | 187.6 | 6.75 | 7.46 | 170.0 |

E5's MRR gain over MiniLM is 0.0068; it places 67 targets first and 150 in the top ten, compared with
MiniLM's 65 and 148. BGE-base has the best hit@10 (157 targets), but essentially the same MRR as E5.
The choice costs roughly twice MiniLM's index bytes and 2.3 times its observed one-time embedding wall time.
The declared policy prioritizes interactive tail latency once quality is close enough.

**Timing limitation:** load changed during the sequential runs on this shared machine. E5's lower observed
p95 is not evidence that a base model is intrinsically faster than MiniLM, and these samples do not isolate
model inference from startup, filesystem or scheduler costs. This is the declared operational choice from
these observations, not a statistically established latency advantage. Reassess runtime costs after the
resident-embedder work or under controlled load; do not reinterpret these development scores as frozen-set results.

Per-query results and individual timing observations:
[MiniLM](design-map-dev/results-all-MiniLM-L6-v2.json),
[BGE-small](design-map-dev/results-bge-small-en-v1.5.json),
[BGE-base](design-map-dev/results-bge-base-en-v1.5.json),
[E5](design-map-dev/results-e5-base-v2.json).

### Measurement method

CPU host: Apple M1 Pro, 16 GiB RAM; Python 3.13.14, Sentence Transformers 6.1.0,
Transformers 5.19.0 and Torch 2.14.1. Torch reported six intra-op and eight inter-op threads;
no OMP/MKL/OpenBLAS/tokenizer thread overrides were set. Inference explicitly uses CPU, never MPS.
[model-environment.json](design-map-dev/model-environment.json) records the four cached snapshot revisions
and dependency/thread observations. Models are loaded offline with remote code disabled.

[compare-models.mjs](design-map-dev/compare-models.mjs) copies entry files and `map.json` into a temporary
map inside a scratch Git project, configures the provider and prefixes there, and runs production
`embed --model` once per candidate. Each full-map embedding time includes map reading, Python/model
startup, inference, JSON transport, validation and index writes. Index size is the resulting
`index-embeddings.json` byte count, excluding weights and the common map/term indexes.

Quality uses the development evaluator's `validate` and `evaluate` functions, the production analyzer/BM25,
`cosineSearch` and `reciprocalRankFusion`, all 10,991 candidates and full rankings. Query vectors are encoded
in one batch through the same production provider to avoid loading each model 300 times. Each model's
native tokenizer length limit and the existing entry-text fields remain unchanged. Prefixes are applied
exactly once before provider input:

| Model | Query prefix | Passage prefix |
|---|---|---|
| sentence-transformers/all-MiniLM-L6-v2 | empty | empty |
| BAAI/bge-small-en-v1.5 | `Represent this sentence for searching relevant passages: ` | empty |
| BAAI/bge-base-en-v1.5 | `Represent this sentence for searching relevant passages: ` | empty |
| intfloat/e5-base-v2 | `query: ` | `passage: ` |

The [BGE model card](https://huggingface.co/BAAI/bge-small-en-v1.5) recommends its query instruction
for passage retrieval and no passage instruction. [E5's card](https://huggingface.co/intfloat/e5-base-v2)
requires distinct query and passage prefixes. These strings include their trailing space.

Latency is **complete fresh-process CLI search wall time**, not warm encoder-only inference: map and JSON
index loading, provider/model startup, query encoding, BM25, vector scan, fusion and top-ten output all count.
The fixed sample is the first three manifest questions in each domain (36 total), one observation each,
run sequentially after quality scoring. Every CLI top ten must equal its batched counterpart; any stderr
warning, fallback, error or ranking disagreement aborts the run. p50 and p95 use nearest rank
(`ceil(p * N)` on sorted timings). Processes are cold; OS file caches are not flushed. Models run sequentially
in the table's order on the shared machine, so timings include scheduler contention and are not isolated
hardware guarantees. There is one full-map embedding observation per model; no confidence interval is claimed.

Reproduce from the repository root (the command must name absolute interpreter and adapter paths because
it runs inside each scratch project):

```sh
node docs/research/design-map-dev/compare-models.mjs "$MAP_DIR" "$EMBED_COMMAND" "$RESULTS_DIR"
```

Set `EMBED_COMMAND` to the offline Python provider command and `RESULTS_DIR` to a fresh output directory.
The runner removes scratch maps after each candidate and never embeds the input map. Result artifacts
retain every development rank, metrics, top ten, measured latency sample, map/question/index digests,
production/evaluator source digests, dimensions and host description. No model weights or external map
entries are committed. The concurrent resident-embedder/float32 task changes runtime costs separately;
these measurements describe the command-per-query JSON implementation identified in these artifacts.

## Verification

`tests/design-map-dev.test.mjs` exercises hand-computed rank arithmetic, deterministic sampling, held-out target
exclusion with held-out distractors still searchable, full-corpus CLI behavior, deep and absent ranks, hash refusal
and analyzed-term diagnostics on fixtures. It also binds committed query and result digests, recalculates metrics
from recorded ranks and checks the report's claims against those artifacts. CI needs no external map.
The authoring method and question substance remain review items; structural tests cannot establish that a
question is natural or derived independently. The operator documentation test pins the reproduction command
and links. No production retrieval behavior is changed by this research evaluator.

The resident/float32 implementation landed while this comparison was being reviewed. The table and raw
observations above remain measurements of the earlier JSON implementation; they were not recomputed or
relabelled. The current comparison runner reads both index versions and counts metadata plus binary bytes
for version 2, recording the format and vector checksum. A new run therefore measures the current runtime.
The pre-integration implementation is retained at commit `c8d387a` for historical reproduction.

## CPU cross-encoder reranking: predeclared rule

NF-MV82KB59S8PV, declared before reranker measurements on 2026-10-15: reranking becomes the default
for briefs and the MCP server **only if absolute development MRR increases by at least 0.05 over the fused
order and complete warm resident query p95 is strictly below 2,000 ms on CPU**. If both models qualify,
choose the larger MRR, breaking an exact tie by lower p95. Otherwise keep reranking opt-in.

Compare `cross-encoder/ms-marco-MiniLM-L-6-v2` then `BAAI/bge-reranker-base`, each on the same 300 development
questions and e5 hybrid ranking. Rerank exactly the top 50 fused entries, using unprefixed query and the
existing title/directive/applies-when/tags text. Preserve the fused tail and stable ties; evaluate full rankings.
All 10,991 entries remain retrieval candidates. Do not read or run the frozen forty.

Timing will include query embedding, BM25, cosine scan, fusion, JSON-lines transport and cross-encoder scoring,
with models and the immutable map snapshot resident. One warm-up of the first development query per model
is excluded and reported separately; time every subsequent development query once in manifest order.
Use nearest-rank p50/p95. Report baseline and each reranker, cold startup separately, and shared-machine
contention as a limitation. No latency tuning or candidate-count changes after observing these results.

### Runtime validation before measurement

The first MiniLM warm-up returned NaNs, and direct CPU probes could terminate with SIGBUS. Parameters
were finite but their loaded storage addresses had offsets 2 or 6 modulo 64. Copying each parameter into
owned storage produced 64-byte-aligned addresses and finite, repeatable probe scores. The bundled adapter
therefore clones parameter storage once at load for both models, preserving dtype and weight values.
This is a CPU correctness fix, not a quality or latency tuning sweep. Aborted runs produced no reranker
quality results; the complete comparison below uses the corrected adapter throughout.
The adapter test checks local-only CPU construction, one model load, the storage copy and pair/scoring protocol.

The provider uses the official [Sentence Transformers CrossEncoder API](https://sbert.net/docs/package_reference/cross_encoder/model.html).
[rerank-environment.json](design-map-dev/rerank-environment.json) records dependency versions, cached model
revisions, thread settings and CPU dtype. No model weights, entry text or absolute home paths are committed.


### Cross-encoder results and adoption

Adopted reranker: **cross-encoder/ms-marco-MiniLM-L-6-v2**. This follows the rule above, not a changed
threshold. MiniLM gains **0.1307 absolute MRR** with **1.236 s p95**, satisfying both gates. BGE gains
**0.1272 MRR** but its **2.992 s p95** fails the strict two-second latency gate.

| Retriever / cross-encoder | Hit@1 | Hit@5 | Hit@10 | MRR | Query p50 (s) | Query p95 (s) |
|---|---:|---:|---:|---:|---:|---:|
| Fused e5 baseline | 0.2233 | 0.3833 | 0.5000 | 0.3159 | 0.134 | 0.285 |
| cross-encoder/ms-marco-MiniLM-L-6-v2 | 0.3467 | 0.5767 | 0.6300 | 0.4466 | 0.749 | 1.236 |
| BAAI/bge-reranker-base | 0.3367 | 0.5600 | 0.6467 | 0.4430 | 1.495 | 2.992 |

MiniLM puts 104 targets first and 189 in the top ten, versus 67 and 150 for fusion alone. BGE puts 101 first
and 194 in the top ten. All 300 questions remain in each denominator; candidates below 50 retain their fused
ranks, and MRR includes ranks beyond ten. These are paired development comparisons on the same manifest
and map, not generalization estimates, answer-quality scores or multi-relevance recall. No frozen-forty data
was used. The initial parameter-storage failure yielded no reranker quality observations.

Individual ranks, domain scores, top tens and all 300 timing observations per row are retained in
[fusion](design-map-dev/rerank-fused.json), [MiniLM](design-map-dev/rerank-ms-marco-MiniLM-L-6-v2.json)
and [BGE](design-map-dev/rerank-bge-reranker-base.json). Source digests identify the measured implementation;
These digests capture the pre-integration sources. Later integration reuses the scorer, top-50 inputs,
ordering and resident command transport; the confined deployment validation below records its own sources.

### Latency scope and limitations

The timed query starts immediately before resident search and ends after reranking returns. It includes
query embedding, lexical/vector search, fusion, cross-encoder inference and both JSON-lines round trips.
Snapshot reading/validation, initial model loading, client framing and output rendering are excluded.
Full rankings are retained for evaluation; ordinary callers can request fewer results.
The models run sequentially in table order, on an Apple M1 Pro with 16 GiB RAM and shared CPU load.
Other agent sessions and targeted tests ran during measurement. Timings are operational observations,
not isolated hardware benchmarks, confidence intervals or a sub-two-second service guarantee.
No candidate-count, thread, tokenizer-length, precision or model-quality tuning followed these observations.

Excluded first-query warm-up observations (one each, not percentiles):

| Runtime | Warm-up (s) |
|---|---:|
| Fused e5 baseline | 4.857 |
| cross-encoder/ms-marco-MiniLM-L-6-v2 | 8.874 |
| BAAI/bge-reranker-base | 13.642 |

The baseline warm-up loads e5. Each subsequent warm-up reuses that e5 process and loads the named
cross-encoder, including its parameter storage copy. A complete cold CLI has a different cost:
[a one-shot MiniLM smoke check](design-map-dev/rerank-cli-smoke.json) took **17.779 s** for development
query d001 and returned exactly the resident experiment's top ten. It includes fresh process/model startup
and map loading. It is one sample, not a CLI p50 or p95; that startup cost is separate from the warm gate.

### Confined deployment validation

After integrating NF-MV84M45MC0VH, a second MiniLM-only development pass used the actual production
`createMapSearcher({providerPolicy: 'confined', rerank: true})` path. Both bundled adapters ran under
macOS Seatbelt with prepared local model paths, clean environments, and `OMP_NUM_THREADS=1` /
`OPENBLAS_NUM_THREADS=1`, as required by the runtime policy. This validates the deployment environment;
it does not replace the original two-model comparison or tune its adoption rule.

| Runtime | Hit@1 | Hit@5 | Hit@10 | MRR | p50 (s) | p95 (s) |
|---|---:|---:|---:|---:|---:|---:|
| Confined MiniLM | 0.3467 | 0.5767 | 0.6300 | 0.4466 | 0.494 | 0.724 |

All 300 target ranks and top-ten code lists exactly match the original MiniLM pass. The same +0.05 MRR
and under-two-second warm p95 gate still passes. A single excluded cold first query was 15.399 s, including
both model loads. [The deployment artifact](design-map-dev/rerank-confined-MiniLM.json) records every
rank, timing sample, source digest and index identity. This final-policy pass ran alongside the affected local tests;
other sessions could also use the shared machine. The timing difference is not an isolated causal
thread-count benchmark. No candidate, weight, precision or tokenizer settings were changed.

Reproduce with an operator-prepared manifest as documented in [the runtime setup](../DESIGN-MAP.md#local-mcp-server):

```sh
ORBIT_DESIGN_MAP_RUNTIME="$RUNTIME_MANIFEST" node docs/research/design-map-dev/compare-rerankers.mjs --confined "$MAP_DIR" "$RESULTS_DIR"
```

The runner rejects any manifest selecting another model or candidate count, as well as all fallbacks.
The temporary local manifest and machine-specific asset paths are not committed.

### Reproduction and rollout

From the repository root, with the cached e5 map and offline provider environment:

```sh
node docs/research/design-map-dev/compare-rerankers.mjs "$MAP_DIR" "$EMBED_COMMAND" "$RERANK_COMMAND" "$RESULTS_DIR"
```

Use the same trusted `EMBED_COMMAND` string that created the map's command hash. `RERANK_COMMAND` names
the cached Python environment and `ops/design_map_rerank.py`; quote executable/script paths containing spaces.
The runner uses the development evaluator's `validate` and `evaluate`, production resident retrieval and
production scoring. It reads the live map without writing indexes or entry files, refuses fallback or scorer
errors, validates the held-out split, and records map/query/index/vector/source identities. The frozen evaluator
is never imported or run. CI recalculates artifact metrics and timings without loading external models.

MCP search enables MiniLM by default when its prepared assets are present in the trusted runtime manifest
(see [confinement setup](../DESIGN-MAP.md#local-mcp-server)), and keeps it resident alongside the embedder;
its lifetime ends with the server. A scorer failure warns once and keeps fused search available. Briefs
advertise `orbit design-map search --hybrid --rerank <terms>` when their embedding metadata is current.
They remain metadata-only at generation time: static domain directives are unchanged and no model starts
at dispatch. Plain CLI search remains lexical, and explicit `--hybrid` remains fusion-only until `--rerank`
is requested. The repository's own scorer command uses its existing offline Python environment.

## Per-leg instrument (2026-10-23)

EN-MVIX27KK7JXB adds an explicit `--legs` mode to the same evaluator. It measures BM25 alone,
dense cosine alone, equal-weight RRF (k=60), and that fused list with MiniLM reranking its first 50 entries.
All four stages use the same 300 questions and the frozen 10,991-entry map above; held-out entries remain
eligible distractors. The live map has since changed, so reproduction requires the **frozen map and its e5
index**, not whichever map is currently configured. This run does not evaluate the forty held-out questions.

| Retrieval stage | Hit@10 | MRR |
|---|---:|---:|
| BM25 alone | 0.2800 | 0.1799 |
| Dense e5 alone | 0.6000 | 0.3853 |
| Fused | 0.5000 | 0.3159 |
| Fused + MiniLM | 0.6300 | 0.4466 |
| Best-of-legs oracle | 0.6467 | 0.4275 |

That is 84, 180, 150, 189 and 194 hits respectively. Fusion loses 30 hits **net** relative to dense alone;
the standalone legs together hit 44 more queries than the fused top ten. BM25 adds 14 hits beyond dense's
180. These paired figures justify measuring fusion weights and lexical coverage; they do not by themselves
select a new configuration. MiniLM's MRR exceeds the best-of-legs MRR because it can promote candidates
above their rank in either standalone leg.

| Pre-rerank fused depth | Target count | Known-item recall |
|---|---:|---:|
| recall@50 | 231/300 | 0.7700 |
| recall@100 | 255/300 | 0.8500 |
| recall@200 | 270/300 | 0.9000 |

The current 50-entry window excludes 69 targets. Increasing the window to 100 admits 24 more targets;
200 admits another 15. Those are opportunities for reranking, not predicted top-ten gains. The reranker
experiment should weigh that headroom against measured latency before choosing a wider window.

The **best-of-legs oracle** picks the better nonmissing BM25/dense target rank separately for each question.
Its hit@10 counts a question when either standalone leg hits within ten. Its MRR is the mean of the larger
of the two reciprocal ranks, with a missing target contributing zero. This is a ceiling for choosing between
the two standalone orders, not a ceiling on learned fusion or reranking: those can put a target above either
original rank. It is not an ideal reordering of the union of candidates.

The ladder uses the **pre-rerank fused order**. With one labelled target per query, `recall@50`, `recall@100`
and `recall@200` are the fraction of queries whose known target appears within that depth. They are
known-item recall, not recall over all relevant entries. Null ranks stay in the denominator, and MRR retains
reciprocal-rank credit below rank 200. Reranking changes only the first 50 positions; a target outside that
window cannot enter the reranked top ten.

[results-legs.json](design-map-dev/results-legs.json) records each stage's exact target rank, returned count
and top ten, plus the fused top 200. These are bounded ranking evidence, not full candidate permutations:
MRR is recomputed from the exact target ranks, and the recall ladder independently from the fused code lists.
The artifact pins map, query, index, vector and implementation digests. The test recomputes every reported
aggregate and the oracle rule, and checks that BM25, fused and MiniLM target ranks and top tens reproduce
their earlier committed runs. This is a quality measurement, with offline CPU providers and one thread per
provider; it makes no new latency or confinement claim.

Reproduce from the repository root using the trusted command that created the frozen embedding index:

```sh
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 node docs/research/design-map-dev/evaluate.mjs "$FROZEN_MAP_DIR" \
  --legs --embed-command "$EMBED_COMMAND" --rerank-command "$RERANK_COMMAND" > results-legs.json
node --test tests/design-map-dev.test.mjs
```

`--rerank-model MODEL` and `--rerank-k K` select an experimental reranker/window; defaults are
`cross-encoder/ms-marco-MiniLM-L-6-v2` and 50. The dense model and query/passage prefixes come from the
validated index. Providers are resident for this run and closed when it ends. A missing/stale index, changed
embedding command or provider failure stops the run without a partial JSON report; no fallback is labelled
a complete four-stage result. The existing BM25 and `--hybrid` modes retain their original output contracts.

Each follow-up experiment has a specific comparison here:

| Experiment | Stage expected to move | Other figures to inspect |
|---|---|---|
| RS-MVIX27PJWTAO: richer and per-field embedding text | Dense-only hit@10/MRR | Oracle, fused quality and recall ladder; BM25 is the control |
| RS-MVIX27UPZMT1: lexical fields and phrase handling | BM25-only hit@10/MRR | Oracle, fused quality and recall ladder; dense is the control |
| RS-MVIX280KQR8R: filtering, fusion weights and cutoff | Fused quality and recall ladder; reranked output for cutoff | Standalone legs stay fixed for the weight sweep; a domain filter changes candidate eligibility and needs paired filtered controls |
| RS-MVIX286BB6JA: reranker text/models and window | Fused + rerank hit@10/MRR | Both standalone legs and the pre-rerank fused ladder are controls; inspect recall headroom before enlarging the window |

## Growth-tolerant evaluation: first served-map runs (2026-10-23)

`orbit design-map eval` now scores judgments by query, code and the SHA-256 of the judged entry's complete
Markdown bytes. The frozen evaluator's hash guards and the published 0.6300 remain intact. For this first run,
[growth-judgments.json](design-map-dev/growth-judgments.json) converts the existing 300 development questions,
target codes and `source_sha256` values verbatim into the new format, using the development IDs as `query_id`.
It does **not** re-label changed entries, replace their hashes with today's hashes, or use the exhausted forty.
These are the original session-model-authored development questions, not a fresh human-written set or a
new generalization estimate.

Three read-only runs used resident e5 fusion and MiniLM reranking of the top 50, with full rankings for MRR.
The pre-batch-4 and immediate post-batch-4 maps were the saved swap snapshots; today's served map includes
subsequent faithfulness changes and drops. No index rebuild, entry edit, provider distillation, parameter
search or query tuning occurred during these measurements.

| Snapshot | Map hash prefix | Entries | Queries | Hit@10 | MRR | Changed judgments | Missing targets |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pre-batch 4 | fa05ef33 | 13,059 | 300 | 0.6267 (188/300) | 0.4425 | 113 | 0 |
| Immediately post-batch 4 | 9654ffee | 17,083 | 300 | 0.5933 (178/300) | 0.4178 | 113 | 0 |
| Currently served | 23718074 | 17,072 | 300 | 0.5933 (178/300) | 0.4127 | 242 | 1 |

The complete hashes, original/pooled metrics, drift lists and per-query ranks/top tens are retained in
[pre-batch 4](design-map-dev/growth-pre-batch4.json),
[post-batch 4](design-map-dev/growth-post-batch4.json) and
[served](design-map-dev/growth-served.json). The missing served target is
`JCAP-S010-VERIFY_EXECUTOR_ACTUALLY_VIRTUAL`; its question remains in the denominator as a miss. Changed
targets also remain in scoring, with both judged and current hashes in the reports. No pooled labels have
been appended yet, so the two reported figures agree in each artifact.

With the original labels, batch 4 reduced hit@10 by 0.0333 (ten net targets) and MRR by 0.0247. The old
20-query spot check did not reveal that wider decline. This is a decline in retrieval of the original known
targets, not proof that the new answers are worse: entries newly relevant to these questions remain
unjudged, and many original targets have changed. Pooling and independent re-judging are the next step
before interpreting this as answer-quality loss or tuning the retriever. The further served-map MRR change
cannot be attributed to batch 4 alone because subsequent content changes are now visible in the counts.

To reproduce, use the retained snapshots and the repository's configured offline providers
(`intfloat/e5-base-v2`, `cross-encoder/ms-marco-MiniLM-L-6-v2`, rerank k=50):

```sh
QUERIES=docs/research/design-map-dev/growth-judgments.json
orbit design-map eval --dir "$PRE_BATCH4_MAP" --queries "$QUERIES" --hybrid --rerank --json
orbit design-map eval --dir "$POST_BATCH4_MAP" --queries "$QUERIES" --hybrid --rerank --json
orbit design-map eval --dir "$SERVED_MAP" --queries "$QUERIES" --hybrid --rerank --json
# Collect current-hash candidates before independent judging:
orbit design-map eval --dir "$SERVED_MAP" --queries "$QUERIES" --hybrid --rerank --pool pool.json
```

The runs set `HF_HUB_OFFLINE=1`, `TRANSFORMERS_OFFLINE=1`, `OMP_NUM_THREADS=1` and
`OPENBLAS_NUM_THREADS=1`. Retrieval fallbacks are rejected. These are quality measurements; no latency
claim is made. Earlier batches have no `eval_queries`; generating them after the fact would not establish
a held-back set. New distill turns now emit the pair, and future batch reports can score the second query
with `--known-item --batch <codes>`, keeping that easier synthetic set separate from these development labels.
