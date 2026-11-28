# Cold project-map retrieval

[Documentation index](../README.md)

Task `BF-MVOJTWXUUT3B`, measured 2026-10-26 against parent
`ef1c5a426866a1bb70ee2dd45f715f2886603d78`.

The project reader's generality scans dominate cold loading. `readMap` scans
both the decoded unit (through `projectUnitFaults`) and the original Markdown.
Both are necessary: YAML escapes can conceal prohibited decoded content, while
rendered prose can contain content absent from front matter. The old scanner
recomputed SHA-256 for every word and every long-name window, including identical
candidates within and across those two representations and other entries.

A 128-entry synthetic stage profile (298,200 Markdown bytes) measured:

| Stage | Parent, ms |
| --- | ---: |
| YAML parsing | 41.247 |
| `projectUnitFaults`, including its scan | 273.548 |
| JSON scan alone, measured separately | 267.361 |
| Raw Markdown scan | 221.091 |
| Term index construction | 10.247 |

The standalone JSON scan explains almost all unit-validation time; it is part
of that validation, so those two rows must not be added. The fresh MCP process
below also spends far longer loading the smaller project corpus than the design
corpus. Together these confirm the hypothesis rather than attributing the gap to
model startup or index construction.

## Repair and boundaries

`createTextScanner` shares a memo of pure SHA-256 computations for one `readMap`
invocation. It retains at most 16,384 candidate/digest pairs, with candidate keys
at most 64 characters; longer words are hashed without retention. At capacity,
the memo clears before inserting another candidate. The digest is fixed-length.
The scanner becomes unreachable when the synchronous read returns, including
faulted reads. No cache is persisted and no cache survives between map loads.

Every candidate still goes through the same denylist lookup. Every line still
gets the home-folder and secret checks. The reader still opens, parses and
validates every current entry; `get` still returns only the bytes it validated.
An existing searcher retains its original validated snapshot. No timeout, entry
cache, metadata freshness shortcut or integrity check changed.

## Boundary narrowed by T-MVP6HLRJ45LB (2026-10-26)

The "no cache is persisted" boundary above was narrowed by task `T-MVP6HLRJ45LB`
(docs/DESIGN-MAP.md, Validation record). The build commands (`hash`, `split`,
`embed`, `setup`, a study snapshot and the project map's `refresh` publication)
now write `index-validation.json` beside the map: the map hash of the bytes they
read in full and a digest of the scanner's denylist and version. A fresh read
still opens, parses and structurally checks every current entry and hashes
every byte; it skips the generality scan only when that hash and digest match
the record. `get` scans the one entry it returns whenever the read trusted the
record, so returned content is always scanned by the returning process. Reads
never write the record.

Why: the dispatch brief (docs/research/dispatch-brief-latency.md) and the first
cold search spend their wait in this scan, repeated on every fresh read of
unchanged bytes, and the pending map studies need the maps reachable at dispatch
and at the first search. The scan at read time guarded against the builder's
mistakes, not against write access: whoever can forge the record can write the
entries, and the per-read hash is what makes the record trustworthy. The map's
own entries place a derived value that is read often and expensive to recompute
with its writer, keyed by content and rules version, as this map already keeps
`index.json`, `index-terms.json` and `index-embeddings.json`. The bounded memo,
the symlink refusals and the companion refusal cases above are unchanged; the
`validation record:` tests in tests/design-map.test.mjs and
tests/design-map-mcp.test.mjs pin the new rule, counting SHA-256 work as the
`project-map cold retrieval:` tests do. The helper below writes the record when
it builds its maps; `--no-record` measures the full-scan path.

## Parse taken from the entries file by T-MVP7HQFGBQ6A (2026-10-29)

Task `T-MVP7HQFGBQ6A` narrowed the boundary once more (docs/DESIGN-MAP.md,
Validation record). The record is now version 2 and also carries `entries_hash`,
the fingerprint of the entries its build wrote to `index.json`. A fresh read
still opens and hashes every entry byte and refuses links and special files;
when the record is current and `index.json` is a regular unlinked file whose
fingerprint is the record's, the read takes the parsed entries from it instead
of parsing each entry's YAML and checking its structure. A missing, linked,
malformed or mismatched `index.json`, or a version 1 record, means the parse and
structural checks as before; `get` still scans the one entry it returns. The
`entries file:` tests in tests/design-map.test.mjs and
tests/design-map-mcp.test.mjs pin it, counting YAML `parse` calls per read.

Measured with `node tests/helpers/project-map-benchmark.mjs` on the default
corpus (map hashes as in the table above), Apple M1 Pro, arm64, Darwin 25.6.0,
Node v26.10.0, one run each, on a shared machine with load averages about 45 to
50, so the absolute figures run high against the 2026-10-26 tables. The helper
now builds each map's indexes as `hash` does; `--no-entries-file` leaves an
`index.json` that names no entries, which is the T-MVP6HLRJ45LB path (record for
the scan, YAML parse on every read).

| Operation | Record only, ms | Record and entries file, ms |
| --- | ---: | ---: |
| Cold combined search | 13,024.298 | 4,373.308 |
| Resident project search | 14.147 | 19.768 |
| Resident design search | 36.408 | 51.401 |
| Fresh project get | 2,627.082 | 511.317 |
| Fresh design get | 10,264.691 | 1,034.048 |
| Entire process | 26,131.466 | 6,823.640 |

A fresh `get` is now the walk and hash of the map's files plus reading
`index.json`; the cold combined search additionally builds both resident
searchers (term index, embeddings and the confined model workers).

## Reproduce the latency experiment

From a development checkout with dependencies installed:

```sh
node tests/helpers/project-map-benchmark.mjs
node tests/helpers/project-map-benchmark.mjs --diverse --revision ef1c5a426866a1bb70ee2dd45f715f2886603d78
node tests/helpers/project-map-benchmark.mjs --diverse
```

The helper creates temporary HOME, maps and Python runtime, then starts a new
process through the real MCP stdio entry point. It removes the fixture afterward.
It needs Python and the same OS confinement used by MCP (Seatbelt on macOS or
Bubblewrap on Linux). Arguments optionally override project and design counts.
`--revision` materializes that commit's runtime into the temporary fixture with
`git archive`; it does not switch branches or read another worktree. `--diverse`
varies synthetic sentences, gives each project citation a unique commit, and
renders all prose/detail fields in the body to exercise memo turnover.

The corpus generator uses synthetic decisions, required detail fields, immutable
task citations, front matter and rendered prose; it contains no operator history.
It writes valid term and binary vector indexes before timing. Deterministic
two-dimensional encoder and constant-score reranker doubles run in the actual
confined adapters; there is no download, embedding generation or provider quota.
The helper rejects any runtime warning or lexical/rerank fallback.

Environment: Apple M1 Pro, arm64, Darwin 25.3.0, Node v26.3.0. Both measurements
use the same machine, generator and corpus hashes. Each run has a fresh MCP
process; OS filesystem caches are not flushed. The first combined search
constructs both searchers; the next two searches use resident state; each `get`
loads and validates current files again. The log measures individual tool calls,
and process elapsed time additionally includes initialization and shutdown.

| Workload | Entries | Markdown bytes | Map hash |
| --- | ---: | ---: | --- |
| Project | 6,053 | 14,161,924 | `2ed150ae4ff7bacd750b7ba1327ee11c0abdac1375bee6c9296a16a0da4a33f5` |
| Design | 17,072 | 27,266,508 | `f93fa7d4542594d1774f598af4eba5e21bf6f46f18af9a09ca0515a0e9c93193` |

| Operation | Parent, ms | Repaired, ms |
| --- | ---: | ---: |
| Cold combined search | 36,298.301 | 12,334.890 |
| Resident project search | 7.617 | 6.945 |
| Resident design search | 23.807 | 19.205 |
| Fresh project get | 30,259.264 | 7,816.890 |
| Fresh design get | 4,267.002 | 4,006.754 |
| Entire process | 71,091.543 | 24,321.569 |

Combined cold search improves 66%; project get improves 74%. The representative
combined search is below the original 60-second client deadline without changing
timeouts. This isolates reader cost; it does **not** claim that model startup,
inference, vocabulary distribution or exact latency match the live corpus. The
parent's live 68,538.935 ms observation and this synthetic 36,298.301 ms result
are different workloads, not interchangeable before measurements. A live
post-installation latency measurement remains an operator observation.

### Diverse corpus control

An independent review identified that repeated prose in the first fixture favors
cross-entry memo hits. The `--diverse` control adds varied synthetic sentences,
unique 40-hex citation commits, and complete rendered prose/details. Its first
128 project entries already contain 52,048 distinct whole-word/long-window
candidates across front matter and serialized units, exceeding the 16,384-entry
memo cap. The memo therefore turns over instead of retaining the whole corpus.
The same fresh-process protocol and environment produced:

| Workload | Entries | Markdown bytes | Map hash |
| --- | ---: | ---: | --- |
| Project | 6,053 | 28,483,307 | `ea638830d0b2d8fbb09dc26fec21671e3756fe8407e89b67e06f858bff312ab2` |
| Design | 17,072 | 51,879,182 | `1e8e1d62ffa72f06b0c8f3c74079d0491764b916cc91335a71a7d441f8c96e7e` |

| Operation | Parent, ms | Repaired, ms |
| --- | ---: | ---: |
| Cold combined search | 51,247.200 | 26,929.178 |
| Resident project search | 10.366 | 9.131 |
| Resident design search | 26.259 | 22.010 |
| Fresh project get | 47,920.514 | 16,952.126 |
| Fresh design get | 4,180.208 | 5,656.801 |
| Entire process | 103,540.517 | 49,869.514 |

Cold combined search improves 47%; project get improves 65%. Both cold results
remain below 60 seconds. The unmodified design path's variation illustrates why
these single-run latency observations are separate from deterministic regression
assertions. These are synthetic reader-cost controls, not production percentiles.

## Regression and controls

The named `project-map cold retrieval:` tests use the real stdio process and
temporary HOME. The smallest performance case adds four representative entries
and counts actual SHA-256 updates for a repeated candidate, without replacing
crypto results. On the parent, the first load hashed `validation` **96 times**;
the repair hashes it once per load. Warm search hashes it zero times and fresh
get starts a new memo. The test pins ranked codes and complete get bytes,
including citations. The parent command exited 1 with
`load 1 hashed identical validation text 96 times`:

```sh
node --test --test-name-pattern='project-map cold retrieval:' tests/design-map-mcp.test.mjs
```

Companion cases refuse malformed project details, prohibited raw prose,
prohibited content hidden by YAML escapes, entry symlinks and directory symlinks.
They exercise both get in an existing process and search/get in a fresh one,
then verify corrected content is returned while the original searcher keeps its
snapshot despite entry/index edits. Scanner tests cover memo eviction, lifetime,
long-word retention bounds, independent denylist policies, cross-word matching
and preserved line numbers. Existing map-symlink and reader snapshot cases remain.

Sibling inspection: CLI reads, MCP directives and other `readMap` callers share
the repaired scanner scope. Distillation and source checking also call
`projectUnitFaults`; their one-shot scans gain within-unit memoization. No
separate confirmed defect was found, so no found-work task was minted.
