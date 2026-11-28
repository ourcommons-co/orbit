# Design-map reranker inputs and alternatives

RS-MVIX286BB6JA. Protocol registered on 2026-10-24 before measurements.
This comparison now decides the **local fallback configuration**. Since T-MVTDP8C3CBRK (#908,
2026-10-29), Orbit's own hybrid reranked design-map searches use Jev 1.14 through OpenRouter at window 50; the local
cross-encoder supplies the fallback when the key, provider or time budget fails
([implementation](../../ops/design_map.mjs), [operator documentation](../DESIGN-MAP.md#jev-reranking)).
The historical `current-*` arm names below refer to MiniLM-L-6-v2, not Jev.
Research only; production retrieval and default configuration remain unchanged.

**2026-10-30 final continuation:** the approved self-contained scratch copy loaded under confinement
and completed all 298 BGE queries. BGE reached hit@10 **0.6443**, MRR **0.4932** and warm p95
**11,972.15 ms**. **No configuration qualifies** under the registered quality/latency rule.
See [the completed four-arm comparison](#self-contained-scratch-continuation). Earlier pending/routed
verdicts below describe the preserved interrupted attempts. All historical rankings, completed controls,
registrations and registered runtime assets remain unchanged; no default or held-out evaluation changed.

## Pre-registered

Use the unchanged [300 dev questions](design-map-dev/queries.json) and original 10,991-entry map
`c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`.
Validate source bytes, targets and the split with the existing evaluator. Reuse original E5 vectors,
current BM25, equal-weight RRF(k=60), no domain filter and no cutoff. Do not combine units 6–8's
candidates. Never run or tune on the forty-question held-out benchmark, including its once-only
unit 8 confirmation. Hash original entries, map metadata, lexical/embedding indexes and vectors
before and after; require equality. Read the configured command identities and the existing trusted
runtime manifest. Use its existing OS-confined, offline, one-thread CPU children; write no registered
runtime, prepared model, client, corpus or index assets. Runtime refusals are recorded exactly and routed ops.

Report fused recall@50/100/200 first. Compare the same fused top-50 candidates, retaining the
unchanged fused tail for full-rank MRR. A deeper window could expose additional targets but is
not measured here: this isolates text/model choices on the task's specified top 50.

| Arm | Model | Candidate passage |
|---|---|---|
| none | none | Fused order, no scoring |
| current-stub | cross-encoder/ms-marco-MiniLM-L-6-v2 | Production embedded stub: title, directive, applies_when, tags and existing project-detail text |
| current-full | cross-encoder/ms-marco-MiniLM-L-6-v2 | title + directive + problem + applies_when + does_not_apply_when |
| bge-full | BAAI/bge-reranker-v2-m3 | Same five-field passage, only if a task-approved prepared source exists |

Join the five full-input fields with newlines, preserving their order and empty slots, without tags,
field labels, citations or other fields. This is the task's specified richer input, not every entry field.
The current configured reranker **already is MiniLM-L-6-v2**; its named model alternative is the same
model, not an independent arm. Use production stub requests and scoring/sort semantics; tie scores
preserve fused order. Commit full scored windows, top tens and target ranks including the unscored tail.

Run arms serially in table order, all 300 questions in manifest order. Start resident confined E5
and MiniLM children; warm each arm once on the first query and discard that sample. Measure complete
warm retrieval from before query encoding through BM25, dense search, full fusion and optional
reranking. Do not cache query vectors across arms. Also retain first-stage and reranker component
timings. Report nearest-rank p50/p95 and every sample; exclude index/model startup and separately
record warmup time. This is warm confined retrieval, not cold CLI or MCP request latency. Record CPU,
OS, Node, one-thread settings, runtime identity and model/configuration hashes.

**Decision rule:** adopt the cheapest configuration within 0.02 MRR of the best, with p95 strictly
under 2,000 ms. Here cheapest means lowest measured warm end-to-end p95 on the same resident CPU;
break ties by no reranker, stub, then full input. The best MRR is over all requested available arms,
including arms failing latency; a latency gate must not silently redefine best quality. Any choice is
a research candidate for a separate production change. If any requested model is unmeasured, final
selection remains **pending**; report only a provisional choice among measured arms. Do not treat an
unavailable model as zero quality or substitute bge-reranker-base for v2-m3.

At registration on 2026-10-24, the task named no self-contained v2-m3 folder and approved no download.
That original source restriction caused the partial run. The operator's 2026-10-29 decision supersedes
only that restriction: a documented scratch-only download into the local Hugging Face Hub cache is
approved, outside the repository, with revision, file sizes and hashes recorded. The registered prepared
runtime stays unchanged. All arms, frozen inputs and the decision rule above still hold; no default
configuration changes follow from the result alone.

Reproduction from the repository root, with the original frozen map, commands from
`orbit config get designMap`, and the existing registered manifest (all inputs read-only):

```sh
node docs/research/design-map-dev/compare-rerank-inputs.mjs \
  "$FROZEN_MAP_DIR" "$EMBED_COMMAND" "$RERANK_COMMAND" "$RUNTIME_MANIFEST" \
  .orbit/rerank/measurement > docs/research/design-map-dev/results-rerank-inputs.json
node --test tests/design-map-dev.test.mjs
```

The scratch directory must be fresh and inside the worktree; all temporary confinement directories
are placed under it. This is the **original three-arm runner**, preserved with its measured source
digest. It does not download or run BGE and its historical unavailability message describes the
2026-10-24 restriction. Completing the experiment requires a separate four-arm runner once the frozen
inputs are restored; preserve the original artifact because the Jev study hashes it as an input.

## Results

Historical results on the original map, retained as the record of the incomplete 2026-10-24 experiment.
See the separate current-map results below for this task’s renewed comparison and decision.

Measured 2026-10-24T09:26:11.715Z–2026-10-24T09:30:40.261Z, after protocol/test commit `ac669a3`.
The [artifact](design-map-dev/results-rerank-inputs.json) contains all 900 query-arm rows,
identical top-50 candidate lists, all scored windows, full target ranks, timings, model-file hashes
and runtime/source identities. The original run stopped at the unavailable BGE source. The source is
now downloaded, but the task remains open and **routed ops** for the missing frozen map and vectors.
AC1 is not marked complete.

### First-stage recall before model choice

| Fused depth | Targets | Known-target recall |
|---|---:|---:|
| recall@50 | 231/300 | 0.7700 |
| recall@100 | 255/300 | 0.8500 |
| recall@200 | 270/300 | 0.9000 |

The top-50 window excludes 69 targets. A depth of 100 admits 24 more, and 200 another 15;
those are recall opportunities, not predicted top-ten gains. Consider the window before buying a
larger model, but these measurements keep the specified 50 candidates fixed. Every first-stage
rank/count/top-ten and candidate list reproduces the prior per-leg evidence across all three arms.
No unit 6–8 candidate settings were combined with this comparison. These figures use
[EN-MVIX27KK7JXB's per-leg evidence](design-map-dev/results-legs.json).

### Available input and no-reranker controls

All latency values are warm end-to-end milliseconds through the existing confined providers.

| Arm | Hit@10 | MRR | p50 ms | p95 ms |
|---|---:|---:|---:|---:|
| none | 0.5000 | 0.3159 | 47.68 | 52.42 |
| current-stub | 0.6300 | 0.4466 | 350.22 | 400.05 |
| current-full | 0.6600 | 0.4643 | 425.98 | 517.15 |

The current stub and named MiniLM-L-6-v2 alternative are the same model. Stub top tens reproduce
the earlier MiniLM evidence. Five-field input adds nine hits net (198 versus 189), recovering
11 stub misses while losing 2 stub hits, and raises MRR by 0.0177.
Its p95 rises from 400.05 to 517.15 ms. The no-reranker control is
fastest but falls outside the 0.02 MRR margin. These are single-target development labels, not
complete relevance judgments or an unbiased held-out estimate.

Provisional measured choice: **current-stub**. Both MiniLM text arms meet the latency
gate, and the stub remains within 0.02 MRR of the best measured arm while costing less under the
registered p95 definition. The five-field arm has the highest measured quality. This is exactly the
predeclared quality/cost tradeoff; no post-hoc threshold or production change follows.

### Unmeasured model and incomplete decision

| Requested model | Hit@10 | MRR | p95 | Status |
|---|---|---|---|---|
| BAAI/bge-reranker-v2-m3 | unmeasured | unmeasured | unmeasured | Source verified; frozen inputs unavailable |

Final selection: **pending**. The older bge-reranker-base experiment is a different model and supplies
no v2-m3 measurement. No failure score is invented. The 2026-10-30 prerequisite inventory found the
following input gap before launching any provider:

| Input | Required | Available |
|---|---|---|
| Entry count | 10,991 | 17,072 |
| Map SHA-256 | `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c` | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` |
| Original codes absent | 0 | 20 |
| Frozen top-50 windows affected | 0 | 19/300 |

The live map, dated backup and transfer archive have the expanded map identity. Other discovered
temporary maps are small test fixtures. Selecting only the original codes from the live map yields
10,971 entries, not the original corpus. Substituting current passages, dropping affected queries or
combining old first-stage timings with new BGE timings would change the registered experiment.

The [availability artifact](design-map-dev/rerank-inputs-availability.json) records the missing codes,
affected query IDs/candidates, available vector hash, model inventory and unchanged registered runtime
hashes. The [offline inspector](design-map-dev/inspect-rerank-inputs.mjs) uses the existing evaluator's
frozen-map validation; this inspection returns `map hash mismatch` and exits 1. This is a missing-input
result, not a sandbox/runtime refusal. No model inference or held-out evaluation was attempted.

To unblock AC1, restore the original map, its split metadata and its original E5 vectors, whose SHA-256
is `446be300e31f986fed5fba0de886dec2394c89b9ff95d31f8f5b686ddb5520cd`. All original index/metadata
hashes remain in `results-rerank-inputs.json` under `inputs_before`. Then extend the research harness
to run all four arms serially on those inputs using the approved cached BGE snapshot and the existing
confined interpreter. Retain the registered rule and controls; do not revisit the exposed held-out RRF
confirmation. The task stays open with its ops route until that comparison is measured.

### Approved BGE cache source

Downloaded on 2026-10-30 (local date) using the registered interpreter's existing `huggingface_hub`.
The source is [BAAI/bge-reranker-v2-m3, revision
953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e](https://huggingface.co/BAAI/bge-reranker-v2-m3/tree/953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e).
Only the six files below were requested into the local Hub cache, outside the repository. No packages
were installed, no prepared model directory or manifest was changed, and no production default was
changed. The weight size and SHA-256 match the pinned revision's Hub LFS metadata. This establishes
source availability; it does not establish confined loading, quality or latency.

| File | Bytes | SHA-256 |
|---|---:|---|
| config.json | 795 | `13dcd6c31d9fec9d1d8e158702072f62d7fa7d312a64b9fe057bec9a08cfe41a` |
| model.safetensors | 2271071852 | `d9e3e081faff1eefb84019509b2f5558fd74c1a05a2c7db22f74174fcedb5286` |
| sentencepiece.bpe.model | 5069051 | `cfc8146abe2a0488e9e2a0c56de7952f7c11ab059eca145a0a727afce0db2865` |
| special_tokens_map.json | 964 | `8c785abebea9ae3257b61681b4e6fd8365ceafde980c21970d001e834cf10835` |
| tokenizer.json | 17098273 | `69564b696052886ed0ac63fa393e928384e0f8caada38c1f4864a9bfbf379c15` |
| tokenizer_config.json | 1173 | `7e4c1cc848840aeccdd763458c18dd525eb0f795c992e00ebe9c28554e7db2d4` |

Reproduce the approved download with `RUNTIME_PYTHON` set to `python` from the existing registered
runtime manifest (this does not authorize downloads for other tasks):

```sh
"$RUNTIME_PYTHON" -I -B - <<'PY'
from huggingface_hub import snapshot_download
print(snapshot_download(
    'BAAI/bge-reranker-v2-m3',
    revision='953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e',
    allow_patterns=['config.json', 'model.safetensors', 'sentencepiece.bpe.model',
                    'special_tokens_map.json', 'tokenizer.json', 'tokenizer_config.json'],
    token=False))
PY
```

Set `BGE_SNAPSHOT_DIR` to the printed directory and inspect a candidate map without querying it:

```sh
node docs/research/design-map-dev/inspect-rerank-inputs.mjs \
  "$CANDIDATE_MAP_DIR" "$RUNTIME_MANIFEST" "$BGE_SNAPSHOT_DIR" \
  > .orbit/rerank/availability.json
```

The recorded run exited 1 because the available map did not match; the JSON inventory is still emitted.
Exit 0 establishes matching frozen entry/split/vector prerequisites, not a completed measurement.

### Verification and limits

Original entry, map metadata, lexical-index, embedding-index and vector hashes are identical before
and after. Both resident children close at exit; their private writable homes are created under the ignored
unit scratch and removed on close. The configured live map, runtime manifest, prepared models, client registrations and
production retrieval receive no writes. No held-out query was evaluated. The 2026-10-24 run installed
no model; the 2026-10-30 follow-up downloaded only the approved external cache source.

Tests independently recompute each arm's hit@10/MRR, recall ladder, score-sorted windows, tail ranks,
nearest-rank percentiles and provisional decision from committed evidence. Hand-derived fixtures pin
the five-field input, exact production stub, score ties/tail, inclusive 0.02 margin and strict 2 s gate.
Runtime code and policy hashes bind the recorded launch to OS confinement, with no fallback path.

The run used Apple M1 Pro, darwin 25.3.0,
Node v26.3.0, one CPU thread per provider. Timings include query embedding and
retrieval/scoring, exclude startup/index construction and are one warm serial pass on this machine.
They do not establish cold process latency, MCP overhead, another machine's performance or BGE's
cost/quality. All original corpus and development identities remain unchanged.

## Pre-registered (2026-10-30, current map)

This is a new registration authorized at Juncture 3, committed before any current-map arm runs.
It supersedes the missing-input route for this task, not the historical registration or rankings above.
The historical artifact remains SHA-256
`5efb01480839b9b9333532615ca8020ad1847b8e16353612e1252a5fb49ff14f`.
This experiment decides a research candidate for the **local fallback configuration** used when Jev 1.14
fails; it does not compare Jev and changes no production default.

**Inputs and split.** Use all 17,072 current live entries, SHA-256
`92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12`, and their current E5 vectors,
SHA-256 `01d5af14574637e10cae7615c984845d59de5f149b238a613efaf94996836cc4`.
The current map's 1,707 held-out codes hash to
`743f6d2d6686313212e035ec75e31e194a53f5b24991a1b372685904d5785adb`
(SHA-256 of the JSON-encoded sorted code list). None is a development target or queried.
Use the original development questions in their original order, excluding **d084** (target absent)
and **d117** (now held out), determined from map membership before retrieval. Do not replace, relabel
or rewrite questions. The resulting **298-question** [manifest](design-map-dev/rerank-inputs-current-queries.json)
has SHA-256 `6ef8cae44df5ee52e24909a241f5431403f0c9507ff1459dd45a79bfe60a6ad5`.
It pins current target source hashes and both exclusions. This is a reused development cohort on a
changed corpus, not a fresh held-out estimate or a directly comparable 300-question historical result.
The forty-question held-out benchmark and the later logged-query sets are not run or tuned on.

The [registration inventory](design-map-dev/rerank-inputs-current-registration.json) pins all map/index
hashes, per-file model sizes/hashes and runtime manifest SHA-256
`ddc679f253dc4004cc6c7c2c8801665f52b6f4676cd393b2c9b2d3e041a71e1c`.
Model weights read before any arm runs:

| Model | Weight bytes | Weight SHA-256 |
|---|---:|---|
| intfloat/e5-base-v2 | 437951328 | `35a9ed61a4cf55d550126245be8af85bde3eb99b0d9837136acfae4db90b4d32` |
| cross-encoder/ms-marco-MiniLM-L-6-v2 | 90866412 | `a6e1fd85181a93a58bc33f65700f2ba34da3af2667f85cc57bcdf0f9f0092200` |
| BAAI/bge-reranker-v2-m3 | 2271071852 | `d9e3e081faff1eefb84019509b2f5558fd74c1a05a2c7db22f74174fcedb5286` |

The combined model inventory hashes to
`9852179a13e4105d361dbd0ea27fa1abffd330ee9290295649799d1582bbd5cc`.
BGE uses only the approved six cached files at revision
`953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e`; their individual sizes/hashes appear above and in the inventory.
The registered interpreter, prepared E5/MiniLM files and runtime manifest remain unchanged.
The research runner grants the existing confinement launcher read-only access to that snapshot and its
six resolved cache files only, in memory. All provider writes stay in private worktree scratch homes;
network remains disabled. No installation, download, client registration or production configuration write.
Hash the map, indexes, registered manifest and all three models before and after; require equality.

**Recall, arms and metrics.** First report fused known-target recall@50/100/200, using the same
per-leg method as EN-MVIX27KK7JXB. The old recall ladder motivates measuring this anew, not reusing old
candidates. Consider the recall gain from widening before interpreting a model change; this experiment
keeps the specified fused top 50 fixed. Use current production BM25 and saved E5 vectors, equal-weight
RRF(k=60), full rankings, no domain filter or cutoff, and production deprecated-entry filtering.
Run serially in this order over the same 298 questions:

| Arm | Model | Passage |
|---|---|---|
| none | none | Fused order, no scoring |
| current-stub | cross-encoder/ms-marco-MiniLM-L-6-v2 | Unchanged production embedded stub |
| current-full | cross-encoder/ms-marco-MiniLM-L-6-v2 | title + directive + problem + applies_when + does_not_apply_when |
| bge-full | BAAI/bge-reranker-v2-m3 | Same five-field passage |

The named MiniLM-L-6 alternative and current fallback are the same model, so no duplicate arm is
invented. Reuse the original input builder: five fields joined with newlines, empty slots preserved,
without tags, labels, citations or other fields. Use the unchanged CPU CrossEncoder adapter's tokenizer,
truncation and scoring defaults, batch size 32, and one thread. Preserve fused order on score ties
and the entire unscored tail. For each arm commit every top-50 score, top ten and full target rank;
also commit fused top-200 candidates and passage hashes to verify all arms used identical windows.
Report hit@10, full-rank MRR, nearest-rank p50/p95 and every timing sample.

**Timing.** Use resident OS-confined providers. Warm each arm once on the first question and discard
that sample; record warmup separately. Time warm end-to-end retrieval from before E5 query encoding
through BM25, dense search, fusion and optional reranking. Recompute the query vector on every arm;
retain first-stage and reranker component timings. Exclude model/index startup. Close a scorer after
its arm, keep the embedder resident, and allow five minutes per provider request to measure a slow BGE
arm rather than mistake the 2 s adoption threshold for a measurement timeout. Record hardware, OS,
Node and one-thread settings. Do not run other local tests or model jobs during the measured pass.
Any provider/confinement refusal stops the experiment and is recorded and routed, without fallback.

**Decision rule:** adopt the cheapest configuration within 0.02 MRR of the best, with p95 strictly
under 2,000 ms. Cheapest means the lowest measured warm end-to-end p95 on the same resident CPU;
ties prefer none, then stub, then full input in table order. Best MRR includes every requested arm,
even an arm failing latency. If no arm meets both gates, select **none eligible**, not the no-reranker
arm by default. Incomplete measurements leave final selection pending. Selection is a research result
for a separate fallback change; no default is changed here.

## Results (2026-10-30, current map)

The protocol and input manifests were committed before inference at
`003cbf9ffaf19965f649344b9fa579febc942ff1`. The new
[artifact](design-map-dev/results-rerank-inputs-current.json) records the completed controls and the unmeasured BGE arm;
[runner](design-map-dev/compare-rerank-inputs-current.mjs) checks the committed protocol and manifests
before launching providers. These results use the 298 registered development questions, not the
original 300-question historical denominator.

### Recall before model choice

| Fused depth | Targets | Known-target recall |
|---|---:|---:|
| recall@50 | 210/298 | 0.7047 |
| recall@100 | 227/298 | 0.7617 |
| recall@200 | 260/298 | 0.8725 |

The specified top-50 window excludes 88 targets. Widening to 100 admits 17 more; widening to 200
admits another 33. This is first-stage opportunity, not a measured top-ten improvement, and these
results warrant considering window depth before a replacement model. The model comparison below
holds the window at 50; it does not measure the quality or latency of deeper reranking.

### Four-arm comparison

The following is the original interrupted attempt. The approved weights refetch and continuation
are recorded separately below; its three completed arms remain byte-identical.

Measured controls: 2026-10-30T00:11:27.124Z–2026-10-30T00:16:47.867Z. All latency values are warm
end-to-end milliseconds, excluding model/index startup and each arm's discarded warmup.

| Arm | Hit@10 | MRR | p50 ms | p95 ms |
|---|---:|---:|---:|---:|
| none | 0.4765 | 0.2921 | 73.06 | 90.54 |
| current-stub | 0.5940 | 0.4146 | 396.44 | 705.70 |
| current-full | 0.5906 | 0.4281 | 459.90 | 732.32 |

| Requested arm | Hit@10 | MRR | p95 | Status |
|---|---|---|---|---|
| bge-full (BAAI/bge-reranker-v2-m3) | unmeasured | unmeasured | unmeasured | Confined loader failed on first warmup request |

The current stub and named MiniLM-L-6-v2 alternative remain the same model. Five-field input raises
MRR by 0.0135 but loses one top-ten hit net (176 versus 177) and raises p95 by 26.62 ms. Both
MiniLM arms pass the latency gate. Provisional measured choice: **current-stub**, because it remains
within 0.02 MRR of the best measured arm and has the lower p95. The no-reranker control is faster
but falls outside the quality margin. This provisional result cannot decide the full comparison.

Current-map selection: **pending**. BGE is unmeasured, not assigned zero quality or a failed latency
score. Its first warmup request exited without scores; the resident provider's built-in restart also
failed. The loader diagnostic is preserved below with only the machine-local path normalized:

`Error no file named model.safetensors, or pytorch_model.bin, found in directory <approved BGE snapshot>.`

Preflight and offline postflight both read and hash the 2,271,071,852-byte weight file successfully.
That proves the approved cached bytes exist; it does not prove the confined loader can access them.
The cause is not established by this message alone. The protocol requires stopping on this failure.
No alternative launch, asset copy, permission expansion or manual retry was attempted after it.
RS-MVIX286BB6JA is **routed ops** for an approved loadable confined BGE source or runtime repair.
AC1 stays unset; there is no proposed task closure.

The runner had durably written all three completed arm files. The
[offline collector](design-map-dev/collect-rerank-inputs-current.mjs) assembled their 894 query-arm
rows and performed the postflight inventory without starting a provider. The artifact records
`complete: false`, `selected: null`, the missing arm, its normalized diagnostic and the raw diagnostic's
SHA-256. The diagnostic line is copied from the failed child's output into the ignored run scratch;
the collection timestamp is separate from the last completed arm's file timestamp. All map/index,
registered manifest and model inventories match before and after. The historical rankings are untouched.

The runtime was Apple M1 Pro (8 logical CPUs), darwin 25.6.0, Node v26.10.0, CPU inference with
one thread per provider. Each arm is one serial warm pass on a shared machine, not an isolated
latency distribution or cold CLI/MCP measurement. No other tests or model jobs were launched by
this session during measurement. These reused single-target development labels are incomplete
relevance judgments; the changed corpus, two excluded targets and runtime revisions prevent a
causal comparison to the historical figures. No held-out or logged-query evaluation occurred.


### Reproduction and checks

From this checkout, read the resolved commands using `./bin/orbit config get designMap` and set
`EMBED_COMMAND` and `RERANK_COMMAND` to those exact values. An initial preflight used command strings
from the installed checkout; its command identity did not match the index and it stopped before
launching any provider. Reading this checkout's defaults gives the canonical index/runtime identity;
no check, index or runtime policy was changed to make it pass.

Set `CURRENT_MAP_DIR`, `RUNTIME_MANIFEST` and `BGE_SNAPSHOT_DIR` to the inventoried read-only inputs.
The map, split and all asset bytes must still match the registration; a changed live map is refused.
Use a fresh scratch directory under the worktree:

```sh
node docs/research/design-map-dev/compare-rerank-inputs-current.mjs \
  "$CURRENT_MAP_DIR" "$EMBED_COMMAND" "$RERANK_COMMAND" "$RUNTIME_MANIFEST" \
  "$BGE_SNAPSHOT_DIR" .orbit/rerank/reproduction \
  003cbf9ffaf19965f649344b9fa579febc942ff1 \
  > .orbit/rerank/reproduction-results.json
node --test tests/design-map-dev.test.mjs tests/design-map.test.mjs
```

Tests recompute hit@10, full-rank MRR, all three recall depths, every score-sorted window, preserved
tail ranks, component and end-to-end percentiles, and the provisional decision from the committed rankings.
They check the historical artifact and registration hashes, unchanged input inventories, the fixed
298-question cohort and exclusions, and the report's figures. Text fixtures pin the production stub,
all five full-input fields, empty slots, and the top-50 limit. The registered rule's boundary fixtures
include a slow best-quality arm, the inclusive 0.02 margin and the strict 2 s gate.

### Approved weights refetch and BGE continuation

The operator's decision after #940 authorized fetching the weights and retrying the confined warmup,
then running only BGE. Before fetching, `model.safetensors` already existed and hashed to the
registered 2,271,071,852 bytes / `d9e3e081faff1eefb84019509b2f5558fd74c1a05a2c7db22f74174fcedb5286`.
It was already one of the six inventoried files; there is no seventh file to add. An explicit Hub
refetch of that exact file at revision `953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e` completed.
The [availability record](design-map-dev/rerank-inputs-availability.json)'s `weights_refetch` records
timestamps, all six sizes/hashes before and after, and the relative weight symlinks. Both inventories
are identical. The snapshot points to a repository-cache blob that itself points into the shared Hub
blob store; this extra symlink remained after the standard download. No cache files were manually
copied or relinked, and no runtime grants or defaults were changed.

The approved fetch used the registered interpreter and existing Hub library:

```sh
"$RUNTIME_PYTHON" -I -B - <<'PY'
from huggingface_hub import hf_hub_download
print(hf_hub_download(
    'BAAI/bge-reranker-v2-m3', filename='model.safetensors',
    revision='953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e',
    token=False, force_download=True))
PY
```

The [continuation runner](design-map-dev/resume-rerank-inputs-current.mjs) validates the committed
protocol, current map/split/vectors, model inventory and candidate passage hashes before launching
the existing confined E5 and BGE providers. It uses the same grants as the original runner and never
runs the control or MiniLM arms. Its [separate artifact](design-map-dev/results-rerank-inputs-bge-current.json)
pins the untouched 894-row control artifact by SHA-256
`2abd66caf4d412c7f9a4b42da424261dfea1d71bf7d4b6aafc3923a3f43f4c5d`.
The historical artifact and both pre-registration sections also remain unchanged.

With the same variables as above and a fresh scratch directory, the continuation command is:

```sh
node docs/research/design-map-dev/resume-rerank-inputs-current.mjs \
  "$CURRENT_MAP_DIR" "$EMBED_COMMAND" "$RERANK_COMMAND" "$RUNTIME_MANIFEST" \
  "$BGE_SNAPSHOT_DIR" .orbit/rerank/bge-continuation \
  003cbf9ffaf19965f649344b9fa579febc942ff1 \
  > .orbit/rerank/bge-continuation-results.json
```

Exit 0 means all 298 BGE rows completed; exit 1 with a failure artifact means the provider refused
and the experiment stopped. The runner records the diagnostic and postflight inventory, without
retrying manually or substituting another launch. The resident provider retains its existing one-restart
behavior. Tests recompute the result and decision across the preserved controls and the continuation,
or require an explicit pending selection when the continuation is incomplete.

Continuation attempt: 2026-10-30T01:37:10.163Z–2026-10-30T01:37:43.279Z. **Preflight passed**;
the map, split, vectors, registered runtime/model inventories, protocol and candidate passages matched.
The first BGE warmup and the resident provider's built-in restart failed with the same loader error.
No measured BGE query completed. The full diagnostic is retained below, with only machine-local
runtime/snapshot prefixes normalized; the artifact also records the raw diagnostic's SHA-256.

```text
embedding child exited: <registered runtime>/lib/python3.13/site-packages/joblib/_multiprocessing_helpers.py:44: UserWarning: [Errno 1] Operation not permitted.  joblib will operate in serial mode
  warnings.warn("%s.  joblib will operate in serial mode" % (e,))
W1030 01:37:29.872000 96843 torch/distributed/elastic/multiprocessing/redirects.py:35] NOTE: Redirects are currently not supported in MacOs.
The Transformer `cache_dir` argument is deprecated. Please pass `cache_dir` via `model_kwargs`, `processor_kwargs`, and/or `config_kwargs` instead.
local rerank failed (install sentence-transformers and cache the model first): Error no file named model.safetensors, or pytorch_model.bin, found in directory <approved BGE snapshot>.
```

**Postflight passed:** all map/index, manifest and model hashes still match preflight and registration.
The historical and completed current-map artifacts are unchanged. The refetch's unchanged cache
layout suggests a confined path-access problem, but this attempt does not establish its cause.
No alternative launch, cache relinking, grant expansion or manual retry followed the refusal.

Selection after refetch: **pending**. The three-arm provisional choice remains **current-stub**;
BGE has no quality or latency score. The pre-registered rule cannot choose across all four arms
until BGE is measured. RS-MVIX286BB6JA remains **routed ops**, requesting an approved loadable
confined source or runtime repair; another missing-weight download alone has now been tested and
was insufficient. AC1 stays unset and the task is not proposed for closure. No other local tests or
model jobs were launched by this session during the continuation attempt.

### Self-contained scratch continuation

After #948 the operator authorized a dereferenced copy of the already verified snapshot, outside
both the repository and registered runtime, and a scratch manifest whose sole change is the model
path. This supersedes the loading route above. It changes neither registration, model bytes,
questions, candidates, scoring nor the decision rule. No download was repeated.

The copy used `cp -RL`. All six files are regular files, with exactly the sizes and SHA-256 values
in the registered inventory; the copy has no extra files or symlinks. In particular, the weights
remain 2,271,071,852 bytes / `d9e3e081faff1eefb84019509b2f5558fd74c1a05a2c7db22f74174fcedb5286`
at BGE revision `953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e`. The scratch manifest SHA-256 is
`a2a1fc5e2635b8084c8523d3725efba7e4ba13b8f679e7209a21695a32a39aee`. Its only changed field is `rerank.path`; the original model label is
retained, while the research runner explicitly passes the verified BGE path to the scorer and
records the arm as BAAI/bge-reranker-v2-m3. E5 uses the registered manifest. No read-only runtime
grants are added, and no Hub cache directory is granted to the scorer. The existing launcher
confines it to the approved runtime and self-contained model, disables network access, and creates
private writable homes under the external scratch directory.

The [scratch runner](design-map-dev/resume-rerank-inputs-scratch.mjs) preserves the original runners
and their pinned source hashes. Its [artifact](design-map-dev/results-rerank-inputs-bge-scratch.json)
contains all 298 BGE rows and references the untouched 894-row control artifact by SHA-256
`2abd66caf4d412c7f9a4b42da424261dfea1d71bf7d4b6aafc3923a3f43f4c5d`. The earlier zero-row BGE failure
artifact is also retained unchanged. Preflight and postflight match every registered map/index,
split, model and manifest hash. The scratch files and manifest also match before and after. Every
query reproduces the controls' fused top-200 list and target rank before comparing reranker output;
the preflight pins both stub and five-field passage hashes for every candidate. No control arm,
held-out question or logged-query evaluation was rerun.

BGE measurement: 2026-10-30T02:25:57.121Z–2026-10-30T03:04:37.535Z, with one discarded warmup (21002.02 ms), one CPU thread,
and the same Apple M1 Pro / darwin 25.6.0 / Node v26.10.0 as the controls. No other local tests or
model jobs were launched by this session during the measured pass. The four-arm comparison combines
the original control timings with this later BGE pass on the same shared host; it is not an
interleaved or isolated latency experiment. As registered, the 298 reused known-target questions
support this development-set fallback decision, not an independent relevance or held-out estimate.

The recall ladder remains **210/298 (0.7047) at 50, 227/298 (0.7617) at 100, and 260/298 (0.8725)
at 200**. The 88 targets excluded at depth 50 cannot be recovered by changing the reranker.
Consider a deeper first-stage window separately before another model change; none is changed here.

| Arm | Hit@10 | MRR | p50 ms | p95 ms |
|---|---:|---:|---:|---:|
| none | 0.4765 | 0.2921 | 73.06 | 90.54 |
| current-stub | 0.5940 | 0.4146 | 396.44 | 705.70 |
| current-full | 0.5906 | 0.4281 | 459.90 | 732.32 |
| bge-full | 0.6443 | 0.4932 | 7386.26 | 11972.15 |

Final current-map selection: **none eligible**. BGE has the best MRR, 0.4932, so the quality floor
is 0.4732. Its p95 of 11,972.15 ms fails the strict 2,000 ms gate. All three faster arms pass latency
but miss the quality floor: even five-field MiniLM is 0.0651 MRR below BGE. The earlier provisional
`current-stub` choice is therefore superseded, not adopted. `complete: true, selected: null` in the
artifact means no eligible configuration, not an unfinished measurement.

BGE hits 192/298 targets in the top ten, compared with 177 for MiniLM stub, 176 for MiniLM full and
142 without reranking. Five-field MiniLM raises MRR by 0.0135 over its stub but loses one top-ten hit;
this cohort does not show a uniform text-input improvement. BGE's first-stage p95 is 183.07 ms and
reranker p95 is 11,786.69 ms, so reranking dominates its measured cost. These component percentiles
are computed separately and are not added to obtain end-to-end p95.

The registered comparison is complete and supports no fallback replacement under its rule. The
registered runtime and production defaults stay unchanged. AC1 is satisfied; task closure remains
conditional on final-head CI. This result does not license a deeper window, a different quality
margin or a production change.

Reproduce only this remaining arm with a fresh external scratch root. Set `BGE_SNAPSHOT_DIR` to
the approved cached revision, and `RUNTIME_MANIFEST`, `CURRENT_MAP_DIR`, `EMBED_COMMAND` and
`RERANK_COMMAND` as in the current-map reproduction above. The copy and manifest are the only new
assets; the runner refuses changed registered inputs or any additional manifest edit:

```sh
BGE_REVISION=953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e
SCRATCH_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/orbit-bge.XXXXXX")
SCRATCH_ROOT=$(cd "$SCRATCH_ROOT" && pwd -P)
cp -RL "$BGE_SNAPSHOT_DIR" "$SCRATCH_ROOT/$BGE_REVISION"
python3 - "$RUNTIME_MANIFEST" "$SCRATCH_ROOT/runtime.json" "$SCRATCH_ROOT/$BGE_REVISION" <<'PY'
import json, sys
with open(sys.argv[1]) as source:
    manifest = json.load(source)
manifest['rerank']['path'] = sys.argv[3]
with open(sys.argv[2], 'x') as destination:
    json.dump(manifest, destination, indent=2)
    destination.write('\n')
PY
node docs/research/design-map-dev/resume-rerank-inputs-scratch.mjs \
  "$CURRENT_MAP_DIR" "$EMBED_COMMAND" "$RERANK_COMMAND" "$RUNTIME_MANIFEST" \
  "$SCRATCH_ROOT/$BGE_REVISION" "$SCRATCH_ROOT/measurement" \
  003cbf9ffaf19965f649344b9fa579febc942ff1 "$SCRATCH_ROOT/runtime.json" \
  > "$SCRATCH_ROOT/results.json"
```

Exit 0 means all BGE rows and postflight completed. A provider refusal produces an incomplete
artifact and stops without a manual retry or new download. Tests reject symlinked scratch weights
and extra manifest grants, and independently recompute rankings, metrics, all latency percentiles,
report figures and the final decision across the four arms.
