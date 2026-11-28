# The design-map build: forty books distilled into the operator's map

DO-MV7HZXODYTXT, built 2026-10-14. The operator's converted book library (forty books) distilled, merged and written into
the map folder `designMap.dir` names, by the four-stage pipeline the design knowledge-base note describes and the pilot
(docs/research/design-map-pilot.md) prepared for: segment, distill, merge, write. The content lives outside Orbit; this
report is its record. Numbers below are those the shipped tools print for the map at the hash named here
(`orbit design-map lint`, `list --json`, `split`), produced by `ops/design_map.mjs` at commit bb97d33, with the
pipeline's own logs for cost and timing. The pipeline itself ran as scripts beside the map (segment, distill, lint,
merge, tighten, a driver); the Node port of those stages is NF-MV7HZXFISUYO and NF-MV7HZXJX16CC, whose task bodies
carry the lessons listed under "What the run taught".

## Sources and method

- **Library.** Forty converted books (Markdown or text, one file per book; fifteen with a `media/` folder), 33.7 million
  characters, about 8.4 million tokens. The run order was a fixed priority list, the books closest to Orbit's own work
  first (software design, distributed systems, reliability, testing, delivery), then the AI-engineering tier.
- **Segment.** Chapters detected by their printed forms (`# Chapter N`, a bare `Chapter N` with the title beneath,
  `Chapter N: Title` running headers taken at their first occurrence in sequence, `Topic N`); a chapter longer than
  60,000 characters windowed at headings outside fenced code, pieces under 8,000 characters joined to a neighbour;
  books with no detected chapters windowed from the end of their front matter. 820 segments; keys `<CODE>-<NN>`,
  `<CODE>-<NN><part letter>` for a split chapter, `<CODE>-S<nnn>` for a windowed book.
- **Distill.** One headless Sonnet turn per segment through the Claude CLI with a strict JSON schema, no tools but the
  structured-output tool, the segment's lines numbered as in the file (image-only lines dropped, fenced code collapsed
  after eight lines). Rules in the prompt: own words only, one idea per unit, six to twenty-four units per segment,
  the lines cited, the book shapes named (pattern sections, summary lists, tips, red flags, checklists, tables, worked
  examples, figures), word limits on every field. Four turns in parallel, a headroom gate that pauses while the
  account's five-hour window is above 90 percent or the seven-day window above 80, resumable per segment.
- **Lint.** Structural checks over the raw units (a directive, a check, a citation whose lines fall inside the segment,
  no duplicate codes) and a quotation detector (any twelve-word run shared verbatim with the segment).
- **Merge.** Clusters per domain by idf-weighted token overlap over title, slug and tags (threshold 0.4, at most twelve
  units); one turn per cluster of two or more units, which fuses identical ideas into one entry carrying every input's
  citation, keeps differing claims apart with a row in the domain's trade-off table, and leaves vocabulary neighbours
  alone; a result that drops, invents or duplicates an input code is refused and its units written one entry each.
- **Write.** Every unit field in the front matter, the long fields repeated in the body; `trade-offs/<domain>.md`;
  `index.json`; `map.json` with counts, cost, the hash and the held-out split. Four units failing the structural gates
  were refused at write time. Seventy-six directives over the forty-word limit were shortened by one small model turn
  each (Haiku, then Sonnet for the stubborn ones) and rewritten.
- **Verification.** `orbit design-map lint` over the folder: valid, 10,991 entries. `split --seed 20261014 --held-out 10`
  wrote the hash and the held-out list. The pre-registered rules of the design note hold: no model graded a unit; the
  gates are mechanical; the operator's reading sample is listed, provisional, never blocking.

## Counts

| Measure | Value |
|---|---|
| Segments | 820; 812 distilled, 3 index windows skipped by hand, 5 back-matter windows with no output |
| Raw units | 11,930 |
| Clusters | 9,044; 1,199 with two or more units (4,085 units in them); largest 12 |
| Entries | 10,991 |
| Entries merged from two or more sources | 776, citing up to five books |
| Disagreements, as trade-off rows | 137, in 12 tables |
| Refused at write | 4 (an empty check, a citation outside its segment, an unknown form, an empty directive) |
| Held out | 1,099 entries (10 percent, seed 20261014) |
| Map hash | `c34191b6b33fa168…` (shipped `split`, over the sorted entry files) |

By kind: rule 2,922; heuristic 2,578; pattern 2,292; trade-off 1,034; mechanism 849; definition 709; smell 340;
anti-pattern 267. By source form: prose 7,261; worked example 1,450; summary list 777; table 405; pattern section 369;
tip 333; checklist 246; red flag 85; figure 65. Confidence: stated 10,347; inferred 644.

By domain: ai-engineering-and-agents 1,620; process-and-delivery 1,555; architecture-and-boundaries 1,532;
reliability-and-operations 1,262; testing-and-verification 1,222; data-and-storage 813; code-design-and-refactoring
731; performance 575; interfaces-and-apis 521; security 511; distributed-coordination 381; concurrency 279.

By book: between 58 and 583 entries each; the five largest sources are the finance-LLM volume (583), Software
Engineering at Google (555), Designing Data-Intensive Applications (513), the knowledge-graphs volume (499) and
Establishing SRE Foundations (459). The full table is `per_book` in the map's `map.json`.

## Cost

Reported usage, notional (the turns ran under the operator's subscription, so these are the CLI's priced figures, not
money spent): distill USD 121.58 over 812 segments (about USD 0.15 a segment, USD 0.01 a unit; 40 to 90 seconds a
segment, 12.2 hours of turn time, about six hours of wall time with the gate's pauses); merge USD 34.06 over 1,199
turns (6 to 90 seconds each); tightening under USD 0.20. Total about USD 156. The measured rate is about USD 4 per
million input characters, three to four times the design note's projection, because the chapters are longer than
the trial's. The five-hour window reached its line three times and the run paused ten minutes at a time; the
seven-day window rose by about fifteen points. The operator removed the USD 60 cap on 2026-10-14 after reading the
rate ("infinite caps").

## Lint

- Raw units: 8 structural faults in 11,930 (two empty checks, one citation outside its segment, one unknown source
  form, four of them in the four refused units) and 77 twelve-word quotations, most of them lists of named terms
  (criteria buckets, axis names) rather than prose; the runs are listed in the map's `lint-raw.json`.
- Written map: the shipped lint found 4,346 code faults on first run, all one cause, the part letter a split chapter
  carries (BF-MV7TPEDLMCQR, fixed in the lint); then 76 directives over forty words, shortened; then valid.
- Clean Architecture's three last windows were the book's index (the segmenter looked for an index only in the last
  thirty percent of the file and this one began at 63 percent); they were marked skipped by hand and the 34-line
  conclusion went with them.

## Reading sample

Two entries per book, 80 in all, chosen with seed 20261014, listed in the map's `reading-sample.json` for the
operator's reading. Provisional judgments, never a gate; the first three per the list: ADP-08-MEMORY_SERVICE_ADD_SEARCH,
ADP-21C-CONTEXT_STAGING_AREA, AALM-S006-SUMMARIZATION_STRATEGY_SELECTION.

## Not covered

- Five back-matter windows with no output: a front-matter contents window, a "code bundle" chapter, two end windows
  of the knowledge-graphs volume, a references section (`distill-missing.json`). Adding them would mean a re-cluster;
  they wait for the next intake.
- The three index windows above, and with them one conclusion.
- The source classes the design note parks until the books land, now minted: IETF RFCs (NF-MV7VMKTF037Z),
  exemplary repositories (NF-MV7VMKXUY4JF), developer documentation and OpenAPI schemas (NF-MV7VML26VBAF), a project's
  linter and static-analysis configuration as a project-map intake (NF-MV7VML6J6AQS).
- Retrieval beyond the shipped BM25 search (EN-MV7QZUIXSKS1, landed): a hybrid embedding layer waits on the
  retrieval evaluation (RS-MV7QZUNAGBTT, NF-MV7QZURPHQJ9).
- The map is not yet in front of Orbit's agents: the Socrates profile rendered from it (EN-MV7VMKGA8TVN), the brief
  pointer and directives snippet (NF-MV7VMKKTYBF4), and the prospective measurement (RS-MV7VMKP250RA) are open.

## What the run taught

- Claude Code 2.1.299, installed by auto-update during the run, delivers schema output through an internal tool named
  `StructuredOutput`; `--tools ""` disables it too, so every schema'd turn ends `stop_reason: tool_use` with no payload.
  Name the tool. A tool-use stop without payload is a retryable error, not a content verdict.
- The CLI's binary is absent for about a second during its auto-update; twenty turns failed with "no such file" in
  two bursts. A thirty-second retry covers it.
- The headroom gate must pause, never stop, and a driver must repeat the distill pass until no segment lacks units,
  or the merge starts with silent holes.
- A merge result that drops or invents a code must be refused; thirteen clusters fell back to one entry per unit
  on the first pass and were re-merged.
- A write is the whole map: clear the previous entries first, or a refused or renamed entry leaves a stale file.
- Output tokens dominate cost; word limits on every field halved the cost per unit against the first schema.

## Claims

None about the map's effect on work. That is measured as the pilot did, prospectively, on the next program
(RS-MV7VMKP250RA), with the held-out split as the eval source; the shipped search's quality is measured by
RS-MV7QZUNAGBTT before any retrieval layer is added.

## Faithfulness repair, completion

CH-MVJFPQVA3UA7 records the operator's completed run on 2026-10-22 to 2026-10-23. The script's first pass on
2026-10-15 graded 5,430 of the first build's 10,991 entries before the Codex usage gate stopped it. The command
ported in NF-MV8S573UJCY5 resumed that copy and graded the remaining 5,561. From the installed copy, starting
about 11:40 UTC on 2026-10-22:

```sh
orbit design-map repair --dir ~/orbit-design-map --sources ~/orbit-sources \
  --out ~/orbit-design-map-v2 --provider codex --usage-stop 85
```

It reported 5,430 entries already processed and 5,561 to grade in 186 batches of 30, five in parallel. Wall time
was about eight hours. All batches ran: 185 succeeded and one failed with `batch 213: ERROR no structured reply`.
The successful batches graded 5,531 entries: keep 1,803, revise 3,717, drop 11; 31 fields refused and 5,503
`verified` events. No entry was skipped for missing sources. Codex's weekly window read 36 percent at the first
batch, reset during the run, and read 10 percent at the last; the reset means these readings do not measure the
run's total allowance consumption.

On 2026-10-23 the operator repeated the same command to resume the failed batch: 30 graded, keep 9, revise 21,
drop 0, verified 30, remaining 0. The weekly window moved from 10 to 11 percent during that retry.

After the retry, totals over the copy came from:

```sh
orbit design-map repair --stats --out ~/orbit-design-map-v2
```

| Measure | Completed total |
| --- | ---: |
| Batches reported | 367 (180 by the script, 187 by the command) |
| Entries processed | 10,991 |
| Kept (`keep`) | 3,534 |
| Revised (`revise`) | 7,437 |
| Dropped (`drop`) | 20 |
| Refused fields (`refused`) | 31 |
| Verified events (`verified`) | 5,533 |
| Entries skipped for missing sources (`no_source`) | 0 |

Grades: faithful 3,541, partial 7,118, contradicted 292, unsupported 40. Failure modes (an entry can have more
than one): strengthened-claim 4,172, invented-rationale 2,838, dropped-qualification 1,951, added-prescription
1,705, scope-generalization 1,074, dropped-exception 292, inference-as-stated 185, citation-span 184,
corrective-inference 102, other 100, merge-scope 56. These are the repair's grades, not a fresh independent audit
of the resulting wording. The 5,430 script-graded entries carry no `verified` event: the script predates those
fields, and the command stamps only entries it grades.

`lint --sources` over the finished copy found 47 twelve-word quotations: 30 in untouched first-build fields and
17 in fields the script revised on 2026-10-15. None came from the ported command, whose gate refused 31 fields.
The operator paraphrased all 47 with Haiku, preserving meaning and strength; the quotation gate re-verified
them, with two needing a second attempt. The before-and-after wording remains in the operator's job folder.
After this cleanup there were zero quotation faults, and plain `lint` was valid over 10,991 entries. Source lint
still flagged five citations with `no unambiguous originating segment`: their line ranges straddle two windows
under the current segmenter, a segmentation artefact left as is:

- `KGLA-S025-PAGERANK_QUALITY_OF_CONNECTIONS`
- `KGLA-S045-SURROUNDING_CONTEXTS_SHAPE_NETWORKS`
- `LEH-08B-AVOID_OVERENGINEERING_PROMPT_MODULE`
- `LLMF-08-CONSTRAIN_BEHAVIORAL_NUDGES`
- `SEAG-21A-SEMVER_OVERPROMISES_HYRUMS_LAW`

On 2026-10-23 the operator assembled the v2 copy, the RFC map and the batch-4 repaired map with both drop logs,
then swapped the result into the served path, following the [batch-4 assemble and swap](design-map-build-batch4.md#assemble-and-swap).
The command form was (the other input and staging paths are placeholders here):

```text
orbit design-map assemble --out <new map> ~/orbit-design-map-v2 <RFC map> <batch-4 repaired map> --drop-log ~/orbit-design-map-v2/repair/log.jsonl --drop-log <batch-4 repair log>
orbit design-map swap <new map> ~/orbit-design-map-live
```

The served map has **17,072 entries, hash `23718074`**, with embeddings current: v2 contributes 10,971 after
its 20 drops, RFC 2,077, and batch 4 contributes 4,024 after its 20 drops. The previous served map (17,083
entries, hash `9654ffee`) is kept beside it with a timestamp suffix.

Follow-ups: back-fill `verified` for the 5,430 script-graded entries from their batch records, and re-cite the
five straddling citations by their originating window.
