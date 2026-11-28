# Dispatch-time retrieval for task briefs

[Documentation index](../README.md)

RS-MVNHYCNVVTMR, from docs/research/design-map-consultation.md ("Brief-time retrieval", option R1). Protocol
registered on 2026-10-27 before any measurement; registration takes effect at this document's first commit.

## Question

Should a dispatched task's brief carry the top 3 entries of a search run at dispatch (R1: BM25 from the task's title,
summary and criteria, filtered to its routed domains), or keep today's R0 (the brief names the maps and the routed
query recipe; the agent searches)? This measures what R1 would add to the brief and how often its top 3 holds an
entry the task's own agent recorded under the consultation step, with R2 (one-shot hybrid with rerank) beside it.

## Registered materials

- **Retrieval**: production as RS-MVNG4HEFDNUH left it (docs/research/design-map-combined-retrieval.md: no candidate
  passed, defaults retained): `searchMap` in ops/design_map.mjs, BM25 over persisted postings for R1, BM25 and e5
  fused by reciprocal rank and reranked by MiniLM for R2, as `orbit design-map search --hybrid --rerank` runs it.
- **Maps**: the live design map and the live project map named in this repository's `.orbit/config.json`, read only.
  Their map hashes and the SHA-256 of each index file are recorded before the run and checked after it.
- **Population**: merged pull requests among the 500 most recent whose body has a `## Design map` section with at
  least one `<CODE>: applied` or `<CODE>: not applicable` line, whose head branch names a task, and whose task file
  existed on `main` just before the merge. A task landed by several PRs counts once, with every PR's record.
- **Sample**: the eligible tasks ordered by SHA-256 of `[20261027, <task id>]`, first 24
  (docs/research/design-map-brief-retrieval/sample.mjs writes sample.json; only PR numbers, commits, task ids and
  code/verdict pairs are kept, never PR text).
- **Query**: the task file as it stood before its PR merged (so no agent edit is read), parsed as the backlog CLI
  does; title, summary and each criterion's text joined by newlines, the text task_brief.mjs prints.
- **Filter**: design map, the task's routed domains (`taskDomains` in lib/design-map-routing.mjs: required by kind
  and type, plus canonical tags); a task with none routed searches all domains. Project map: unfiltered, as the
  brief's project step is.

## Registered measurements

Each task runs in its own fresh Node process, serially, on one workstation (measure.mjs):

1. **Brief**: `designMapConsultation` for the task, the design-map section today's brief renders, timed whole.
2. **Map reads**: one `readMap` per map, standing in for the read an R1 brief would share with step 1.
3. **R1 added time**: `searchMap` on each read map, BM25, top 10 kept; the added time is design plus project.
4. **R2 added time**: the same with `--hybrid --rerank`, one-shot (a provider process per call, no resident server).

Report p50, p95 and maximum over the 24 tasks (nearest rank). Timings are single-run, warm OS file cache.

**Relevance** is judged only against the task's record, located in the live map that holds each code (a code in
neither map is reported as missing and counts for no map):

- **top-3 applied hit**: the top 3 holds a code the agent recorded as `applied`, over tasks with one in that map;
- **top-3 recorded hit**: the top 3 holds any recorded code (applied or not applicable);
- **recorded slots**: of all top-3 slots, how many hold a recorded code (a lower bound on precision);
- **either map**: a task's 3 design plus 3 project slots hold an applied code from either map.

A slot holding an unrecorded entry is unjudged, not irrelevant: the agent recorded what it read, from its own
hybrid searches, so the record is biased toward entries hybrid search ranks well and understates what BM25 might
surface. No model or manual judgment is added after the results are seen.

## Registered decision rule

R1 is worth a registered delivery trial only if both hold: BM25's either-map top-3 applied hit reaches at least half
the tasks with an applied code, and R1's p95 added time is under 2 seconds. Otherwise R0 stays and R1 is not
trialled until retrieval improves. R2's figures inform, but do not decide, the R1 question.

## Results

Measured 2026-10-27T08:29:37Z to 08:47:29Z at registration commit `bbf8f3b`, one serial pass, on an Apple M1 Pro,
darwin 25.6.0, Node v26.10.0. All 24 tasks completed. Every brief rendered its `## Design map` section. Both maps
stayed byte-identical between tasks, and no index file changed during the run: design map 17,072 entries, hash
`92c315dd…cba12`; project map 6,053 entries, hash `2d06589e…b26ff`. Population: 40 eligible tasks from 41 recorded
PRs. One mint PR was excluded because its branch names no task. The sample has 12 bugfix, 7 feature, 4 ops-view and 1 docs
task; queries are 1,432 to 8,426 characters, with a median of 3,690. All 76
recorded codes are in a live map: 42 in the design map, 34 in the project map. The
[evidence](design-map-brief-retrieval/results.json) keeps every task's timings, top-10 lists, routed domains, query
hash and record.

### Added time

| Step (fresh process per task, ms) | p50 | p95 | max |
| --- | ---: | ---: | ---: |
| Brief section today | 10381 | 10723.6 | 12766.6 |
| R1 added (both maps) | 524 | 1320.5 | 1417.5 |
| R2 added (both maps) | 25608.9 | 27782 | 28523.8 |

R1's added time is the two `searchMap` calls on maps already read. Most of it is parsing the persisted postings
(`index-terms.json`, 4.5 MB design and 2.9 MB project) and hashing the map to check that they are current. The design
call has a p50 of 354.5 ms and the project call 169 ms. R1 does not add a map read, but only if it shares the brief's
own read. Today `designMapConsultation` does not return its maps, so a separate read would cost another 8.0 s at p50:
the design read took 4.0 to 6.9 s, and the project read, which trusts its validation record, took 2.2 to 4.6 s. R2,
run one-shot as the CLI runs it, starts an embedding and a rerank provider for each map. That more than triples the
brief.

### Top-3 relevance against the agents' records

| Arm | Map | top-3 applied hit | top-3 recorded hit | recorded slots |
| --- | --- | ---: | ---: | ---: |
| R1 BM25 | design | 2/20 | 2/21 | 2/72 |
| R1 BM25 | project | 3/18 | 4/23 | 4/72 |
| R2 hybrid | design | 1/20 | 1/21 | 1/72 |
| R2 hybrid | project | 0/18 | 2/23 | 2/72 |

| Arm | Map | top-3 applied hit (3 design + 3 project slots) |
| --- | --- | ---: |
| R1 BM25 | either | 5/23 |
| R2 hybrid | either | 1/23 |

R1's six injected slots held an entry the agent applied for 5 of the 23 tasks that applied one (22%). In all, 6 of
its 144 slots held any recorded entry. Widening to the top 10 raises this only to 8 of 23 tasks for BM25 and 5 of 23
for hybrid, so a longer injection would not fix it. R2 did worse on the same queries: 1 of 23. The agents found their entries with hybrid search, so the
mechanism is not hybrid itself. The likely cause is the query. A whole task (median 3,690 characters) given to a
dense encoder and a cross-encoder dilutes both; the agents ran short, focused queries. That cause is inferred, not
measured.

Leakage check: none of the 144 project top-3 slots cites the sampled task's own PR or task. The project hits are
therefore prior history, not the task's own outcome folded back into the map.

## Decision

**R1 is not worth a registered delivery trial.** Under the registered rule, BM25's either-map top-3 applied hit is
5/23, below the half (12/23) the rule requires, even though its added time (p95 1320.5 ms) is under the 2-second
bound. R0 stays: the brief keeps the routed recipe and the agent searches. A trial would put 3 to 6 entries the
agent did not use in front of it for most tasks. That is the noise EN-MV8S57WOV4AV removed.

Limits: this is one sample of 24 from 40 eligible tasks, one pass and one workstation. The judgment is against
records, not against what is relevant: an unrecorded slot is unjudged. Because agents record what their own searches
returned, the record favours hybrid ranks, yet hybrid still scored lower here. This finding does not cover a
short query built from a task (for example, the title alone) or a resident hybrid server (R3); neither was
registered. Either would need its own registered measurement, and retrieval improvement (consultation Stage 3)
should come first. (*Since measured, 2026-10-29:* two short queries, under [Short queries](#short-queries), did no
better.)

Reproduce from the repository root with the live maps configured (`gh` output for the first step):

```sh
gh pr list --state merged --limit 500 --json number,body,headRefName,mergeCommit > prs.json
node docs/research/design-map-brief-retrieval/sample.mjs prs.json sample.json
node docs/research/design-map-brief-retrieval/measure.mjs docs/research/design-map-brief-retrieval/sample.json results.json
node --test tests/design-map-brief-retrieval.test.mjs
```

The test recomputes every summary figure from the per-task evidence, checks the frozen sample's seeded order and
size, pins the routing this note relies on, and matches the tables above to the evidence.

## Short queries

RS-MVQIICEVFRR7. Protocol registered on 2026-10-29 before any short-query measurement; registration takes effect at
this section's first commit. The decision above inferred, without measuring it, that a whole task as the query
dilutes the e5 encoder and the MiniLM reranker. The limits above left a short query built from the task unmeasured.
This section measures two.

### Question

Does a short query built from the task lift the either-map top-3 applied hit to at least half the tasks with an
applied code, for BM25 or for one-shot hybrid with rerank?

### Registered materials

Everything registered above holds, except the query. The sample is the frozen one (sample.json: the same 24 tasks and
records). Each task file is read as it stood before its PR merged. The filter is the same: routed domains on the
design map, the project map unfiltered. Retrieval is production's, and the live maps are only read. They are the
maps of the run above. On 2026-10-29 their hashes are still design `92c315dd…cba12` and project `2d06589e…b26ff`.
Every index file the searches read (`index.json`, `index-terms.json`, `index-embeddings.json`, `map.json`) has the
SHA-256 recorded in results.json. Only each map's `index-validation.json` has been rewritten since, by a later
validation of the same hash.

Two query shapes per task, built by `QUERIES` in measure.mjs, and no other:

- **title**: the task's title alone;
- **lead**: the title, a newline, then the summary's first sentence (`firstSentence`). That sentence is taken from
  the summary's first paragraph, whitespace collapsed: everything up to the first `.`, `!` or `?` (with any closing
  quote, bracket or backtick) that a space or the paragraph's end follows. The summary is the task body as the
  backlog CLI parses it, the text the whole-task query began with.

Each shape runs both arms of the run above, so there are four: title BM25, title hybrid, lead BM25 and lead hybrid.
Hybrid is one-shot hybrid with rerank, as R2 was.

### Registered measurements

measure.mjs runs unchanged but for `--query <shape>`: one serial pass with `--query title`, then one with
`--query lead`. Each task runs in its own fresh Node process. Each pass times the brief, the two map reads, and BM25
and hybrid on both maps, keeping the top 10. The evidence goes to results-title.json and results-lead.json beside
results.json, which stays as it is. `judge` and `summarize` give every figure, in the form used for R1 and R2: per
map, the top-3 applied hit, top-3 recorded hit and recorded slots; the either-map top-3 applied hit; and the added
time at p50, p95 and maximum. Relevance is judged only against the agents' records, as above. There is no model
judge, no manual judgment and no provider turn.

A pass is void, and is rerun whole, if a map or index file changes during it, or if any search falls back: a
`design-map:` line on stderr, for BM25 alone or for fused order without rerank.

### Registered decision rule

An arm reopens dispatch-time injection if its either-map top-3 applied hit reaches at least half the tasks with an
applied code: 12 of 23, as above. The 2-second bound of the rule above still governs delivery. An arm that reopens
injection with a p95 added time under 2 seconds is the arm for a registered delivery trial. A hybrid arm that
reopens it at 2 seconds or over first needs a faster hybrid path (R3, a resident server) measured. If no arm reaches
12 of 23, dispatch-time injection stays closed until retrieval itself improves (docs/research/design-map-consultation.md,
Stage 3). This section starts no trial and changes no brief.

Reproduce from the repository root with the live maps configured:

```sh
node docs/research/design-map-brief-retrieval/measure.mjs --query title docs/research/design-map-brief-retrieval/sample.json results-title.json
node docs/research/design-map-brief-retrieval/measure.mjs --query lead docs/research/design-map-brief-retrieval/sample.json results-lead.json
```

### Short-query results

Measured 2026-10-29T04:00:01Z to 04:33:51Z at registration commit `0edf7d3`, the title pass then the lead pass, on
the workstation of the run above (Apple M1 Pro, darwin 25.6.0, Node v26.10.0). All 24 tasks completed in each pass,
every brief rendered its `## Design map` section, and no search wrote a fallback line to stderr. Both maps stayed
byte-identical between tasks, and no index file changed during either pass. The map hashes, and every index file
the searches read, match the run above. All 76 recorded codes are located as before: 42 in the design map, 34 in the
project map. The title queries are 45 to 106 characters, with a median of 68; the lead queries are 96 to 370
characters, with a median of 171. The whole-task query's median was 3,690. The evidence is
[results-title.json](design-map-brief-retrieval/results-title.json) and
[results-lead.json](design-map-brief-retrieval/results-lead.json), in the form of results.json.

| Step (fresh process per task, ms) | p50 | p95 | max |
| --- | ---: | ---: | ---: |
| Brief section today (title pass) | 8800.7 | 10138.2 | 10995 |
| Title BM25 added (both maps) | 506.5 | 940.3 | 1234 |
| Title hybrid added (both maps) | 25842.6 | 28657.9 | 30446.7 |
| Brief section today (lead pass) | 8427.1 | 9223.6 | 9323.3 |
| Lead BM25 added (both maps) | 515.5 | 1057 | 1340.7 |
| Lead hybrid added (both maps) | 24893.9 | 27795.9 | 29499.2 |

A short query does not change the cost. BM25 stays close to the whole-task R1 (p50 524 ms), because parsing the
postings dominates, not the query. One-shot hybrid stays close to R2 (p50 25.6 s), because starting the two
providers dominates. Both BM25 arms are under the 2-second bound; both hybrid arms are far over it.

| Arm | Map | top-3 applied hit | top-3 recorded hit | recorded slots |
| --- | --- | ---: | ---: | ---: |
| Title BM25 | design | 1/20 | 1/21 | 1/72 |
| Title BM25 | project | 3/18 | 3/23 | 3/72 |
| Title hybrid | design | 1/20 | 1/21 | 1/72 |
| Title hybrid | project | 2/18 | 3/23 | 3/72 |
| Lead BM25 | design | 0/20 | 0/21 | 0/72 |
| Lead BM25 | project | 2/18 | 2/23 | 2/72 |
| Lead hybrid | design | 1/20 | 1/21 | 1/72 |
| Lead hybrid | project | 1/18 | 2/23 | 2/72 |

| Arm | Map | top-3 applied hit (3 design + 3 project slots) |
| --- | --- | ---: |
| Title BM25 | either | 4/23 |
| Title hybrid | either | 3/23 |
| Lead BM25 | either | 2/23 |
| Lead hybrid | either | 2/23 |

Shortening the query did not lift relevance. The best short arm, title BM25, held an applied entry for 4 of the 23
tasks, one fewer than whole-task BM25 (5/23). Hybrid gained a little: 3 of 23 from the title and 2 from the lead,
against 1 from the whole task. Adding the summary's first sentence to the title lowered both arms. Widening to the
top 10 reaches only 7 of 23 (title BM25), 6 (title hybrid), 6 (lead BM25) and 5 (lead hybrid).

The arms hit different tasks. Counted after the fact, 9 of the 23 tasks get an applied entry from at least one of
the six arms (whole task, title and lead, each with BM25 and hybrid). So even picking the best arm for each task in
hindsight would stay under the bar. Leakage check, as above: none of the 288 project top-3 slots of the four short
arms cites the sampled task's own PR or task.

### Short-query decision

**No short-query arm reopens dispatch-time injection.** The registered rule needs at least 12 of 23. The best arm,
title BM25, reached 4. Dispatch-time injection therefore stays closed until retrieval itself improves
(docs/research/design-map-consultation.md, Stage 3). No delivery trial follows, and no brief changes.

Query length is not the main cause. Cutting the query to the title moved hybrid from 1 to 3 tasks, so a long query
does cost the encoder and reranker something. But no length tried here comes near what the agents found. What
differs is likely what the query says, not how long it is. The brief's recipe asks the agent to phrase each query,
after reading the code, as the directive it expects ("Prefer X over Y when Z"). A task's own words, long or short,
do not say that. This too is inferred, not measured.

Limits are those of the run above: one sample of 24, one pass per shape, one workstation, and judging against
records rather than relevance. The records come from the agents' hybrid searches, so they favour hybrid ranks, and
hybrid still reached at most 3 of 23. These two shapes are the only ones registered; any other would need its own
registration.
