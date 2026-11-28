# Retrieval lessons for the design map, drawn from six batch-4 sources

[Documentation index](../README.md) · Design map: [DESIGN-MAP.md](../DESIGN-MAP.md) · Measurements:
[design-map-retrieval.md](design-map-retrieval.md), [design-map-dev.md](design-map-dev.md),
[design-map-measurement.md](design-map-measurement.md) · Intake record: [design-map-build-batch4.md](design-map-build-batch4.md)

Written 2026-10-22 during the fourth design-map intake, from the six sources below that speak to RAG and corpus
structure. It is a review, not a result: every block names a candidate change and the instrument that would
measure it, and the changes with a plausible measurement are minted as backlog tasks (listed at the end). Nothing
here was implemented in the intake. One block per lesson, grouped by topic. Each block gives the claim, the
source (book slug, chapter or section heading, approximate line numbers in the converted Markdown under the
sources folder), what Orbit does today with a file reference, a candidate change, how to measure it, and a rough
cost (tiny / small / medium). "dev set" means the 300-question dev set (hit@10, MRR); "held-out" the frozen
40-question set. A lesson that contradicts another source says so in its block.

How it was made and checked: a reading pass over the converted sources produced the blocks; the "Orbit today"
lines were checked against the code they cite (`ops/design_map_embeddings.mjs`, `ops/design_map.mjs`,
`ops/design_map_rerank.mjs`, `ops/design_map_mcp.mjs`, `lib/design-map-brief.mjs`); five source citations were
spot-checked against the converted text (1.1 pooling, 6.2 the reranker table, 3.2 the ragas hybrid figures, 5.3 the
OKF index section, 8.7 the context evaluator) and were accurate. Line numbers are positions in the converted files
and shift if a book is re-converted; the heading names are the stable reference. Two lessons (2.3, 2.4) are marked
as inferred from the sources' definitions rather than stated by a book.

Source slugs: `beyond-naive-rag` (Clavié, Thakur, Weller, Chaffin, Bischof/Chaurasia, Hong, Bergum),
`vector-databases-for-enterprise-ai` (McGrattan), `unlocking-data-with-generative-ai-and-rag` (Bourne),
`agentic-graphrag`, `building-ai-agents-rag-knowledge-graphs` (Raieli/Iuculano),
`open-knowledge-format` (OKF README + SPEC v0.2).

Lessons the current design already follows (hybrid BM25 + dense, RRF, cross-encoder rerank, short
search rows with `get` for the full entry, citations with line ranges) are left out or only named
where a source adds a delta.

---

## 1. What text to embed; multi-vector and field-level representations

### 1.1 One vector per entry over four fields loses what the other fields say

- **Claim.** A single vector compresses a whole passage into a few hundred dimensions and keeps what the
  model's training data (web search) says matters, not what your data says; anything outside the
  embedded text is unfindable by the dense leg. Pooling is "the intrinsic flaw" and a bigger vector does
  not fix conflicting concepts in one representation.
- **Source.** `beyond-naive-rag`, ch 1 "Why is Single-Vector Semantic Search not Good Enough?"
  (~247-251); ch 4 "Pooling: the intrinsic flaw of dense models" (~2280-2299, 2342-2358).
- **Orbit today.** Embedded text = title + directive + applies_when + tags; one vector per entry
  (ops/design_map_embeddings.mjs:8). Misses include "relevant text in fields outside the index".
- **Candidate change.** Add field-level vectors per entry: `problem`, `anti_pattern`, `rationale`,
  `check`, `does_not_apply_when` each embedded separately, mapped back to the code; dense score per
  entry = max over its vectors (the "multiple maps" pattern, 1.2). Exact scan stays cheap at 13k × ~5.
- **Measure.** Dev set hit@10 / MRR, dense leg alone and fused; count how many previous misses now hit.
- **Cost.** Small (one re-embed run; a per-vector `field` tag in the embedding file).

### 1.2 Pre-generate query-shaped representations (synthetic queries) and index them

- **Claim.** Effective retrieval comes from several representations ("maps") of the same item, built
  ahead of time, with the query matched to the right map; HyDE is best understood as a document
  enrichment pipeline that rewrites items into the language searchers use. Toolshed shows the concrete
  recipe: name + description + schema + LLM-generated synthetic queries + key topics gives "multiple
  semantic hooks" and measurably better retrieval.
- **Source.** `beyond-naive-rag`, ch 5 "A First-Principles View of RAG" and "The Three Responsibilities
  of an IR Engineer" (~2746-2825), "Demo: Semantic Dot Art" (~2973-2975);
  `agentic-graphrag`, ch 6 "Enhanced tool representations: The Toolshed approach" (~5135-5158).
- **Orbit today.** Entry text is author-side wording (what the directive says), not searcher-side wording
  (what an agent types when the directive applies). Nothing is generated at index time.
- **Candidate change.** At distill or assemble time, generate 2-3 `eval_queries` per entry (an agent's
  situation phrased as a short query) and embed them as extra vectors for that code; also index them in
  BM25 with weight 1. The same queries double as a known-item test set (8.4).
- **Measure.** Dev set hit@10; hold out half the synthetic queries as a second known-item set.
- **Cost.** Medium (13k LLM calls once; small per new batch).

### 1.3 Late-interaction (multi-vector) models beat single vectors with the same backbone and data

- **Claim.** Keeping a vector per token and scoring with MaxSim avoids pooling loss; with the same
  backbone and training data a late-interaction model scored 19.61 vs 12.31 (BRIGHT), a 150M
  Reason-ModernColBERT beats 7B dense models, and a model trained on 300-token documents tops
  LongEmbed. It also shows which sub-span matched (interpretability).
- **Source.** `beyond-naive-rag`, ch 4 "A simple, yet effective, difference" (~2389-2423), "Why people
  are still using dense then?" (~2454-2460), Q&A (~2599-2601), interpretability (~2437).
- **Orbit today.** intfloat/e5-base-v2, one vector per entry, exact cosine scan.
- **Candidate change.** Trial GTE-ModernColBERT (PyLate) as the dense leg over 13k short passages; store
  token vectors (13k × ~60 tokens × 128 dims is tens of MB) and score with MaxSim in process. Fallback:
  use it as the reranker instead (6.1).
- **Measure.** Dev set hit@10 / MRR against e5 on the same candidate pool; latency per query.
- **Cost.** Medium (new model, new index format, Python or ONNX runtime).

### 1.4 Pick the embedding model on your own dev set, not the leaderboard; consider fine-tuning

- **Claim.** MTEB/BEIR are in every model's training set; the top 20 models sit within 1-2 points, so
  leaderboard rank is weak signal; test on your own data. Domain mismatch ("models trained on Bing
  queries, which does not look like your codebase") is the usual cause of weak dense retrieval; embedding
  models can be fine-tuned on domain pairs. "If clearly relevant documents consistently receive low
  similarity scores, the issue may lie in the embedding model."
- **Source.** `beyond-naive-rag`, ch 2 "Observation #2: Choosing a leaderboard model is not useful
  anymore" (~731-737), ch 4 Goodhart's law on BEIR (~2198), "test on your own data" (~2372);
  `unlocking-data-with-generative-ai-and-rag`, ch 7 "Not all semantics are created equal!" (~2607-2615);
  `vector-databases-for-enterprise-ai`, ch 2 "Observability and Tuning" (~341-343).
- **Orbit today.** e5-base-v2 chosen once; no model sweep recorded in the research docs.
- **Candidate change.** Run a 3-4 model swap on the dev set (e.g. bge-base/large, gte-base,
  nomic-embed, e5-large) with identical text; then, if 1.2 exists, fine-tune the winner on
  (synthetic query, entry) pairs with the dev set held out.
- **Measure.** Dev set hit@10 / MRR per model; fine-tune: before/after on dev, held-out untouched.
- **Cost.** Small (swap); medium (fine-tune).

---

## 2. Lexical coverage, stemming, phrase handling

### 2.1 BM25 wins because it does not compress; give it the whole entry

- **Claim.** BM25 is a robust out-of-domain baseline exactly because it matches exact terms with no
  information loss; it beats some proprietary embedding models on FreshStack and holds up on
  reasoning-heavy benchmarks. Its failure is the lack of lexical overlap, not the field coverage.
- **Source.** `beyond-naive-rag`, ch 4 (~2268, ~2313); ch 2 Q&A "popular proprietary models can
  underperform classic baselines like BM25" (~1125); `agentic-graphrag`, ch 4 "Retrieval: Finding What
  Matters": "keyword search for precise identifiers and error messages" (~3041-3045).
- **Orbit today.** BM25 indexes title×2, directive×2, tags, domain only (ops/design_map.mjs:27-81).
- **Candidate change.** Index `problem`, `applies_when`, `does_not_apply_when`, `anti_pattern`,
  `rationale` and `check` at weight 1 (title/directive stay at 2). Since BM25 normalises by document
  length (b=0.75), longer entries will not be penalised much, but re-sweep b ∈ {0.5, 0.75, 1.0}.
- **Measure.** BM25-only hit@10 and fused hit@10 on the dev set; especially the misses tagged
  "relevant text in fields outside the index".
- **Cost.** Tiny.

### 2.2 Identifiers, codes and names belong to the lexical leg

- **Claim.** Dense search "yields poor results" for references such as serial numbers, codes, IDs and
  names, because such strings carry little meaning; string matching is the right tool for them.
- **Source.** `unlocking-data-with-generative-ai-and-rag`, ch 8 "Dense search" (~3276-3278);
  `agentic-graphrag` ch 4 (~3045).
- **Orbit today.** `code`, `kind`, citation `book` and `chapter` are not in the BM25 index; an agent that
  remembers a code or a book name cannot search by it.
- **Candidate change.** Add `code`, `kind`, `citations[].book` and `citations[].chapter` as lexical-only
  fields (no stop-listing, no phrase folding); let `search` short-circuit an exact code match to rank 1.
- **Measure.** A 30-item known-item set of code / book / chapter queries (new, tiny instrument).
- **Cost.** Tiny.

### 2.3 Phrase folding that absorbs the unigrams is not standard BM25

- **Claim.** BM25 as the sources describe it scores a document on its individual query terms with
  TF / IDF; phrases are an addition, not a replacement. No source describes replacing the single words
  with a bigram term, and doing so removes the match for a query that uses only one of the two words
  or a different word order.
- **Source.** `unlocking-data-with-generative-ai-and-rag`, ch 8 "Sparse search" (~3286) and ch 10 "BM25
  retriever" (~4904). Marked: inferred from the BM25 definition in the sources; no source discusses
  phrase folding explicitly.
- **Orbit today.** Two-word phrases become single terms once they occur in ≥ 3 entries, "which absorbs
  the single words" (ops/design_map.mjs:27-81).
- **Candidate change.** Keep the unigrams and add the bigram as an extra term (shingling), or drop
  bigrams entirely and let the reranker handle phrase sense.
- **Measure.** BM25-only and fused hit@10 on the dev set; a paraphrase-variance check (8.6) catches
  word-order sensitivity.
- **Cost.** Tiny.

### 2.4 Lexical normalisation: synonym and abbreviation maps (stemming is unsourced)

- **Claim.** Users approach the same concept with different vocabulary and expertise levels; a curated
  synonym and abbreviation dictionary ("EPS" → "earnings per share") is the word-level fix the sources
  name, with the warning that domain-specific terms must not be conflated (gross vs net).
- **Source.** `unlocking-data-with-generative-ai-and-rag`, ch 15 "Synonym and lexical expansion"
  (~8894-8903) and "Domain-specific constraints" (~8913-8921). None of the six sources discusses
  stemming or lemmatisation at all; treat stemming as unsourced folklore and test it like any other
  change.
- **Orbit today.** Lower-case tokens, English stop list, no stemming, no synonyms; misses are
  "vocabulary and paraphrase mismatch".
- **Candidate change.** (a) A small, reviewed synonym map for the design-map vocabulary (built from
  dev-set misses: query term → entry term), applied at query time as additional BM25 terms;
  (b) a plain Porter stem as a separate experiment.
- **Measure.** Dev set hit@10, BM25-only and fused; report each change alone.
- **Cost.** Tiny (stemmer); small (synonym map, needs a human pass).

---

## 3. Fusion weights, cutoffs, filtering before or after fusion

### 3.1 RRF is the right fusion family; weight the legs and sweep k

- **Claim.** Rank-based fusion (RRF) needs no score calibration across systems, is robust to missing
  items, and surfaces items high in several lists; production systems then run a cross-encoder and a
  token-budget filter. Score-based hybrid uses a weight α, typically 0.3-0.5 toward keyword;
  LangChain's ensemble uses explicit per-retriever weights. Both say the legs are weighted.
- **Source.** `agentic-graphrag`, ch 4 "Retrieval: Finding What Matters" (~3041-3051);
  `building-ai-agents-rag-knowledge-graphs`, ch 6 "Keyword-based search and hybrid search"
  (~4932-4938); `unlocking-data-with-generative-ai-and-rag`, ch 10 "Ensemble retriever" (~4911-4916).
  *Contradiction:* `building-ai-agents` recommends score-weighted (α) fusion; `agentic-graphrag` argues
  rank fusion is preferable because raw scores are not comparable. Orbit's RRF choice follows the latter.
- **Orbit today.** Plain RRF, k=60, equal weights, no cutoff (ops/design_map_embeddings.mjs:65-72).
- **Candidate change.** Weighted RRF: score = Σ w_leg / (k + rank); sweep w_bm25 ∈ {0.3..0.7} and
  k ∈ {10, 30, 60}; with 1.1 in place, the per-field dense vectors are extra legs with their own weights.
- **Measure.** Dev set hit@10 / MRR grid; keep held-out for the final pick only.
- **Cost.** Tiny.

### 3.2 Hybrid is not a free win: report each leg alone and the best-of-legs ceiling

- **Claim.** In Bourne's ragas lab the hybrid run scored *lower* than similarity-only on context
  precision (0.84 vs 0.91) and context recall (0.925 vs 0.95); the author warns the set is small, but the
  point stands that fusion can sit below the best single leg. FreshStack found no single model best
  across topics.
- **Source.** `unlocking-data-with-generative-ai-and-rag`, ch 9 "Retrieval evaluation" (~4436-4463);
  `beyond-naive-rag`, ch 2 FreshStack results (~1030-1036).
- **Orbit today.** Research docs report the fused + reranked figure (recall@10 0.37; dev hit@10 0.63)
  without per-leg figures beside it.
- **Candidate change.** Every dev run prints BM25-only, dense-only, fused, fused + rerank, and the
  oracle "either leg hit" ceiling, so each later change is judged against the leg it should have helped.
- **Measure.** This *is* the instrument; no new data needed.
- **Cost.** Tiny.

### 3.3 Apply the domain filter before fusion and before the reranker

- **Claim.** Semantic similarity alone is rarely sufficient; a document can be semantically similar yet
  operationally irrelevant, so structured filters (scope, time, segment) are applied as part of
  retrieval, and the demo pipeline runs prefilter → hybrid search → rerank. Filtering after fusion lets
  out-of-scope items fill the candidate slots.
- **Source.** `vector-databases-for-enterprise-ai`, ch 2 "Hybrid Retrieval and Filtering in Practice"
  (~331-337); `beyond-naive-rag`, ch 5 "Discover!" diagram (~3013); `agentic-graphrag` ch 4
  "filter to those involving the same service and region, expand ..." (~3053).
- **Orbit today.** Domain filter applied after fusion (ops/design_map.mjs:203-227); the top-50 rerank
  window is drawn before the filter.
- **Candidate change.** Filter each leg's ranking to the requested domain before RRF, so the fused list
  and the 50-deep rerank window are all in-domain; when no domain is given, infer a soft domain prior
  from the query (BM25 over domain descriptions) and use it as a boost, not a filter.
- **Measure.** Dev-set subset that carries a domain: hit@10 before/after; count of in-domain candidates
  reaching the reranker.
- **Cost.** Tiny.

### 3.4 A score cutoff and a query-dependent depth, instead of "always up to max"

- **Claim.** Returning loosely related context dilutes answers while an over-strict threshold omits
  evidence; depth should follow the query, not a fixed number; thresholds should differ by strictness
  class ("exact / normal / fuzzy") and by model. If relevant items rank below 10, widen depth; if results
  are broad but unspecific, tighten thresholds.
- **Source.** `vector-databases-for-enterprise-ai`, ch 2 "Ranking, Thresholds, and Result
  Interpretation" (~321-327), ch 3 "Retrieval Depth and Generation Quality" (~410-420), "Evaluation and
  Feedback Loops" (~454-456); `unlocking-data-with-generative-ai-and-rag`, ch 15 "Step 6 – adaptive
  thresholds" (~8653-8677), ch 10 "Similarity score threshold retrieval" (~4864-4873).
- **Orbit today.** No score cutoff; `search` returns up to `max` ≤ 20 regardless of confidence.
- **Candidate change.** Use the reranker logit as the cutoff signal: return only candidates above a
  threshold calibrated on the dev set (choose the threshold where precision@k rises without hit@10
  falling), with a `mode` of `strict | normal | wide` shifting it by a fixed delta; always return at
  least one row with its score so the agent can see confidence.
- **Measure.** Dev set hit@10 (must hold) plus precision@5 and mean returned count (new, cheap: dev
  set relevance labels already exist).
- **Cost.** Tiny.

### 3.5 Second-hop expansion from the best results (cluster hypothesis)

- **Claim.** Documents similar to a relevant document are likely relevant; after an initial search and a
  rerank, search again for neighbours of the top results. This is graph traversal without a graph DB
  and improves recall. Post-retrieval kNN expansion is the same idea.
- **Source.** `beyond-naive-rag`, ch 7 "The Graph Hidden in Your Vector Search" (~3616-3632);
  `building-ai-agents-rag-knowledge-graphs`, ch 6 post-processing kNN expansion (~5034).
- **Orbit today.** Single pass.
- **Candidate change.** Precompute each entry's 10 nearest neighbours (cosine, same domain); an
  `expand: true` option takes the top-3 reranked codes, adds their neighbours, reranks again.
- **Measure.** Dev set hit@10 and recall@20; latency.
- **Cost.** Small (one offline kNN pass; a neighbour list in the index).

### 3.6 Diversity at result time: do not return the same directive twice

- **Claim.** RAG retrieval is evidence collection and should return a minimal spanning set; FreshStack's
  alpha-nDCG penalises several documents supporting the same nugget; MMR trades relevance against
  redundancy.
- **Source.** `beyond-naive-rag`, ch 2 "FreshStack Evaluation (Metrics & Definitions)" (~1009-1015),
  "Reflections" (~1105-1111); `unlocking-data-with-generative-ai-and-rag`, ch 10 "MMR" (~4877-4887).
- **Orbit today.** Batches distilled separately, near-duplicates possible, top-10 can hold two copies
  of one lesson.
- **Candidate change.** MMR-style skip: drop a candidate whose cosine to an already-returned entry is
  > 0.95 (or whose `duplicate_of` points at a returned entry, see 7.1).
- **Measure.** Distinct-lesson hit@10 on the dev set; mean pairwise cosine of the top-10.
- **Cost.** Tiny.

---

## 4. Query-side rewriting, expansion, HyDE, instruction-following retrievers

### 4.1 The gap is query formulation: oracle "answer/nugget" queries score far above raw questions

- **Claim.** On FreshStack, current retrievers using raw questions miss relevant documents, while
  oracle retrieval using the answer's nuggets scores "much higher — there's plenty of headroom".
  HyDE applies this: embed a hypothetical answer; it helps most when recall is low or the domain is
  unfamiliar to the embedder.
- **Source.** `beyond-naive-rag`, ch 2 FreshStack results, takeaway 4 (~1030-1036);
  `building-ai-agents-rag-knowledge-graphs`, ch 6 "Hypothetical questions and HyDE" (~4847-4872).
- **Orbit today.** Agents write short query terms; nothing rewrites them.
- **Candidate change.** Zero-cost first step: the MCP `search` description tells the agent to phrase the
  query as the directive it expects ("Prefer X over Y when Z"), i.e. the agent is the HyDE generator.
  Second step: accept both `terms` and `expected_directive`, run both, fuse.
- **Measure.** Rewrite the dev queries once into directive-shaped form (LLM, reviewed) and compare
  hit@10 keyword vs directive-shaped vs both-fused.
- **Cost.** Tiny (description) / small (second query field).

### 4.2 Multi-query expansion raises recall but adds noise; it only pays with a reranker behind it

- **Claim.** Generating n paraphrases or a hypothetical answer and searching with all of them finds
  documents with no lexical overlap and improves recall, "but also leads to finding irrelevant documents,
  so it pays to combine it with post-processing"; reasoning models are a form of query enrichment.
- **Source.** `building-ai-agents-rag-knowledge-graphs`, ch 6 "Query transformation" and "Query
  expansion" (~4903-4926); `beyond-naive-rag`, ch 5 Q&A (~3027).
- **Orbit today.** One query string, no expansion; a reranker already exists, so the precondition holds.
- **Candidate change.** `search` takes an optional `context` paragraph (the agent's situation, which it
  already has in its own prompt). Without an LLM: run `context` as a second dense query and fuse. With
  an LLM: generate 2 sub-queries from `context` server-side.
- **Measure.** Needs a dev-set variant where each question carries a 2-3 sentence situation
  (generate once from the original question + entry, review). Report hit@10 with and without `context`.
- **Cost.** Small (no-LLM) / medium (LLM rewrite, latency).

### 4.3 Instruction-aware retrievers: a generic prompt helps them and hurts ordinary embedders

- **Claim.** Promptriever, trained with instruction negatives, is the first bi-encoder with a positive
  FollowIR score; with a generic instruction its BEIR nDCG@10 rose (55.0 → 56.4) while the baseline fell
  (54.9 → 54.8); it is far more stable across 10 prompt paraphrases than BM25 or RepLLaMA. The
  instruction is applied to the query only, so the corpus is embedded once.
- **Source.** `beyond-naive-rag`, ch 3 "Results" (~1607-1619, ~1662-1681, ~1698), Q&A (~2054).
- **Orbit today.** e5 with fixed "query: " / "passage: " prefixes; not instruction-aware; agents cannot
  tell the retriever what kind of match they want.
- **Candidate change.** Trial an instruction-tuned embedder (Promptriever-class or an e5-instruct
  variant) with a fixed task instruction ("find the design directive that applies in this situation"),
  and an optional caller instruction ("prefer anti-patterns", "high recall").
- **Measure.** Dev set hit@10 / MRR with and without the instruction; paraphrase SD (8.6).
- **Cost.** Medium (7B-class models; a smaller instruct embedder is small).

### 4.4 Routing is a stage: decide which index or mode before searching

- **Claim.** Agents work well as routers that send a query to the right representation or to a further
  retrieval stage; for a handful of routes an LLM tool call is enough, a trained classifier only when
  routes multiply. A router can be logical, keyword, zero-shot, function-calling or semantic.
- **Source.** `beyond-naive-rag`, ch 5 "Agents as Routers" (~2916), Q&A (~3029);
  `building-ai-agents-rag-knowledge-graphs`, ch 6 "Query routing" (~4956-4976).
- **Orbit today.** One `search` path; the agent picks `domain` by hand or not at all.
- **Candidate change.** Expose `kind` and the 3.4 `mode` as parameters and describe in the tool text
  when to use each (e.g. "anti_pattern kind when reviewing"), so the calling agent routes; no server-side
  LLM.
- **Measure.** Not dev-set measurable; log the parameter mix (7.5) and check whether routed calls `get`
  more of what they searched.
- **Cost.** Tiny.

---

## 5. What a search result should return; how agents use `get`

### 5.1 Keep rows short, but carry the discriminating field and why it matched

- **Claim.** Progressive disclosure: a skill costs ~100 tokens at name + description level and the body
  loads only on selection; OKF index entries are title + one-line description. The discriminator must be
  in the short form, or the reader opens everything. Late-interaction scoring shows exactly which
  sub-span matched, "useful for debugging and for providing more precise context".
- **Source.** `agentic-graphrag`, ch 6 "Skills: The Judgment Layer" (~5189); `open-knowledge-format`,
  SPEC §4.1 `description` "used by index.md generators, search snippets, and previews" (~419) and §8
  (~730-754); `beyond-naive-rag`, ch 4 interpretability (~2437).
- **Orbit today.** `search` returns {code, title, directive, path}; `get(code)` returns the full entry.
  `applies_when`, `kind` and `confidence` are not in the row, though `applies_when` is what decides fit.
- **Candidate change.** Add `applies_when` (first clause), `kind`, `confidence` and a `matched_on`
  list (which leg and which field scored) to each row; keep `directive` only for rows above the 3.4
  cutoff and `title` only below it.
- **Measure.** Agent-side: fraction of `get` calls that follow a `search` and land on a row the dev set
  marks relevant (from the 7.5 log). No hit@10 change expected.
- **Cost.** Tiny.

### 5.2 Fewer, better rows: more context degrades even easy tasks, and similar-but-wrong rows are worst

- **Claim.** 18 frontier models degrade as input grows, even on trivial tasks; distractors that resemble
  the answer push models to confident wrong answers rather than abstention; the focused ~100-token
  condition beat the 120k-token one across all Claude models. The distracting effect is *amplified* by
  reranking, because rerankers return passages semantically close to the query that do not answer it.
- **Source.** `beyond-naive-rag`, ch 6 "Context Rot" (~3142, ~3216, ~3254, ~3311, ~3351-3355), Q&A
  on U-shaped curves not reproducing (~3415); `agentic-graphrag`, ch 5 "The Distracting Effect"
  (~4022-4040). *Contradiction:* `building-ai-agents` (~5036-5047) recommends "lost in the middle"
  reordering (important chunks first and last); Chroma's experiments found no consistent position effect.
- **Orbit today.** Up to 20 rows; the measurement study already found injected directives add noise
  and no catches, which is consistent. *Corrected 2026-10-29:* that study gave one reviewer a rendered profile
  on 20 one-sentence planted flaws the plain reviewer already found (provisional, no headroom on its gate); its
  extra findings are finding counts on easy flaws, and it measured no prompt length, distractor or implementer
  effect, so it is no evidence for this lesson either way
  ([design-map-test-validity.md](design-map-test-validity.md)).
- **Candidate change.** Default `max` to 5 with the 3.4 cutoff; tool text says "call `get` on at most
  two"; never pad to `max`. Treat 5.1's `matched_on` as the agent's distractor check.
- **Measure.** Not hit@10. Re-run the catch study (docs/research/design-map-measurement.md) with 5-row
  on-demand results vs 20-row.
- **Cost.** Tiny.

### 5.3 A `directives(budget, domain)` browse should be an index, not a BM25 ranking without a query

- **Claim.** An `index.md` per directory, title + description per entry, lets an agent see what exists
  one level at a time instead of loading the bundle; producers may generate it, consumers may
  synthesise it.
- **Source.** `open-knowledge-format`, README "Progressive disclosure built in" (~75-77), SPEC §8
  (~730-754).
- **Orbit today.** `directives(budget, domain|query)` is BM25-only; with only a domain it has no query
  signal to rank on.
- **Candidate change.** Generate a per-domain (and per-kind) index file at assemble time: code, title,
  first clause of `applies_when`; `directives(domain)` returns that, truncated to `budget`, ordered by
  `confidence` then title. Keep the query form as is.
- **Measure.** Not dev-set measurable; count of `directives` calls followed by a `get` (7.5 log).
- **Cost.** Tiny.

---

## 6. Reranking: what text the reranker sees, candidate depth, which reranker

### 6.1 The reranker should read the full entry, not the embedded stub

- **Claim.** A cross-encoder's advantage is reading query and document together; the reasoning
  reranker example works by locating phrases in the passage and arguing about them, which needs the
  passage. Rerankers "enhance retrieval performance, however not without explicit fine-tuning".
- **Source.** `beyond-naive-rag`, ch 3 "Bi-Encoder / Cross-Encoder" (~1479), Rank1 trace (~1800),
  ch 2 FreshStack takeaway 3 (~1030); `unlocking-data-with-generative-ai-and-rag`, ch 15 "Step 5 –
  cross-encoder verification" (~8553-8562).
- **Orbit today.** cross-encoder/ms-marco-MiniLM-L-6-v2 scores the same short embedded text
  (ops/design_map_rerank.mjs).
- **Candidate change.** Feed the reranker title + directive + problem + applies_when +
  does_not_apply_when (≈150-250 tokens, well under the 512 limit).
- **Measure.** Dev set hit@10 / MRR, rerank stage only (same candidates).
- **Cost.** Tiny.

### 6.2 Small MS-MARCO rerankers can lower quality; test a stronger one and "no reranker"

- **Claim.** In the cited NVIDIA table, adding ms-marco-MiniLM-L-12-v2 *reduced* average retrieval
  quality for all three embedders (e.g. 0.610 → 0.577), while bge-reranker-v2-m3 raised it
  (0.610 → 0.659) and NV-RerankQA-Mistral-4B to 0.753. Reranker choice can be the difference between a
  loss and a 15-point gain.
- **Source.** `building-ai-agents-rag-knowledge-graphs`, ch 6 "Reranking", Figure 6.10 table
  (~5053-5064), reranker types (~5005-5019).
- **Orbit today.** ms-marco-MiniLM-L-6-v2 (smaller than the L-12 that lost in the table).
- **Candidate change.** A/B on the dev set: no rerank, MiniLM-L-6, bge-reranker-v2-m3, and (if latency
  allows) a 1-4B reranker; combine with 6.1.
- **Measure.** Dev set hit@10 / MRR; per-query latency.
- **Cost.** Small (bge-v2-m3 is ~570M parameters; ONNX or Python runtime).

### 6.3 Rerank depth is bounded by first-stage recall: measure recall@50/100/200 first

- **Claim.** Reranking works by taking a large top-k from retrieval (to maximise retrieval recall) and
  cutting it to a small k for the LLM; if the relevant item is not in the window, no reranker finds it.
  "If relevant documents appear but rank below position 10, widen the retrieval depth."
- **Source.** `building-ai-agents-rag-knowledge-graphs`, ch 6 "Reranking" (~4993-4997);
  `vector-databases-for-enterprise-ai`, ch 2 (~345).
- **Orbit today.** Top-50 fused candidates reranked.
- **Candidate change.** Print fused recall@50 / @100 / @200 on the dev set; if recall@200 is clearly
  above recall@50, raise the window (13k entries, 200 short pairs through MiniLM is still cheap).
- **Measure.** The recall@k ladder itself, then hit@10 after the change.
- **Cost.** Tiny.

### 6.4 A reasoning (LLM) reranker for a slow "deep" mode

- **Claim.** Training a 7B reranker to emit a reasoning chain gave a 10-point gain over the same model
  without it, doubled scores on negation and instruction benchmarks, and found relevant documents
  older systems never retrieved. It is slow and meant for the top of the list.
- **Source.** `beyond-naive-rag`, ch 3 "Rank1" (~1873-1918, ~1946-1980), summary (~1995-1997).
- **Orbit today.** No LLM in the retrieval path.
- **Candidate change.** `search(..., deep: true)`: pointwise LLM judgement ("does this entry apply in
  this situation? yes/no + one line") over the top-20 reranked rows, re-ordered by yes-confidence. Use
  the judge's "yes" on unjudged dev candidates to grow relevance labels (8.2).
- **Measure.** Dev set hit@10 / MRR for deep mode; cost and latency per call.
- **Cost.** Medium.

### 6.5 Rank by relevance × quality, with a quality floor

- **Claim.** Quality-gated retrieval returns "the most relevant skill that passes a quality threshold",
  ordering by relevance × composite quality; curated skills gave +16.2% while self-generated ones gave
  zero, and two or three focused items per task beat more. Rank results "by recency and provenance
  quality".
- **Source.** `agentic-graphrag`, ch 6 "Skill quality evaluation" and "Integrating quality ratings into
  graph-based retrieval" (~5199-5285), ch 4 (~3053).
- **Orbit today.** `confidence: stated|inferred` and the faithfulness-repair grade exist but play no
  part in ranking; no status field.
- **Candidate change.** Final score = rerank score × prior, prior from {confidence stated 1.0 /
  inferred 0.85, faithfulness-graded pass 1.0 / unrepaired 0.9, status deprecated → excluded}; sweep the
  prior strengths on the dev set.
- **Measure.** Dev set hit@10 must hold; share of `stated` entries in top-5 rises.
- **Cost.** Tiny (once 7.2 fields exist).

---

## 7. Corpus hygiene: near-duplicates, provenance / trust / lifecycle metadata, indexes

### 7.1 Near-duplicate consolidation: cluster at ≥ 0.95, keep one, record the link

- **Claim.** As a corpus grows, redundant entries covering the same semantic space waste resources and
  cause inconsistent responses; periodic clustering of embeddings at a 0.95 similarity threshold, keeping
  the best-performing representative, maintains coverage. Entity resolution warns both ways: nearly
  identical strings can be different things (John R vs John E Smith), so merge on evidence, not vibes,
  and keep the evidence for each merge. Conciseness is a named quality dimension of a knowledge graph.
- **Source.** `unlocking-data-with-generative-ai-and-rag`, ch 15 "Semantic clustering for redundancy
  elimination" (~8967-8981); `agentic-graphrag`, ch 3 "Entity Resolution" evidence-based matching and
  edge cases (~2031-2063); `building-ai-agents-rag-knowledge-graphs`, ch 7 "Knowledge assessment"
  conciseness (~6120).
- **Orbit today.** Batches distilled and merged separately; no dedup pass; duplicates across batches
  possible.
- **Candidate change.** Offline `design_map dedup` pass: candidate pairs at cosine ≥ 0.95 on the
  embedded text and same domain; auto-merge only when directive tokens also overlap ≥ 0.8 (evidence),
  else queue for review; the loser gets `status: deprecated` and `duplicate_of: <code>` rather than
  deletion (OKF keeps deprecated concepts for links); search excludes deprecated.
- **Measure.** Number of clusters and auto-merges; dev set hit@10 after mapping each judged code to its
  canonical code (must not fall); 3.6's redundancy metric.
- **Cost.** Small.

### 7.2 Adopt OKF's trust and lifecycle fields: `generated`, `verified`, `status`, `stale_after`

- **Claim.** An agent-maintained corpus needs provenance, trust, freshness and lifecycle answerable from
  frontmatter: `generated {by, at}`, `verified [{by, at}]` (actor convention `human:` / `process:` /
  `producer/version`), trust tier derived from `verified` (unverified → machine-confirmed →
  human-reviewed), `status: draft|stable|deprecated` (absent = stable), `stale_after` as an absolute
  instant. Absence carries meaning but never rejects a document; consumers derive tiers and do not store
  scores.
- **Source.** `open-knowledge-format`, SPEC §1 motivation (~258-273), §5.2-5.5 (~591-660), §7 (~714-726),
  §11 conformance (~971-987).
- **Orbit today.** `confidence` and a faithfulness-repair pass exist; no verified / status / stale
  metadata on entries.
- **Candidate change.** Add `generated: {by: distill/<model>, at}`, `verified: [{by:
  process:faithfulness-repair/<version>, at}]` written by the repair pass, `status`, and `stale_after`
  for entries citing versioned tooling; `get` prints the derived trust tier; search uses it in 6.5 and
  excludes deprecated.
- **Measure.** Not retrieval-measurable; a corpus report (7.4) shows tier distribution; dev set hit@10
  unchanged.
- **Cost.** Small (schema + repair-pass write-back; back-fill is a script).

### 7.3 Key citations by stable ids and attribute claims per-footnote, not positionally

- **Claim.** Per-claim attribution uses markdown footnotes whose label is a `sources[].id`; labels are
  keyed rather than positional "because agents constantly rewrite these documents: a positional index
  misattributes silently the moment the list is reordered". Credibility signals (author, usage,
  last_modified) live on the source, not as a stored score.
- **Source.** `open-knowledge-format`, SPEC §5.1 "Per-claim attribution" (~575-589), credibility
  signals (~540-566).
- **Orbit today.** `citations[{book, file, chapter, lines}]` as a list; which claim a citation supports
  is implicit.
- **Candidate change.** Give each citation an `id` (`book:chapter:lines` slug) and let `rationale` /
  `directive` carry `[^id]` markers for new batches and for entries the repair pass touches; the
  faithfulness grader then checks per claim.
- **Measure.** Share of entries with per-claim markers; grader agreement on marked vs unmarked entries.
- **Cost.** Medium across the corpus; small if only forward-looking.

### 7.4 Embedding lineage and change detection: re-index what changed, compare before replacing

- **Claim.** Each embedding should be linked to its source id, model version and timestamp; re-embedding
  a corpus or changing the model shifts rankings silently, so version embeddings, compare retrieval
  before and after, and reindex incrementally. Representations of dynamic documents go stale; design to
  detect what changed and re-index only that. Knowledge not revalidated decays (half weight at 90 days),
  contradicted items are archived rather than served. Instrument corpus quality (precision,
  exhaustiveness, freshness, coverage) from day one.
- **Source.** `vector-databases-for-enterprise-ai`, ch 3 "Embedding Refresh and Controlled Change"
  (~460-464), ch 4 "Lineage and Versioning of Embeddings" (~561-571); `beyond-naive-rag`, ch 5
  "Representations Must Evolve" (~2935-2952); `agentic-graphrag`, ch 7 knowledge retirement (~7681),
  ch 3 "Measuring Context Quality" (~2494-2510).
- **Orbit today.** Embedding file keyed by code; model id and content hash per vector not stated; no
  corpus health report.
- **Candidate change.** Store `{code, field, model, content_hash, at}` per vector; rebuild only changed
  hashes; refuse to serve an index whose model id differs from the config without a dev-set run logged.
  Add `design_map stats`: entries per domain/kind, trust-tier counts, duplicate clusters (7.1), stale
  count, citation-coverage %.
- **Measure.** Dev set before/after on every model or text change (the gate itself); stats trend.
- **Cost.** Tiny (lineage) + small (stats).

### 7.5 Log every query: observability is how retrieval becomes tunable

- **Claim.** Useful observability is similarity scores, retrieved sources, ranking order and latency per
  query; it lets a team trace a bad answer to the embedding, the threshold, the filter or the data.
  Monitor the gap between "no relevant item found" and "low-quality item retrieved": the first says the
  corpus is too small, the second that the quality gate is too loose. Real user queries are the best
  benchmark source.
- **Source.** `vector-databases-for-enterprise-ai`, ch 2 "Observability and Tuning" (~339-353);
  `agentic-graphrag`, ch 6 tip (~5293); `beyond-naive-rag`, ch 2 FreshStack queries from real users
  (~902-908).
- **Orbit today.** MCP server; no query log described.
- **Candidate change.** Append-only JSONL log per `search` / `directives` / `get`: query, params,
  top-10 codes with leg ranks and rerank scores, latency, and which codes were later fetched with `get`
  in the same session. Feeds 8.3 and 5.1's measure.
- **Measure.** Enables the agent-side measures above; no dev-set change.
- **Cost.** Tiny.

---

## 8. Evaluation that survives corpus growth

### 8.1 Key relevance judgments to stable entry identity, not to the map's hash

- **Claim.** A test collection is topics + corpus + relevance judgments (Cranfield); "you only need a
  simple triplet file (query, relevant document, optional grade)"; build it before adopting any new
  technique. Static collections go stale and get contaminated; FreshStack is built to be continuously
  updated.
- **Source.** `beyond-naive-rag`, ch 2 "Cranfield Paradigm" (~615-623), limitations of static
  collections (~756), ch 7 "Evaluation" (~3562-3570).
- **Orbit today.** Dev set pinned to the frozen original map's hash; nothing can score the live map
  after growth.
- **Candidate change.** Store judgments as (query, code, grade, content_hash_at_judgment). Score the
  live map; when a judged code's hash changed or the code was merged (7.1 `duplicate_of`), follow the
  link and flag the pair for re-judgment instead of invalidating the set.
- **Measure.** Dev hit@10 / MRR become reportable on the live map; count of flagged pairs per batch.
- **Cost.** Tiny.

### 8.2 Grow the judgments by pooling: judge what new retrievers surface

- **Claim.** Rank1 scored below older models on DL19/DL20 until the team re-judged documents that no
  earlier system had retrieved; after re-judging it ranked first. Shallow, incomplete labels penalise
  exactly the systems that find new relevant items.
- **Source.** `beyond-naive-rag`, ch 3 "Old Evaluation Data" (~1946-1980), ch 2 "shallow labeling"
  (~756).
- **Orbit today.** 40 held-out questions exhausted; 300 dev questions with fixed labels; a better
  retriever that finds an unlabelled relevant entry is scored as a miss.
- **Candidate change.** After each dev run, collect unjudged top-5 codes per query; judge them (LLM
  judge with a reasoning line, binary, see 8.5; human spot-check 10%); append to the judgment file.
  Report hit@10 on both the original labels and the pooled labels.
- **Measure.** Growth of judged pairs; the two hit@10 figures side by side.
- **Cost.** Small per run.

### 8.3 A FreshStack-lite from real agent queries, with coverage as well as hit@10

- **Claim.** Realistic benchmarks use real user questions (not written for the benchmark), ground
  answers in the corpus, and break the answer into nuggets so retrieval is scored on coverage@20,
  alpha-nDCG@10 (diversity) and recall@50; the RAG objective is "did we fetch every piece of evidence",
  not "is the relevant page at #1", so MRR alone under-describes it. Weight the dimensions to the
  product's need.
- **Source.** `beyond-naive-rag`, ch 2 "Let's breakdown the FreshStack Pipeline" (~946-952), metrics
  (~1009-1015), "Mismatch in Evaluation Objectives" (~832), Reflections and Q&A (~1105-1127).
- **Orbit today.** Dev set hit@10 / MRR; origin of the 300 questions unspecified; single relevant code
  per question assumed.
- **Candidate change.** From the 7.5 log, sample 100 real agent queries per quarter; for each, an LLM
  lists the entries that apply (nuggets = distinct lessons), a human reviews; score hit@10, MRR and
  coverage@10 (share of applying lessons returned). Report the three together.
- **Measure.** The new set itself; keep the frozen dev set as the regression guard.
- **Cost.** Medium (first build), small per refresh.

### 8.4 Per-entry synthetic queries as a known-item set that grows with the corpus

- **Claim.** Synthetic test sets are the standard answer to "not enough ground truth" (ragas generates a
  question distribution from documents; vet and drop bad questions); Toolshed stores LLM-generated
  example queries per item; RAG-MCP validates matches with synthetic example queries.
- **Source.** `unlocking-data-with-generative-ai-and-rag`, ch 9 "Synthetic ground truth" (~4006-4012),
  "Ragas founder insights" (~4538); `agentic-graphrag`, ch 6 Toolshed (~5151-5156), RAG-MCP validation
  (~5099-5100).
- **Orbit today.** No automatic test data for new batches; held-out exhausted.
- **Candidate change.** The 1.2 `eval_queries` field: 2 queries per entry at distill time, one indexed
  (1.2) and one held back as a known-item query. `design_map eval --batch <n>` scores hit@10 / MRR on
  that batch's held-back queries. Note the bias: synthetic queries are easier than real ones, so report
  them separately from 8.3 and never tune the retriever on the held-back half.
- **Measure.** Per-batch known-item hit@10 / MRR, reported next to the frozen dev set.
- **Cost.** Small-medium (one LLM call per new entry).

### 8.5 LLM judges: binary verdicts, a reasoning line, and calibration against a human sample

- **Claim.** Automated judges drift from human preferences unless checked; label a sample by hand,
  compare, iterate the judge prompt until agreement exceeds 90%; verdicts should be binary (sufficient
  / relevant or not), not numeric scales, and the judge should write a reasoning trace. Reference-free
  metrics (faithfulness, answer relevance) are the ones usable in deployment without ground truth.
- **Source.** `agentic-graphrag`, ch 7 "Layer 1: The context evaluator" (~6661-6678);
  `unlocking-data-with-generative-ai-and-rag`, ch 9 "Ragas founder insights" (~4540-4541).
- **Orbit today.** No judge; the faithfulness-repair pass grades entries but its agreement with a human
  sample is not recorded.
- **Candidate change.** One judge prompt for 8.2 / 8.3 / 6.4 ("does entry X apply to situation Q?
  think, then yes/no"); a 50-pair human-labelled calibration file checked in; agreement printed with
  every judged run; refuse to append judgments when agreement < 0.9.
- **Measure.** Judge-human agreement on the calibration file.
- **Cost.** Small.

### 8.6 Paraphrase variance as a robustness metric

- **Claim.** Promptriever's quality was judged not only by its mean score but by the standard deviation
  across 10 paraphrases of the same prompt; low variance means the retriever matches intent rather
  than wording. Orbit's misses are paraphrase mismatches, so the variance is the number to watch.
- **Source.** `beyond-naive-rag`, ch 3 "SD over 10 Prompts" (~1698).
- **Orbit today.** One wording per dev question.
- **Candidate change.** Generate 3 paraphrases per dev question once (LLM, reviewed, checked in);
  report mean and SD of hit@10 across wordings, and the share of questions hit under all wordings.
- **Measure.** The SD and "hit under all wordings" figures; both should fall / rise with 2.4, 4.3.
- **Cost.** Small (one-off generation).

### 8.7 Retrieval failures are a distinct class: check context sufficiency before blaming the agent

- **Claim.** A multi-layer evaluation first asks "did the agent possess the information it needed?"; a
  failure there is a retrieval or representation failure, fixed in the index, not in the agent. Most RAG
  failures "do not look like failures": fluent answers on incomplete or generic context.
- **Source.** `agentic-graphrag`, ch 7 "Layer 1: The context evaluator" (~6661-6664, ~6720);
  `vector-databases-for-enterprise-ai`, ch 3 "RAG-Specific Failure Modes" and "Lessons I've Learned"
  (~436-446, ~476-486).
- **Orbit today.** The catch study measured catches with and without injected directives, without
  separating "the right entry was not retrieved" from "it was retrieved and ignored".
- **Candidate change.** In the next catch study, record for each missed catch whether a relevant entry
  was in the returned rows (retrieval miss vs use miss); this splits future work between retrieval
  (this document) and brief design.
- **Measure.** The two miss counts.
- **Cost.** Tiny.

---

## What the sources do NOT support

- **Stemming or lemmatisation as a known win.** None of the six sources mentions either; treat it as
  an experiment (2.4), not a best practice.
- **"Hybrid search is always better than the best single leg."** Bourne's own ragas numbers show the
  hybrid run below similarity-only on a small set (~4436-4463); FreshStack shows no model winning
  everywhere. Fusion needs per-leg evidence (3.2).
- **A fixed fusion weight or RRF k.** `building-ai-agents` gives α ≈ 0.3-0.5 as "typical" for score
  fusion (~4938), `agentic-graphrag` prefers rank fusion for calibration reasons (~3051); neither gives
  a tuned k=60, and the two disagree on the family. Sweep on your own data.
- **"Put the important chunk first or last" (lost-in-the-middle reordering).** `building-ai-agents`
  recommends it (~5036-5047); Chroma's context-rot experiments found no consistent position effect
  (~3415). Not a reliable fix.
- **Reranking as a safe default.** The cited table shows a MiniLM MS-MARCO reranker lowering average
  quality (~5060); reranking also amplifies the distracting effect (~4024). Rerankers must be measured
  and probably swapped (6.2).
- **Bigger context windows replacing retrieval.** Dismissed across sources: context rot (ch 6), the
  1M-token vector-RAG baseline still losing on every non-trivial query type (`agentic-graphrag`
  ~507-511), "hard drives vs RAM" (ch 1). Though `beyond-naive-rag` ch 7 (~3519-3521) notes that for
  ~300 documents and low query volume, stuffing the context is fine; the design map, at 13k entries, is
  past that.
- **Graph databases or GraphRAG for this corpus.** `beyond-naive-rag` ch 7 says build a golden set first,
  a knowledge graph fits in a CSV or Postgres, and HNSW already gives graph-style neighbour expansion
  (3.5); `agentic-graphrag` argues the opposite for enterprise agents with transitive, temporal queries
  (~491-547), which is not the design map's query shape (single-directive lookup).
- **HyDE as a retrieval technique that always helps.** `building-ai-agents` scopes it to low-recall or
  domain-shifted cases (~4847) and warns expansion adds irrelevant documents (~4926);
  `beyond-naive-rag` reframes it as document enrichment (~2748). Use with a reranker and measure.
- **LLM judges as ground truth.** `agentic-graphrag` requires human calibration > 90% (~6678); Bourne's
  ragas insights say to vet synthetic sets by hand (~4538). Judged labels are a supplement to, not a
  replacement for, the human-labelled dev set.
- **A stored credibility or trust score.** OKF deliberately records signals and derives tiers at read
  time; a stored score "is subjective, unportable across consumers, and goes stale" (~540-545). Orbit's
  `confidence` is closer to a stated/inferred signal than a score and should stay that way.
- **Late interaction as a drop-in.** Its storage cost, vector-DB support and tooling are the stated
  reasons it is not mainstream (~2454-2460); the gain is real but requires a new index path (1.3).

## Minted tasks

Each candidate change with a measurement became a backlog task on 2026-10-22; the lessons it draws on are in
brackets. The research tasks run on the frozen map with the dev evaluator, so their figures sit beside the
published ones; the two feature tasks that change what agents see need no retrieval measurement.

- NF-MVIX27FWBWQC: evaluation that survives corpus growth: judgments keyed by entry content hash, per-batch
  known-item queries from distill-time `eval_queries`, pooled re-judging [8.1, 8.2, 8.4, 8.5].
- EN-MVIX27KK7JXB: the dev evaluator reports each leg, the best-of-legs ceiling and a fused recall@k ladder
  [3.2, 6.3]; the instrument the four RS tasks use.
- RS-MVIX27PJWTAO: field-level and richer embedding text [1.1, 1.2].
- RS-MVIX27UPZMT1: lexical coverage of every field, lexical-only code and book fields, phrase folding, a stemming
  arm [2.1, 2.2, 2.3, 2.4].
- RS-MVIX280KQR8R: domain filter before fusion, weighted RRF sweep, rerank-score cutoff [3.1, 3.3, 3.4].
- RS-MVIX286BB6JA: reranker input text and alternatives, recall ladder first [6.1, 6.2, 6.3].
- EN-MVIX28BVLXCC: search rows carry `applies_when`, `kind`, `confidence`; default five rows; tool text asks for
  directive-shaped queries; `directives` without a query is an index [4.1, 4.4, 5.1, 5.2, 5.3].
- NF-MVIX28HAS241: near-duplicate pass with `deprecated` and `duplicate_of`, OKF-style `generated`, `verified`,
  `status` and `stale_after` written by distill and repair, a query log [3.6, 6.5, 7.1, 7.2, 7.4, 7.5, 8.3].

Not minted, recorded here for a later pass: late-interaction retrieval (1.3), an embedding-model sweep and
fine-tuning (1.4), second-hop expansion (3.5), a `context` paragraph or instruction-aware retriever on the query
side (4.2, 4.3), an LLM reasoning reranker as a deep mode (6.4), per-claim citation ids (7.3), a FreshStack-lite
from real agent queries (8.3, which needs the query log first), paraphrase variance (8.6) and the retrieval-miss
versus use-miss split in the next catch study (8.7).
