# Design-map lexical coverage

RS-MVIX27UPZMT1. Protocol registered on 2026-10-24 before running any lexical arm.
This is development-set tuning, not held-out evaluation or a production retrieval change.

## Pre-registered

Freeze: use the 300 unchanged questions in [queries.json](design-map-dev/queries.json) and the
10,991-entry map with hash `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`.
Validate entry bytes, targets, seeded sample and held-out membership with the existing evaluator.
Every entry is a candidate; no domain filter or restriction to targets. The frozen forty-question
benchmark is neither read nor run. The configured `designMap` embedding runtime and existing
frozen-map E5 vectors are read-only. Do not rebuild indexes, install models or alter live configuration.
Any runtime access refusal is recorded exactly and routed ops; never bypass it.

Seven isolated arms (no combined arm):

| Arm | Fields | Phrase analysis | b |
|---|---|---|---:|
| baseline | title/directive weight 2; tags/domain weight 1 | current folding | 0.75 |
| long-0.5 | baseline plus rationale, problem, applies_when, does_not_apply_when, trade_off, check, anti_pattern, citation section, each weight 1 | folding | 0.5 |
| long-0.75 | same long fields | folding | 0.75 |
| long-1 | same long fields | folding | 1.0 |
| identifiers | baseline plus code, kind, citation book and chapter, weight 1 | folding | 0.75 |
| shingles | baseline | unigrams plus recognized bigrams | 0.75 |
| unigrams | baseline | no phrase folding | 0.75 |

Keep the production stop words, Unicode tokenization, k1=1.2, weighted term frequencies/lengths,
IDF and code-order ties. Rebuild each arm's phrase table from distinct documents containing a pair
in its indexed fields; retain pairs occurring in at least three documents. Analyze fields separately.
Shingling keeps all unigrams and adds the same recognized pairs. Internal path, provenance and lifecycle
metadata are not narrative fields. No stemming arm is run: stemming is a distinct unrequested intervention,
not an assumed improvement or a consequence of removing folding.

The identifiers arm alone promotes a query equal to a complete entry code (trimmed, case-insensitive)
to first place in both lexical and fused rankings. Codes, kinds and citations do not enter embedding text.
A hand-written 30-item [fixture](design-map-dev/lexical-known-items.json) contains ten exact codes,
ten book titles and ten book-plus-chapter queries. These target the same ten explicitly chosen entries;
book/chapter queries can match many entries. Report their designated-target ranks and citation-family
hit@10 separately; never add these probes to the 300-question adoption score. Selection uses metadata
before retrieval, not observed success. This diagnostic is not an unbiased sample of identifier traffic.

For each arm report BM25-only and equal-weight RRF(k=60) fused hit@10 and MRR, using the same full dense
ranking for each dev query. No reranker; this isolates lexical coverage before reranking. MRR includes
deep ranks, with missing targets contributing zero; keep all 300 questions in the denominator.
The dense provider/model/prefixes and vector index must match the saved identity. Record input,
script and vector digests, per-query rankings, and before/after input hashes. Compare baseline ranks
to the previously committed per-leg report; explain any difference before interpreting variants.

**Decision rule:** adopt the variant with the highest fused hit@10 that does not lower BM25-only hit@10
relative to baseline. Ties prefer baseline, then the table order above. Report the selected variant as a
candidate for a separate production change; this unit changes no retrieval defaults. No MRR or identifier
post-hoc tie-break. No inference of answer quality or statistical significance.

Reproduction from the repository root (set both variables to existing, readable inputs):

```sh
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 node docs/research/design-map-dev/compare-lexical.mjs \
  "$FROZEN_MAP_DIR" "$EMBED_COMMAND" > docs/research/design-map-dev/results-lexical.json
node --test tests/design-map-dev.test.mjs
```

`EMBED_COMMAND` is the exact configured `designMap.embed.command` (inspect `orbit config get designMap`).
The command encodes only query text through the offline runtime; it never writes the source map.

## Results

Measured 2026-10-24T07:44:03.233Z after protocol/fixture commit `57561f2`.
The [committed artifact](design-map-dev/results-lexical.json) contains all 2,100 dev-query arm rows,
210 diagnostic rows, script/input digests, full target ranks and top-ten code lists. No runtime refusal
occurred. The configured provider's command hash is `a2c4985d7dcf100789f7796e7dcccee3e9a62a39ce4233d9fbddca98a01db484`; model is
`intfloat/e5-base-v2`, query prefix `query: `, passage prefix `passage: `.
The original frozen book map was used rather than the separately configured expanded live corpus.
The existing E5 vectors matched the frozen map and configured provider identity. The runtime only encoded
queries; no document vectors were rebuilt. Execution used CPU with OMP/OpenBLAS threads bounded to one.

The baseline's 300 BM25 and fused target ranks, returned counts and top-ten lists **exactly reproduce**
[the prior per-leg report](design-map-dev/results-legs.json). Every arm used 10,991 candidates.

| Arm | BM25 hit@10 | BM25 MRR | Fused hit@10 | Fused MRR |
|---|---:|---:|---:|---:|
| baseline | 0.2800 | 0.1799 | 0.5000 | 0.3159 |
| long-0.5 | 0.4767 | 0.3285 | 0.6533 | 0.4337 |
| long-0.75 | 0.4733 | 0.3294 | 0.6600 | 0.4372 |
| long-1 | 0.4700 | 0.3308 | 0.6600 | 0.4406 |
| identifiers | 0.2967 | 0.1932 | 0.4967 | 0.3273 |
| shingles | 0.3033 | 0.1973 | 0.5100 | 0.3467 |
| unigrams | 0.3233 | 0.2136 | 0.5233 | 0.3501 |

Selected candidate: **long-0.75** under the registered rule. It finds 198/300 targets in the fused
top ten versus baseline's 150/300 (+48 net, +0.1600), while BM25-only finds 142/300 versus 84/300
(+58 net). The b=1.0 arm ties fused hit@10; table-order tie-breaking selects b=0.75 even though b=1.0's
MRR is slightly higher. This is a candidate for a separately tested production change, not an applied default.

Adding identifier fields alone improves BM25-only hit@10 from 0.2800 to 0.2967, but fused hit@10 falls
from 0.5000 to 0.4967. It therefore loses the adoption comparison despite the targeted lookup benefit.
Dropping folding improves both measured legs over baseline; retaining unigrams with shingles helps less
on this set. No combined long-field/identifier/unigram arm was measured, so these gains cannot be added
or used to recommend an unmeasured combination.

### Identifier diagnostic

Each cell counts designated targets among ten queries of that kind, separate from the 300-question score.
All seven arms' individual diagnostic rankings remain in the artifact.

| Arm | Query kind | BM25 hit@1 | BM25 hit@10 | Fused hit@1 | Fused hit@10 |
|---|---|---:|---:|---:|---:|
| baseline | code | 4/10 | 7/10 | 5/10 | 7/10 |
| baseline | book | 0/10 | 2/10 | 1/10 | 2/10 |
| baseline | chapter | 0/10 | 1/10 | 1/10 | 2/10 |
| identifiers | code | 10/10 | 10/10 | 10/10 | 10/10 |
| identifiers | book | 0/10 | 4/10 | 1/10 | 4/10 |
| identifiers | chapter | 1/10 | 9/10 | 2/10 | 4/10 |

The identifiers arm ranks all ten exact codes first in both legs. Book titles name many entries;
not finding the arbitrarily designated entry in ten results does not mean the book was unfindable.
For identifiers, all ten book queries and all ten book-plus-chapter queries place at least one matching
citation family in the top ten in both legs. These are diagnostic checks, not multi-relevance judgments
for the dev benchmark. The hand-selected list favors early code-sorted entries and AI books; it is not
representative of traffic or all books, and its target choices must not be used for tuning.

### Integrity and limits

Before/after hashes are identical for source entry bytes, map metadata, embedding metadata and binary vectors:

| Input | SHA-256 |
|---|---|
| map_hash | `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c` |
| map_metadata | `211defb969d04ac507fc8787095f8a6b1b6598e684f13bd37e80bbc5dc54ebcc` |
| index | `80cde2a70d6c2ae516296c3c2643d9793cc51bb545f19d7152e3f02847f5b35e` |
| vectors | `446be300e31f986fed5fba0de886dec2394c89b9ff95d31f8f5b686ddb5520cd` |

The experiment changed no map, provider, embedding text, model, runtime/client registration or live configuration.
Tests independently recompute hit@10 and MRR from all committed target ranks, validate ranking consistency,
check exact-code precedence, and verify baseline parity with the prior evidence. Headings alone do not establish
these findings. No latency or reranker comparison was measured. The existing synthetic, single-target dev-set
limitations apply: other useful entries get no credit, paraphrase authors saw target entries, and equal domain
allocation differs from corpus/traffic weighting. These are development selection results, not a held-out
quality estimate, significance test, or evidence about answers and delivery outcomes.

