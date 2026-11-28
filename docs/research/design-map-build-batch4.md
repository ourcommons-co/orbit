# Design-map intake, batch 4: fifteen books, the OKF spec and four pending books

[Documentation index](../README.md) · Design map: [DESIGN-MAP.md](../DESIGN-MAP.md) · First build:
[design-map-build.md](design-map-build.md) · Lessons from the RAG sources: [design-map-rag-lessons.md](design-map-rag-lessons.md)

The fourth intake into the served design map, run on 2026-10-22. It records what was converted, how each source
was segmented and probed, which books were distilled under a rule fixed before the probe ran, what the build,
the faithfulness repair and the swap produced, and what the intake cost.

## Sources

Sixteen new sources and the four books converted after the first build but never distilled. Codes were
registered in the segmenter's table before segmentation (PR #580), so they are fixed.

| Code | Slug | Source | Group |
| --- | --- | --- | --- |
| AAPM | agentic-architectural-patterns | Agentic Architectural Patterns for Building Multi-Agent Systems (2026), EPUB | agents |
| AGR | agentic-graphrag | Agentic GraphRAG (2026), EPUB | rag |
| AAC | ai-assisted-coding | AI-Assisted Coding (2025), PDF | coding |
| AAPT | ai-assisted-programming-planning-coding-testing | AI-assisted Programming for Better Planning, Coding, Testing (2024), EPUB | coding |
| AAPW | ai-assisted-programming-web-ml | AI-assisted Programming for Web and Machine Learning (2026), PDF | coding |
| AIST | ai-and-software-testing | Artificial Intelligence and Software Testing (2022), EPUB | testing |
| BNR | beyond-naive-rag | Beyond Naive RAG: Practical Advanced Methods (2026), PDF | rag |
| BVC | beyond-vibe-coding | Beyond Vibe Coding (2025), azw3 | coding |
| BAKG | building-ai-agents-rag-knowledge-graphs | Building AI Agents with LLMs, RAG, and Knowledge Graphs (2025), PDF | rag |
| CR | code-revealed | Code Revealed (2026), EPUB | coding |
| MSEC | modern-software-engineering-with-codex | Modern Software Engineering with Codex (2026), PDF | coding |
| STGA | software-testing-with-generative-ai | Software Testing with Generative AI (2024), EPUB | testing |
| AAEG | ai-agent-engineers-guide | The AI Agent Engineer's Guide: 60 Patterns (2026), PDF | agents |
| UDGR | unlocking-data-with-generative-ai-and-rag | Unlocking Data with Generative AI and RAG (2025), EPUB | rag |
| VDEA | vector-databases-for-enterprise-ai | Vector Databases for Enterprise AI Semantic Retrieval (2026), PDF, 51 pages | rag |
| OKF | open-knowledge-format | Open Knowledge Format README and SPEC v0.2 (repository archive) | corpus structure |
| GAA | grokking-ai-algorithms | pending from the first build | ai |
| DSSLM | domain-specific-small-language-models | pending from the first build | ai |
| QFI | quantization-and-fast-inference | pending from the first build; MEAP, chapters 1–4 | ai |
| UXAI | ux-for-ai | pending from the first build | interfaces |

## Conversion

One Markdown file per source under the sources folder, with a `CONVERSION.md` recording the tool, version,
date, coverage and the source's SHA-256, as the first build did.

- EPUB: pandoc 3.x to GitHub-flavoured Markdown **with raw HTML stripped** (`-t gfm-raw_html`). The first pass
  kept raw HTML, and the Kobo-flavoured EPUBs wrap every sentence in `<span>` elements: the multi-agent patterns
  book came out at 4.0 million characters, its table of contents (a list of `Chapter N:` links) was detected as
  the chapters, and the segmenter cut the body at the contents' "Index" link, keeping 7 percent of the book.
  Re-converting the nine pandoc sources with raw HTML stripped brought that book to 1.2 million characters and
  removed every span and div from all nine; no book had been distilled, so the line-number citations were
  unaffected.
- PDF: PyMuPDF4LLM 1.28.2 (PyMuPDF 1.28.2) in a scratch virtual environment, page separators and extracted
  images, OCR on image-only pages. The 200-page Beyond Naive RAG is an annotated presentation (slides with OCR'd
  picture text and timestamped narration), so its 193k characters carry more noise than a textbook's.
- azw3 (Beyond Vibe Coding): calibre `ebook-convert` to EPUB, then the EPUB route.
- OKF: README.md and SPEC.md concatenated under one heading each; no conversion.

## Segmentation

`orbit design-map segment` over the whole library: 60 books, 1,115 segments. The first run exposed a segmenter
fault on three new sources: the back-matter cut matched a mid-book "Glossary of evolutionary-algorithm terms"
heading at 27 percent of grokking-ai-algorithms, a prose line beginning "Index files" at 62 percent of the OKF
spec, and a wrapped URL ending in `glossary/#r` at 75 percent of the testing book. The cut now needs a heading or
a bare line of at most 60 characters in the second half of the file (PR #580); the existing fixture, an INDEX
line at 63 percent, still cuts. After the fix and the re-conversion, segment coverage of each source's characters
is 73–100 percent; the 73 percent is the Codex book, whose last 44 percent is a glossary and FAQ, cut correctly.

| Code | Detector | Chapters | Segments | Characters | Coverage |
| --- | --- | ---: | ---: | ---: | ---: |
| AAPM | windows | 0 | 19 | 1,072,329 | 0.89 |
| AGR | heading | 8 | 16 | 786,211 | 0.83 |
| AAC | windows | 0 | 13 | 736,717 | 0.97 |
| AAPT | heading | 10 | 10 | 365,463 | 0.85 |
| AAPW | heading | 11 | 23 | 1,031,113 | 0.94 |
| AIST | windows | 0 | 6 | 324,539 | 0.86 |
| BNR | windows | 0 | 4 | 184,173 | 0.96 |
| BVC | heading | 11 | 13 | 511,051 | 0.77 |
| BAKG | windows | 0 | 22 | 1,229,518 | 0.96 |
| CR | heading | 7 | 11 | 483,111 | 0.91 |
| MSEC | windows | 0 | 5 | 271,116 | 0.73 |
| STGA | windows | 0 | 8 | 421,883 | 0.89 |
| AAEG | heading | 19 | 26 | 804,730 | 0.96 |
| UDGR | windows | 0 | 20 | 1,118,071 | 0.95 |
| VDEA | heading | 5 | 5 | 65,137 | 0.87 |
| OKF | windows | 0 | 1 | 47,521 | 1.00 |
| GAA | windows | 0 | 24 | 1,121,427 | 0.94 |
| DSSLM | windows | 0 | 22 | 1,003,796 | 0.97 |
| QFI | windows | 0 | 8 | 430,304 | 1.00 |
| UXAI | windows | 0 | 14 | 765,158 | 0.89 |

`windows` is normal for a book without literal `Chapter N` marks; the characters column is the segmented text.
Total: 290 segments, 14.9 million characters.

## Probe and triage

Rule, fixed before the probe ran: distill a book when its additive ratio is at least 0.4, or when it is one of the
five RAG/corpus books or the OKF spec (the inputs of the lessons review); the four pending books go through the
same rule. Books below the line stay converted but undistilled, with the reason recorded here.

Probe: two mid-book segments per book (one for the single-segment OKF), 39 distill turns, 685 units, USD 7.84
notional, no errors; the Claude 7-day window moved from 52 to 55 percent. Each unit's entry text (title,
directive, applies_when, tags, the text the live map embeds) was embedded with the served model (e5-base-v2,
passage prefix) and compared by cosine with every live entry (13,059, hash fa05ef33).

Threshold calibration, done by reading pairs before fixing the threshold: at 0.92 and above the pairs are the same
rule (a VDEA unit on embedding queries with the model used for stored vectors against `AALM-S013-EMBEDDING_MODEL_CONSISTENCY`
at 0.965; a BNR bi-encoder versus cross-encoder unit against `BRAS-S011-BI_ENCODER_VS_CROSS_ENCODER` at 0.933; an
AIST chaos-experiment unit against `ASPH-S005-CHAOS_ENGINEERING_HYPOTHESIS_LOOP` at 0.940). Between 0.90 and 0.92 the
pairs are related but distinct rules (a human escalation path against escalating unmet goals, 0.907; a retry on
an expired token against RFC 6750's client-may-retry, 0.901). Below 0.90 they are different rules. The first
pass used 0.90 and put 90 percent of units in a "borderline" band, which showed that 0.85–0.90 is the ordinary
distance between unrelated same-domain texts for this model; the probe was re-run at 0.92 (duplicate) and 0.90
(borderline). Both runs are kept beside this note's working files.

| Code | Units | Duplicate (≥ 0.92) | Borderline (0.90–0.92) | Additive | Ratio |
| --- | ---: | ---: | ---: | ---: | ---: |
| AAPM | 41 | 0 | 2 | 39 | 1.000 |
| AGR | 31 | 0 | 2 | 29 | 1.000 |
| AAEG | 34 | 0 | 1 | 33 | 1.000 |
| AIST | 44 | 2 | 2 | 40 | 0.955 |
| AAC | 39 | 0 | 5 | 34 | 1.000 |
| AAPT | 32 | 0 | 2 | 30 | 1.000 |
| AAPW | 28 | 0 | 2 | 26 | 1.000 |
| BNR | 34 | 3 | 2 | 29 | 0.912 |
| BVC | 45 | 0 | 8 | 37 | 1.000 |
| BAKG | 38 | 2 | 6 | 30 | 0.947 |
| CR | 32 | 0 | 4 | 28 | 1.000 |
| DSSLM | 10 | 0 | 3 | 7 | 1.000 |
| GAA | 32 | 0 | 2 | 30 | 1.000 |
| MSEC | 52 | 3 | 11 | 38 | 0.942 |
| OKF | 21 | 0 | 1 | 20 | 1.000 |
| QFI | 37 | 0 | 1 | 36 | 1.000 |
| STGA | 37 | 1 | 9 | 27 | 0.973 |
| UDGR | 37 | 2 | 7 | 28 | 0.946 |
| UXAI | 35 | 0 | 0 | 35 | 1.000 |
| VDEA | 26 | 3 | 5 | 18 | 0.885 |

Sixteen of 685 units (2.3 percent) have a same-rule twin in the live map; every book clears the 0.4 line, so all
twenty were distilled. The rule was not moved after the data came in. What the probe cannot say is whether a
book's material is *useful* to Orbit's agents, only whether it is already there; four books are flagged here as
low fit by their subject (GAA, classic AI algorithms; QFI, inference quantization; DSSLM, small language models;
MSEC, a thin tool manual padded with a glossary and FAQ) and can be dropped at assemble time with a drop list if
the operator prefers a leaner map.

Per-book judgment (two lines each, from the survey and the probe units):

- AAPM: textbook on multi-agent architecture; orchestration, conflict resolution, compliance monitoring. Fits ai-engineering-and-agents.
- AGR: GraphRAG and agent tooling; entity resolution, tool registries, skills with quality gates. Fits ai-engineering-and-agents and data-and-storage.
- AAC: practical assistant use; prompts, review, testing with assistants. Fits process-and-delivery.
- AAPT: planning, coding and testing with assistants; 2024, some tool-specific material. Fits process-and-delivery.
- AAPW: a long textbook with worked web and ML examples; much code. Lower density of rules per character.
- AIST: AI testing fundamentals and testing AI systems; bias, oracles, chaos experiments. Fits testing-and-verification.
- BNR: retrieval beyond naive RAG; rerankers, late interaction, evaluation. Fits ai-engineering-and-agents; noisy OCR.
- BVC: the AI-era developer's habits; review, specification, verification. Fits process-and-delivery.
- BAKG: agents with RAG and knowledge graphs; query transformation, reranking tables. Fits ai-engineering-and-agents.
- CR: code reading and structure; fits code-design-and-refactoring.
- MSEC: thin; glossary and FAQ are 44 percent of the file. Low fit.
- STGA: testing with generative AI; test design, data generation, oracles. Fits testing-and-verification.
- AAEG: sixty agent patterns; evaluation, failure handling, human in the loop. Fits ai-engineering-and-agents.
- UDGR: RAG end to end with labs; chunking, hybrid search, ragas evaluation. Fits ai-engineering-and-agents.
- VDEA: short report; filters, thresholds, observability, lineage. Fits data-and-storage.
- OKF: a spec; provenance, trust, lifecycle, index files. Fits data-and-storage and architecture-and-boundaries.
- GAA: classic AI algorithms (search, evolutionary, swarm). Low fit for a software-design map.
- DSSLM: small language models; training and deployment. Low fit.
- QFI: quantization and fast inference; partial MEAP. Low fit.
- UXAI: UX for AI products; fits interfaces-and-apis.

## Build

**Distill** (`orbit design-map distill`, sonnet, parallel 4, the 39 probe results reused): 270 segments, 272
turns, 4,445 units, USD 49.81 notional in about 85 minutes of wall time; the Claude 7-day window moved from 55 to
62 percent and the 5-hour window peaked at 46 percent, never reaching the gate. Two turns were refused because
the model cited lines outside its window (UDGR-S017, AAPW-10A); both succeeded on a retry. Fourteen segments
produced no units by design: thirteen code-only windows in the small-language-models book and the UX book's
references list. Units per book:

| Code | Segments | Units | USD |
| --- | ---: | ---: | ---: |
| AAEG | 26 | 449 | 4.10 |
| BAKG | 22 | 393 | 4.28 |
| AAPW | 23 | 354 | 4.29 |
| GAA | 24 | 346 | 3.64 |
| UDGR | 20 | 339 | 3.92 |
| AGR | 16 | 320 | 3.17 |
| AAPM | 19 | 315 | 3.36 |
| AAC | 13 | 261 | 3.45 |
| BVC | 13 | 252 | 3.04 |
| UXAI | 14 | 227 | 3.03 |
| CR | 11 | 214 | 2.55 |
| AAPT | 10 | 170 | 1.79 |
| STGA | 8 | 150 | 1.43 |
| QFI | 8 | 135 | 1.71 |
| DSSLM | 22 | 131 | 1.60 |
| MSEC | 5 | 129 | 1.39 |
| AIST | 6 | 103 | 1.32 |
| BNR | 4 | 70 | 0.82 |
| VDEA | 5 | 66 | 0.63 |
| OKF | 1 | 21 | 0.28 |

About USD 3.3 per million characters, in line with the first build's USD 4; the per-unit cost is USD 0.011.

**Merge and lint** (`orbit design-map merge --mixed-models`, haiku turns, sonnet units): four passes, 651 turns,
USD 1.55 notional, about 25 minutes of turns. The first pass refused to publish because 16 units (0.36 percent)
carried a run of twelve or more source words (9 in a section field, 4 in a directive, 2 in a rationale, one
named twice); they were set aside into `merge-refused.json` beside a filtered raw copy, the recovery
EN-MV8S57DIMHFW brings into the tooling, and no shortening pass was run on them. The second pass refused on
eleven pass-through directives of 41–53 words; a haiku rewrite brought each to 40 words with the before-and-after
logged, the same tighten step the first build used. The third pass published; a fourth retried the clusters
whose merge reply the gate rejected (43 on the first pass, then 23, 13 and 7: "canonical code must be first
input", a reply that names the wrong code as canonical). The seven clusters that never merged publish their 42
units unmerged, so a few within-batch near-duplicates survive; nothing is lost. Lint with `--sources`: valid,
4,044 entries, hash a0b24546.

Entries: 4,044 from 4,429 units (288 entries merged from more than one unit); 3,768 stated and 276 inferred
confidence. By kind: heuristic 1,040, rule 977, pattern 900, trade-off 348, mechanism 293, definition 218, smell
158, anti-pattern 110. By domain: ai-engineering-and-agents 1,602, testing-and-verification 414,
reliability-and-operations 345, process-and-delivery 333, performance 297, architecture-and-boundaries 286,
data-and-storage 249, security 227, interfaces-and-apis 152, code-design-and-refactoring 87,
distributed-coordination 36, concurrency 16. By book: AAEG 409, BAKG 357, AAPW 327, GAA 307, UDGR 300, AGR 297,
AAPM 292, AAC 249, UXAI 219, BVC 217, CR 192, AAPT 158, STGA 133, QFI 125, DSSLM 111, MSEC 104, AIST 99, BNR 67,
VDEA 61, OKF 20.

## Faithfulness repair

`tools/repair.py` (headless Codex, batches of 30, five in parallel, the rubric from the paired re-audit) over all
4,044 entries into a copy: 135 batches, about 5 hours of wall time (batches took 400–1,000 s, against a median of
261 s in the first run), no errors or rate limits; the Codex weekly window moved from 10 to 34 percent, about 0.6
points per 100 entries.

Decisions: revise 2,618, keep 1,406, drop 20 (the drops are in `repaired/repair/log.jsonl` as `action: drop`
and are left out at assembly). Grades: faithful 1,415 (35 percent), partial 2,530, contradicted 69, unsupported
30. Modes: strengthened claim 1,341, invented rationale 1,018, added prescription 869, dropped qualification 551,
scope generalization 421, corrective inference 95, inference as stated 78, dropped exception 64, citation span
47, other 36, merge scope 12. The profile matches the first build's audit; the batch is, if anything, more
prone to strengthened claims and invented rationales than the first forty books, which is what one would expect
from practitioner books about AI that argue rather than describe.

Two faults in the script surfaced on this batch, both recorded for the port (NF-MV8S573UJCY5):

- The script replaces a revised field by substituting its first front-matter line, but the Node map writer folds a
  long scalar over indented continuation lines, so 2,545 revised entries kept orphaned continuation text and
  failed to parse. The repaired copy was rebuilt from the built map plus the batch records' `after` fields with
  the Node serializer (`rebuild_repaired.mjs` beside this note's working files), which reproduced the 2,618
  revisions (4,462 field changes) and 1,406 keeps exactly. The port must write entries with the map's own
  serializer.
- Six revisions restored the source's wording closely enough to reproduce a run of twelve source words, which the
  quotation gate refuses (four directives, two rationales). Each field was paraphrased once with haiku, keeping
  the claim's strength, and the gate confirmed the fix; before-and-after are logged. The port's rubric should
  tell the grader that a revision may not copy twelve consecutive source words.

After both, `lint --sources` on the repaired copy: valid, 4,044 entries.

## Assemble and swap

`orbit design-map assemble` (PR #580) over three inputs with both drop logs, then `swap`, at 09:37–09:42 UTC:

| Input | Hash | Entries | Dropped by its log |
| --- | --- | ---: | ---: |
| `orbit-design-map-v2` (books, half repaired) | c34191b6 | 10,982 | 9 |
| RFC map | 3c191bfb | 2,077 | 0 |
| batch-4 repaired | a0b24546 | 4,024 | 20 |

Served map: 17,083 entries, hash 9654ffee, split with seed 20261014 and 10 percent held out (1,708 codes),
embedded with intfloat/e5-base-v2 in about 4 minutes (the whole assemble took 4m14s), lint valid; the previous
map is kept beside it as `orbit-design-map-live-prev-20261022T094156`. The config path did not change. Running
MCP servers snapshot the map when they start, so a session that was open before the swap keeps the old map until
it restarts; the `get` fix for RFC codes reaches the registered server, which runs from the installed copy, after
the next `orbit update`.

## Retrieval spot check across the swap

Twenty fixed queries, run with hybrid search and the reranker on the served map before and after the swap: ten
from the dev set (every thirtieth, one per domain) with their target codes, and ten written for batch-4 material
with the batch-4 codes they should surface. The dev evaluator cannot score the served map (it is pinned to the
frozen original's hash), which NF-MVIX27FWBWQC addresses; this check only shows whether known targets moved.

Before the swap (live map fa05ef33, 13,059 entries): six of the ten dev targets ranked in the top 20 (ranks 1, 3,
7, 1, 1, 3 for d091, d121, d151, d211, d241, d271); d001, d031, d061 and d181 did not. The ten batch-4 questions
found adjacent live entries (hybrid-search RRF, query expansion, GraphRAG relationships, agent hand-offs), none
from batch 4.

After the swap (served map 9654ffee, 17,083 entries): the same six dev targets rank, at 1, 4, 10, 1, 1 and 3
(d121 moved from 3 to 4 and d151 from 7 to 10, with batch-4 entries taking the places above them), and the four
misses are still misses. All ten batch-4 questions now surface a batch-4 entry in the top ten: b401 query
rewriting at 1 (UDGR-S015), b402 graph versus chunk retrieval at 2 (AGR-01), b403 retrieval evaluation sets at 1
(BNR-S001), b404 trust and staleness metadata at 8 (AAPM-S008), b405 hybrid fusion at 1 (UDGR-S008), b406 reading
before changing at 5, b407 reviewing AI code at 1 (BVC-01B), b408 test generation at 6 (AAC-S005), b409 multi-agent
shared state at 4 (CR-07A), b410 coding-assistant prompts at 2 (STGA-S003). The rank tables (`spot_pre.json` and
`spot_post.json`) and the 20 queries (`spot_queries.json`) are not committed, so this spot check cannot be
re-run from the repository.

What this does and does not show: the new material is reachable for the questions it was brought in for, and the
old targets that were reachable still are, two of them a few places lower. It is twenty queries, not an
evaluation; the growth-tolerant evaluator (NF-MVIX27FWBWQC) is what would turn it into one.

## Costs

| Stage | Provider | Notional USD | Window movement | Wall time |
| --- | --- | ---: | --- | --- |
| Probe distill (39 segments) | Claude, sonnet | 7.84 | 7d 52 → 55 | ~25 min |
| Full distill (231 + 2 retried segments) | Claude, sonnet | 42.27 | 7d 55 → 62 | ~85 min |
| Merge (4 passes, 651 turns) + tighten (11 haiku turns) + paraphrase (6 haiku turns) | Claude, haiku | ~1.60 | 7d 62 → 63 | ~30 min |
| Faithfulness repair (135 batches) | Codex | n/a | weekly 10 → 34 | ~5 h |
| Assemble: split, embed, lint | local | 0 | — | 4 min |

Claude notional total USD 51.7; the 7-day window moved 11 points (52 to 63) and resets 26 Oct. Codex used 24
points of its weekly window. Conversion (pandoc, calibre, PyMuPDF4LLM) and the duplicate probe ran locally.
End to end, from the first conversion to the swap: about twelve hours, most of it the repair.
