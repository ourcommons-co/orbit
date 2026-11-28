# Design-map embedding text

RS-MVIX27PJWTAO. Protocol registered on 2026-10-24 before encoding experimental passages.
This is development-set tuning; production retrieval is unchanged.

## Pre-registered

Use the unchanged 300 questions in [queries.json](design-map-dev/queries.json) and all 10,991
entries of the frozen original map, hash
`c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`.
The existing evaluator validates source bytes, seeded targets and the held-out split. Do not run the
forty-question held-out benchmark. Read the configured E5 embedding command, original entries and
original index only; do not rebuild the source index, install models or change live configuration.
Any runtime refusal is recorded exactly and routed ops, never bypassed.

Three isolated arms, with the same E5 model, query/passage prefixes and float32 cosine arithmetic:

| Arm | Passage representations per entry |
|---|---|
| baseline | Current title, directive, applies_when and tags, joined by newlines; reuse frozen vectors |
| richer | Baseline text followed by rationale and check, joined by newlines |
| fields | Separate problem, applies_when, does_not_apply_when, anti_pattern, rationale, check and title+directive vectors |

For fields, omit whitespace-only fields, join title+directive by a newline, and rank each entry by the
maximum cosine over its available representations. Count omitted fields. Every entry remains a
candidate, including distractors. Use the same model and `passage: ` prefix for every representation;
no field labels, codes, citations, query-dependent text or learned weights. Encode documents serially
in batches of at most 2,048; round vectors to float32 and normalize once before searching. The baseline
must reproduce all dense and fused target ranks/top tens in [results-legs.json](design-map-dev/results-legs.json)
before variants are interpreted. A mismatch stops the experiment.

Keep current BM25 (title/directive weight 2, tags/domain weight 1, phrase folding) and equal-weight
RRF(k=60) over the full rankings. Do not adopt unit 6's lexical candidate or use a reranker. Report dense
and fused hit@10 and MRR, including deep target ranks and every question in the denominator. Count
baseline misses newly found in each leg's top ten and baseline hits lost; list their query IDs.

Measure all 300 questions in manifest order, serially, for each arm. Load and normalize its index before
timing, start one resident offline embedding child, and warm it with the first query once (discarded).
Per-query fused latency starts before encoding and ends after BM25, dense ranking and full fusion;
also time dense ranking alone. Report nearest-rank p50/p95 and all samples. This measures a warm
resident research path, excludes model/index startup, and does not claim cold CLI or MCP latency.
No timed query vectors are cached across arms. Record CPU, OS, Node version and thread limits.

Serialize every arm in the same scratch-only format: little-endian float32 vectors plus a JSON
manifest of model/prefixes, map hash, dimension, code/field mapping and vector checksum. Report their
actual combined bytes and vector count. Retain scratch indexes only in the unit's ignored directory;
commit rankings, per-query timings, sizes and digests, not vectors. Hash original inputs before/after.

**Decision rule:** a variant qualifies when fused hit@10 improves over baseline by at least 0.03
and warm fused p95 is strictly below 200 ms. Among qualifiers prefer highest fused hit@10, then table
order; otherwise retain baseline. A qualifying arm is a candidate for a separate production change,
never an automatic change here. No post-hoc MRR/latency trade-off or combined lexical arm.

Reproduction from the repository root, using existing readable inputs and an ignored scratch directory:

```sh
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 node docs/research/design-map-dev/compare-embedding-text.mjs \
  "$FROZEN_MAP_DIR" "$EMBED_COMMAND" .orbit/embedding-text-indexes \
  > docs/research/design-map-dev/results-embedding-text.json
node --test tests/design-map-dev.test.mjs
```

`EMBED_COMMAND` is the exact `designMap.embed.command` from `orbit config get designMap`.
The configured live map directory is separate from this frozen original corpus.

## Results

Measured 2026-10-24T08:35:29.504Z after protocol/test commit `7d0c134`. The
[committed artifact](design-map-dev/results-embedding-text.json) contains all 900 query-arm rows,
full target ranks, top-ten code lists, recovery/loss IDs, individual timings, sizes and script/input digests.
No runtime refusal occurred. All arms searched every frozen-map entry. The baseline's dense and fused
rank/count/top-ten evidence exactly reproduces [the prior per-leg report](design-map-dev/results-legs.json).
The earlier approximately 0.63 score includes reranking; this comparison isolates dense retrieval and
fusion before reranking, whose baseline hit@10 is 0.5000.

| Arm | Dense hit@10 | Dense MRR | Fused hit@10 | Fused MRR |
|---|---:|---:|---:|---:|
| baseline | 0.6000 | 0.3853 | 0.5000 | 0.3159 |
| richer | 0.6667 | 0.4427 | 0.5267 | 0.3356 |
| fields | 0.5500 | 0.3555 | 0.5167 | 0.3228 |

Selected candidate: **baseline** under the registered rule. Richer text improves dense hit@10 by
0.0667 (200/300 versus 180/300), but fused hit@10 gains only 0.0267 (158/300 versus 150/300).
It falls one query short of the required nine-query fused gain. Field-level max scoring lowers dense
hit@10 by 0.0500 (165/300), while fused hit@10 gains 0.0167 (155/300). Both alternatives pass the
latency gate; neither passes the quality gate. Production text, index format and retrieval defaults
remain unchanged. Unit 6's lexical candidate was not combined with either arm, so these results cannot
select or reject such a combination.

### Recovered and lost queries

Counts compare each leg's top ten with that same baseline leg; the artifact lists every query ID.
Recovered counts alone hide regressions, so losses are shown alongside them.

| Arm | Dense recovered | Dense lost | Fused recovered | Fused lost |
|---|---:|---:|---:|---:|
| baseline | 0 | 0 | 0 | 0 |
| richer | 29 | 9 | 13 | 5 |
| fields | 37 | 52 | 17 | 12 |

### Size and latency

Index bytes are actual F32 vector bytes plus the same-format research JSON manifest, not a proposed
production layout. Baseline and richer each store 33,764,352 vector bytes; their small manifest difference
comes from the representation labels. The fields index stores 192,353,280 vector bytes and is about
5.70 times the baseline's combined size. It contains 62,615 representations after omitting 8,522 empty
problem fields, 2,634 empty does_not_apply_when fields and 3,166 empty anti_pattern fields. The other
four fields are present for all 10,991 entries.

All latency values below are milliseconds. Fused timing includes uncached resident query encoding,
BM25, dense ranking and full fusion. Dense timing is the scan/ranking component within that same pass.

| Arm | Vectors | Index bytes | Dense p95 ms | Warm fused p95 ms |
|---|---:|---:|---:|---:|
| baseline | 10991 | 34505028 | 11.26 | 48.74 |
| richer | 10991 | 34483046 | 11.61 | 47.38 |
| fields | 62615 | 196792018 | 50.77 | 85.88 |

| Arm | Dense p50 ms | Warm fused p50 ms | Document encoding seconds |
|---|---:|---:|---:|
| baseline | 10.57 | 44.15 | reused |
| richer | 11.27 | 43.88 | 406.32 |
| fields | 49.76 | 82.50 | 706.89 |

Measured on Apple M1 Pro (8 logical CPUs), Darwin 25.3.0, Node v26.3.0, CPU inference with
OMP_NUM_THREADS=1 and OPENBLAS_NUM_THREADS=1. Each arm had its own warmed resident embedding child.
These p95 values exclude startup and index loading; they are not comparable to the earlier cold CLI
model-comparison timings and do not establish MCP or cold CLI service latency. This is one serial pass
in fixed arm order, without uncertainty estimates; the small baseline/richer timing difference is not
an efficiency finding.

### Integrity and limits

The configured custom offline command matched the existing index's command hash
`a2c4985d7dcf100789f7796e7dcccee3e9a62a39ce4233d9fbddca98a01db484`.
Model: `intfloat/e5-base-v2`; dimension: 768; query prefix: `query: `; passage prefix: `passage: `.
The configured expanded live map was not used. New document vectors were written only to the ignored
unit scratch directory, with models offline and Python bytecode writes disabled.

Original entry bytes, map metadata, embedding metadata and vector bytes have identical before/after hashes:

| Input | SHA-256 |
|---|---|
| map_hash | `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c` |
| map_metadata | `211defb969d04ac507fc8787095f8a6b1b6598e684f13bd37e80bbc5dc54ebcc` |
| index | `80cde2a70d6c2ae516296c3c2643d9793cc51bb545f19d7152e3f02847f5b35e` |
| vectors | `446be300e31f986fed5fba0de886dec2394c89b9ff95d31f8f5b686ddb5520cd` |

Tests independently recompute dense/fused hit@10 and MRR, recovery/loss IDs and nearest-rank timing
percentiles from the committed rows, bind the reported sizes to manifest/vector counts, check all
baseline ranks against prior evidence, and check script/input digests. The heading check proves only
section presence; review and executable evidence establish the substance.

These synthetic, single-target questions were written with target entries visible. Other useful
results receive no credit, and equal domain allocation differs from corpus and traffic weighting.
The fields arm changes both text coverage and pooling, so its result cannot isolate a causal pooling
mechanism. This development selection is neither held-out evidence, statistical significance nor
answer-quality evidence. No source map, source index, provider identity, model installation, client
registration or live configuration changed.
