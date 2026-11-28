# Design maps

[Documentation index](README.md)

A design map is a local folder of atomic knowledge: one rule, pattern, trade-off, anti-pattern, mechanism, smell,
definition or heuristic per Markdown entry. Agents can read it directly; no database, embeddings or service is needed.
Orbit supplies the format and commands. Project-specific and book-derived content stays in the project's map.

## Folder and configuration

Set `designMap.dir` in `.orbit/config.json`, for example `"designMap": { "dir": "knowledge/design-map" }`.
Relative paths resolve from the main checkout; absolute paths and `~/` are supported. The default is
`.orbit/design-map`. Every command accepts `--dir <folder>`, including outside an adopted repository.
A map built outside the repository reaches no brief until this setting names it: a missing map logs one
diagnostic line to standard error and the brief carries no map content. Orbit's own config names
`~/orbit-design-map-live`, an assembled map (the book entries after the faithfulness repair, the RFC intake and
the fourth intake of 2026-10-22 recorded in [design-map-build-batch4.md](research/design-map-build-batch4.md),
joined by `orbit design-map assemble` and put in place by `orbit design-map swap`), and the embedding
and rerank models only, with no command: every machine serves the map through the runtime
`orbit design-map setup --install` prepares under `~/.orbit/design-map/`, so the tracked config names no
interpreter path. The build folder, `~/orbit-design-map`, keeps the original map frozen for the retrieval
evaluations, which pin its hash, and keeps its own Python environment for them.

```text
entries/<domain>/<CODE>.md
trade-offs/                  # optional human-written comparison matrices
index.json                   # generated front matter plus relative entry paths
index-terms.json              # generated BM25 postings, lengths and phrase table
index-validation.json         # generated validation record: map hash, entries fingerprint, scanner digest, when
index-embeddings.json         # optional vector manifest, model, dimension and map hash
index-vectors.f32             # generated little-endian float32 rows
map.json                     # hash, split and other map metadata
dedup-review.json            # generated near-duplicate pairs requiring review
```

Copy `templates/design-map/` into your project's chosen map folder, then run `orbit design-map lint`.
The starter contains original generic rules inspired by the pilot's concepts, without its project examples or book
excerpts. Its citations point to the starter entries themselves. Replace or extend them with your own sources.
`trade-offs/` is optional; commands traverse entries only. Generated JSON files are not authoritative content.

### Sharing an outside map between machines

Make the map folder **its own git repository**, as the [memory folder is](MEMORY.md). Commit its `entries/`,
optional `trade-offs/` and any intentional `map.json` metadata such as a held-out split, then push to a remote
you control. Orbit distributes the format, tools and generic starter, never map content: each corpus is curated
by its owner and may contain project-specific or book-derived material.

On each machine, clone that map repository separately from the project. Replace the remote placeholder and
example `~/design-map` location with your own:

```sh
git clone "<map-repository-url>" "$HOME/design-map"
```

In each adopted project's `.orbit/config.json`, point `designMap.dir` at that machine's clone, for example
`"designMap": { "dir": "~/design-map" }`. An absolute path works too; the location can differ between machines.
Run these commands from the adopted project, so they use its configured map:

```sh
orbit design-map lint
orbit design-map hash
```

Add `index.json`, `index-terms.json`, `index-validation.json`, `index-embeddings.json` and `index-vectors.f32` to
the map repository's `.gitignore` and rebuild them on each machine. `hash` regenerates the entry and term indexes,
refreshes the hash in `map.json`, preserving other metadata, and writes the [validation record](#validation-record).
BM25 search also rebuilds a missing or stale term index in memory; it does not write it to disk. Lint validates
entries without generating indexes.

For hybrid search, repeat the [local embeddings setup](#optional-local-embeddings-and-hybrid-search) on each
machine, including its Python environment, cached model and any `designMap.embed` configuration, then run
`orbit design-map embed`. This regenerates both `index-embeddings.json` and `index-vectors.f32` together.
The built-in adapter has a location-independent identity, so compatible generated embeddings can instead be
committed as a pair when entries, model, prefixes and command identity match. Custom commands containing
machine-specific interpreter paths can have different identities; rebuilding locally avoids that mismatch.

Share entry edits with git commits, pushes and pulls in the map repository. After pulling changed entries,
repeat lint and hash, and embed again when using hybrid search. The project clone carries its configuration;
the separate map clone carries the corpus.

**Repository hygiene.** Commit named paths, never `git add -A`. Besides the generated files above, the
`.gitignore` lists `dedup-review.json`, `.design-map.lock`, `refresh/` and `.DS_Store`, and `.gitattributes`
holds `* -text`, so git never normalizes an entry byte and the hash stays equal on every machine. A project map
also commits `sources/`, `segments.json`, `raw/`, `merged/`, `merge-refused.json` and its acceptance and refresh
records: `orbit design-map refresh --class project` publishes them as one generation with the entries. Keep one
writing machine: builds (`assemble`, `refresh`, `repair`, and `hash` when it changes `map.json`) run there and
every other machine only pulls, because `raw/`, `sources/` and `segments.json` are a catalog that does not merge.
A `.githooks/post-merge` hook, enabled in each clone with `git config core.hooksPath .githooks`, keeps a reading
machine current after each pull:

```sh
#!/bin/sh
set -e
map="$(git rev-parse --show-toplevel)"
cd "${ORBIT_CHECKOUT:-$HOME/orbit}"
orbit design-map lint --dir "$map"
orbit design-map embed --dir "$map"
```

It runs from the installed Orbit checkout so the configured model applies, and never runs `hash`, which would
rewrite the committed `map.json` on a reading machine. A failing hook leaves the clone usable: lint refuses nothing
a pull brought from a linted repository, and a failed `embed` keeps the previous embeddings, so search warns once
and uses BM25 until the next successful run. `orbit design-map swap` moves the live folder's `.git`, `.gitignore`
and `.gitattributes` into the new map, so a served clone stays a clone across a rebuild.

**Orbit's own maps on another machine.** Orbit's config names `~/orbit-design-map-live` and
`~/orbit-project-map-live`. Both are clones of the operator's private map repositories, pushed from the one
writing machine. On another machine, clone both to those paths and set `core.hooksPath` in each. From the Orbit
checkout run `orbit design-map lint` and `orbit design-map hash`, then the same with
`--dir ~/orbit-project-map-live`, and compare both hashes with the writing machine's: a difference means a different
entry set or Orbit version, so stop rather than commit from the reading machine. Then run
`orbit design-map setup --install` from the Orbit checkout, which prepares the runtime, embeds the design map and
registers the MCP server in Claude Code and Codex; then `orbit design-map embed --dir ~/orbit-project-map-live`;
then `orbit design-map setup --check`, which reports seven ok rows. Each embed takes a few minutes on a laptop CPU,
so embeddings are rebuilt per machine rather than committed. Orbit's config names the embedding and rerank models
only, never an interpreter path, so the runtime `setup` prepares serves every machine.

A product project points `designMap.dir` at the same shared map. Its own history goes into its own
`projectMap.dir`, built by the [project-history intake](#project-history-intake) from that project's main checkout
and pushed to a map repository of its own; it never shares Orbit's project map.

## Retrieval evaluation

`orbit design-map eval` evaluates the current entry files after lint, without pinning a corpus hash or
writing indexes. Plain evaluation uses BM25; `--hybrid --rerank` uses the same resident retrieval and
configured models as search. A missing/stale embedding index or provider fallback fails evaluation instead
of reporting a different retriever's score. The frozen research evaluators retain their corpus and target hash guards.

```sh
orbit design-map eval --dir "$MAP_DIR" --queries judgments.json
orbit design-map eval --dir "$MAP_DIR" --queries judgments.json --hybrid --rerank --json
orbit design-map eval --dir "$MAP_DIR" --queries judgments.json --pool pool.json
# Judge the pool: fill grade with 0 or 1 and reason with one explanatory line.
orbit design-map eval --dir "$MAP_DIR" --queries judgments.json --append judged.json
```

The version-1 JSON judgment file stores each label against the **complete Markdown entry bytes**, including
front matter and body. Compute `content_sha256` with `shasum -a 256 entries/<domain>/<CODE>.md` when judging:

```json
{
  "version": 1,
  "judgments": [
    {
      "query_id": "q001",
      "query": "How do I stop an obsolete worker from publishing?",
      "code": "BOOK-1-OWNERSHIP",
      "grade": 1,
      "content_sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      "reason": "The entry describes checking ownership before publishing."
    }
  ]
}
```

Replace the illustrative hash with the real digest. `grade` is binary relevance: 1 relevant, 0 irrelevant.
`query_id` is optional; without it, query text identifies the question. All labels for one ID must use the
same text. Multiple relevant codes are allowed. Each query/code/hash tuple is unique. `origin` defaults to
`original`; append writes `pooled` and requires a nonempty one-line `reason`. Hashless labels are refused.

The report shows **original** and **pooled** hit@10 and MRR side by side, plus `changed` and `missing` counts
and lists. A changed entry still scores by its code, with its old and current hashes in JSON; a missing code
is a miss. Counts are judgment rows, including negatives and superseded versions, not distinct entries.
Every query stays in the denominator, even with no relevant result. Hit@10 uses the first relevant result;
MRR uses its full rank, including ranks past ten. JSON retains each query's ranks and top ten.

Pooling takes the run's top five per query, then removes pairs already judged against their **current**
hash. A changed entry can therefore return to the pool. Output rows have `grade: null` and `reason: ""` for
judging; fill them or remove unjudged rows before append. Appends require an existing query and current
entry bytes, preserve original labels, reject conflicting duplicate labels and are idempotent. Re-judging
a changed code overrides its old label only in the pooled score; a current-hash judgment takes precedence
over older versions, otherwise the most recently appended label applies. The pooled figure combines the
original set with new judgments; it is not an independent test set. Pool across retrievers, judge candidates
against the question, and retain the original figure so label growth is visible.

### Per-batch synthetic known-item sets

New `distill` turns request exactly two distinct short agent-situation queries in `eval_queries`, in the
same provider reply as each unit. They survive in raw units and entry front matter. Merge keeps the
canonical unit's pair. Both merge and shorten omit the query pair from their provider prompts. Older raw units and maps can
omit the field. Use the first query for development; reserve the **second** for this command:

```sh
orbit design-map eval --dir "$MAP_DIR" --known-item --batch BOOK,OTHER --hybrid --rerank
```

Book codes match the entry code's first component or a `merged_from` code. The candidate corpus is the
whole served map; only the query set is restricted to the batch. Each selected active entry is a separate
known-item case, even when two entries have the same question. Entries without queries or with deprecated
status are listed in JSON under `skipped`; an empty eligible batch fails rather than producing a score.
Neither query is indexed for BM25, embeddings or reranking. The report labels this set
`synthetic-known-item`; keep its results separate from human-written judgments and other development sets.
These queries are generated from the answer entry and tend to be easier. Do not retrospectively generate
queries for old batches and present them as held-back evidence. Synthetic runs cannot append or pool.

## Unit format

The citation code is `<BOOK>-<CHAPTER>-<SLUG>`: uppercase alphanumeric source abbreviation, a numeric chapter with an optional part letter (`25A`, a long chapter the distiller split into windows)
(or `S` plus a numeric segment index when no printed chapters exist), and an uppercase alphanumeric/underscore slug.
For example `GEN-1-NAMESPACE` is stored as `entries/concurrency/GEN-1-NAMESPACE.md`.

Every entry has YAML front matter with these fields, followed by readable sections repeating the long fields:

| Field | Contract |
| --- | --- |
| `code`, `title` | Unique readable code matching the filename; nonempty title |
| `eval_queries` | Optional pair of distinct nonempty single-line situation queries; second reserved for synthetic known-item evaluation |
| `kind` | rule, pattern, trade-off, anti-pattern, mechanism, smell, definition, heuristic |
| `domain` | One taxonomy value below, matching its parent folder |
| `source_form` | prose, pattern-section, summary-list, red-flag, tip, checklist, table, worked-example, figure |
| `directive` | Nonempty imperative, at most 40 whitespace-separated words |
| `rationale` | Why the directive matters |
| `problem` | A pattern's forces, otherwise an empty string |
| `applies_when`, `does_not_apply_when` | Applicability and exceptions |
| `trade_off` | What the choice costs |
| `check` | Nonempty observable, testable or reviewable check |
| `anti_pattern` | What misuse looks like |
| `tags` | Array of nonempty strings (may be empty) |
| `confidence` | stated or inferred |
| `citations` | One or more objects with `book`, `file`, `chapter`, optional `section`, and `lines: [start, end]` |
| `generated` | Optional `{by, at}`: who produced the entry and when (OKF `generated`) |
| `verified` | Optional list of `{by, at}` events, one per confirmation; a bare `{by, at}` mapping is read as a one-element list (OKF `verified`) |
| `status` | Optional draft, stable or deprecated; absent means stable (OKF `status`) |
| `stale_after` | Optional ISO 8601 instant after which the entry should be rechecked (OKF `stale_after`) |
| `duplicate_of` | Optional code of another entry in the map that this one duplicates (Orbit's addition, for the duplicate pass) |

Long fields are strings and may be empty except `directive` and `check`. Citation book/file are nonempty strings;
chapter is a nonempty string or integer; line numbers are positive integers with start no greater than end, inclusive.
Citation file paths identify sources for a reader; by default lint validates their shape without opening external source files. With `--sources`, it also performs the mechanical checks described below.
It does not claim to verify factual support, imperative wording or the quality of a check.

The five optional fields follow the Open Knowledge Format's provenance and lifecycle front matter
(docs/research/design-map-rag-lessons.md 7.2). `generated` and `verified` are kept apart because who wrote an entry
need not be who confirmed it. Each `by` is an actor: `human:<id>`, `process:<id>`, or `<producer>/<version>`
(`distill/sonnet`, `merge/haiku`); each `at` is an ISO 8601 instant with a time and a zone (`2026-10-22T09:30:00Z`).
Lint checks those shapes and that `duplicate_of` names another code in the map; an entry with none of the fields is
valid, and absence never rejects one. No score is stored: the **trust tier** is derived at read time from
`verified`: no event is `unverified`, any event is `machine-confirmed`, and an event by a `human:` actor is
`human-reviewed`. MCP `get` prints the tier and `status` on a line after the entry. A deprecated entry stays in the
map, so `get` and links still reach it, but `search` (CLI and MCP) and `directives` leave it out.

Who writes them: `distill` stamps `generated: {by: distill/<model>, at}` on every unit, and the merge carries the
canonical unit's value into the entry, with `by: merge/<model>` when a turn merged several units into it. The
faithfulness repair (`orbit design-map repair`, [below](#faithfulness-repair)) appends a `verified` event by
`process:design-map-repair/<version>` as it confirms or repairs an entry. The duplicate
pass sets `status: deprecated` and `duplicate_of` on the entries it folds into another (see Duplicate hygiene).

Taxonomy: concurrency, distributed-coordination, data-and-storage, reliability-and-operations,
testing-and-verification, architecture-and-boundaries, code-design-and-refactoring, process-and-delivery,
ai-engineering-and-agents, interfaces-and-apis, security, performance.

## Commands

The equivalent direct entry point is `node ops/design_map.mjs`; `orbit design-map` enters through
`ops/design_map_maps.mjs`, which serves `search --map` ([Serving the project map](#serving-the-project-map)) and
hands every other command to that module unchanged.

- `orbit design-map lint`: one line per fault and exit 1 on invalid entries, malformed YAML, duplicate codes,
  path mismatches or unknown taxonomy values. Links and special files in the entry tree are refused.
- `orbit design-map list --json`: every entry's front matter plus a map-relative `path`, sorted by code.
  Without `--json`, prints code, domain, title and path as tab-separated columns.
- `orbit design-map hash`: prints a SHA-256 over sorted entry paths and exact bytes with length framing;
  writes `hash` to `map.json`, regenerates `index.json` and `index-terms.json`, and writes `index-validation.json`
  ([Validation record](#validation-record)). Changes to optional matrices do not affect this entry hash.
- `orbit design-map split --seed 42 --held-out 20`: ranks codes by SHA-256 of the seed/code pair, takes the first
  floor(count × percentage / 100), and writes the sorted `held_out` code list, `seed`, `held_out_pct` and `split_hash`
  to `map.json`. It also refreshes the current hash and index. Seed is an integer; percentage is 0–100.
  The split is independent of traversal order. If entries change, compare `split_hash` to `hash` and split again
  explicitly. Unrelated metadata is preserved; the commands do not change or move entries.
- `orbit design-map search readiness ownership [--domain concurrency] [--max 20] [--json]`: BM25 over title, directive, tags and domain,
  best score first, then code for ties, leaving out deprecated entries. Prints tab-separated code, domain, title, path,
  directive, applies_when preview, kind and confidence. The preview matches MCP: the first clause, at most 160 Unicode
  code points. JSON returns those fields plus `score` (and `rerank_score` when present).
  Repeat `--domain` to match any supplied domain. Filtering follows full BM25/cosine fusion and precedes reranking
  and `--max`; other domains neither consume result slots nor cause ranks to be renumbered before fusion.
  This also applies to each map in `--map all`. Unknown or missing domain values are errors.
  `--max` is a nonnegative integer (default 20). No match is success with empty text output or `[]` in JSON.
- `orbit design-map embed [--model <name>] [--command <cmd>]`: generate local vectors and refresh the JSON/term
  indexes. See the offline setup and command protocol below.
- `orbit design-map dedup [--threshold 0.92] [--apply]`: list same-domain near-duplicate candidates as JSON,
  write unresolved pairs to `dedup-review.json`, and optionally deprecate duplicates without deleting files.
- `orbit design-map search --hybrid "prepared to launch" [--max 20] [--json] [--command <cmd>]`: fuse BM25 and
  exact cosine rankings. Missing, stale or malformed embeddings warn once on stderr and use BM25 alone.
- `orbit design-map search --map project|design|all "why fence leases" [--hybrid --rerank]`: the configured
  project map (`projectMap.dir`), the design map, or both, each row labelled with its map as a first column or a
  `map` field. Without `--map` the output keeps its design-only shape. See [Serving the project map](#serving-the-project-map).
- `orbit design-map refresh --class project [<repo>] [--dir <map>] [--prs <recorded.json>] [--provider claude|codex] [--model <m>] [--cap-usd <n>]
  [--scheduled] [--no-embed]`, and `refresh --class project schedule daily|weekly|off [--check]`: distil the sources
  new or changed since the project map's last build, drop superseded units, republish, re-embed the new entries and
  promote the source set; or install the job that does so. See [Keeping the project map current](#keeping-the-project-map-current).
- `orbit design-map render profile --out .orbit/socrates/map [--domain concurrency]`: creates `practices.md`
  with numbered directive questions and checks, `examples/` from nonempty anti-patterns, and `profile.json` with
  `maxExampleChars: 12000`. No provider or model is imposed. The output directory must not exist, preventing
  stale examples or accidental overwriting of a hand-edited profile. Choose a new folder to regenerate.
- `orbit design-map render directives --domain concurrency --max 10 [--budget 2000] [--query "readiness ownership"]`:
  prints a ranked, bounded system-prompt snippet as `CODE: directive`, one directive per line.
  `--max` and optional `--budget` are nonnegative integers; see the ranking and placement rules below.
- `orbit design-map assemble --out <new folder> <map> [<map> ...] [--drop-log <repair log.jsonl>]... [--seed <n>]
  [--held-out <pct>] [--no-embed]`: a served map from several built maps. It reads each input (a map that fails
  lint is refused), copies every `entries/<domain>/<CODE>.md`, refuses a code present in two inputs (naming the
  code and both folders), and skips a code that any drop log records with `action: "drop"` (one JSON object per
  line, as the faithfulness repair writes them; each log applies to every input). Each domain's
  `trade-offs/<domain>.md` is concatenated under the first input's title with one `## <input folder name>` heading
  per input that has it. `map.json` records `written`, `assembled_from` (each input's folder name, the hash its
  own `map.json` records, or its entry hash when it was never hashed, and its copied and dropped counts), `entries`,
  `per_domain` and `dropped_by_repair`; `dropped-by-repair.json` lists the skipped codes. It then runs `split`
  (default seed 20261014 and 10 percent held out, the merge defaults), `embed` with the configured model and
  command (`--no-embed` stops after the split; a map without embeddings cannot be swapped in) and `lint`. The
  folder is built beside its final place and renamed there only when every step passes, so a failed step leaves no
  output; an existing `--out` folder is refused. Inputs are read, never written: the original builds keep their
  hashes for the evaluations that pin them.
- `orbit design-map swap <new folder> <live folder>`: replaces the served map by rename. It refuses unless the new
  folder lints and its embeddings are current (the manifest's hash matches the entry hash, its model and command
  match the configuration, as the brief pointer checks them). It renames the live folder to
  `<live>-prev-<YYYYMMDDTHHMMSS>` (UTC), then the new folder into its place; a missing live folder is a first
  install. The configured `designMap.dir` never changes and a reader sees the old map or the new one, never a
  mix. The previous folder stays for a rollback: swap it back the same way, or remove it. The live folder's
  `.git`, `.gitignore` and `.gitattributes` travel with the live name: each one present moves into the new folder
  before it is renamed into place (and back if that rename fails), so a served map that is a clone ([Sharing an
  outside map between machines](#sharing-an-outside-map-between-machines)) stays one across a swap, and its next
  pull or commit shows the swap as a working-tree diff. The previous folder keeps none of them, and a rollback swap
  carries them back the same way. A new folder that already has its own `.git` is refused before anything moves,
  as is one holding a `.gitignore` or `.gitattributes` the live folder would bring.
- `orbit design-map repair --dir <map> --sources <books> --out <copy> [--provider codex|claude] [--batch N]
  [--parallel N] [--usage-stop P]`: grades every entry's claim against its cited source and edits a copy; see
  [Faithfulness repair](#faithfulness-repair). `repair --stats --out <copy>` totals its batch records.

All retrieval commands validate the entry set before producing results. Hash, split and embed serialize metadata writes with a local lock;
individual JSON files are atomically replaced. Entries should be stable during a command. A generated profile is a
snapshot; changes to the map do not silently change an existing profile.

## Search ranking and analysis

BM25 runs locally without a search dependency or service, with **k1 = 1.2** and **b = 0.75**.
Each entry is one weighted document: title and directive terms count twice, each tag and domain once.
Document length is the sum of these weighted term counts. For each distinct analyzed query term, its contribution is
`ln(1 + (N - df + 0.5) / (df + 0.5)) * tf * (k1 + 1) / (tf + k1 * (1 - b + b * dl / avgdl))`.
Here `N` is entry count, `df` is entries containing the term, `tf` is weighted frequency, and `dl`/`avgdl` are document
length and corpus average. Rare terms receive more weight, repetition saturates, and length normalization reduces
the advantage of longer entries. Scores are summed; entries without any matched term are omitted.

Index and query use the same analysis pipeline: lower-case, replace punctuation (including hyphens and underscores)
with token boundaries, retain Unicode letters/numbers, remove the fixed English stop words below, then combine
recognized two-word phrases into single terms. There is no stemming or substring matching: `rest` cannot match
`restart`, and a removed stop word cannot match anything. Codes and rationale are not searchable fields.

```text
a an and are as at be been being but by for from had has have how i if in into is it its of on or our
that the their them then there these they this those to was we were what when where which who why will with you your
```

The phrase table is learned from the map: adjacent pairs after stop-word removal that occur in at least three
distinct entries. Repetition and field weighting do not inflate this threshold. Pairs never cross title, directive,
individual tag or domain boundaries. Analysis emits every recognized pair left to right, including overlapping
pairs, and emits individual words only when they belong to no recognized pair. This keeps a shorter phrase query
reachable even when it overlaps another phrase in a longer directive. Thus `circuit breaker` becomes one term once three entries
use it. The same table processes queries; a query for only `circuit` will not match that phrase term.
This implements AIE-06A-TOKENIZATION_AFFECTS_TERM_RETRIEVAL using the map's own vocabulary.

`hash` and `split` persist the inverted postings, weighted document lengths, average length and phrase table in
`index-terms.json`, with an analyzer version, map hash and entry fingerprint. Search reuses it only when those
identifiers match current validated entries. Otherwise it rebuilds in memory from `index.json` when that file
matches the entries, or from the validated entries when the JSON index is missing, malformed or stale. Search
does not write files; run `hash` to persist the rebuilt index. Metadata symlinks remain refused.

### Validation record

Every read of a map (`search`, `get`, `directives`, `list`, `lint`, a brief's pointer, the MCP server) opens and
hashes every current entry, and refuses links and special files in the entry tree. Parsing each entry's YAML, its
structural checks and the generality scan over project-history entries (`projectUnitFaults` and the raw Markdown,
[Project-history intake](#project-history-intake)) are the costly part of that read, and they guard against the
builder's mistakes, not against write access. So the rule is: **a read proves the current bytes were validated, by
a current `index-validation.json` or by validating them.**

`index-validation.json` is `{ "version": 2, "hash", "entries_hash", "scanner", "validated_at" }`: `hash` is the map
hash of the entry bytes a build command just read in full and found no fault in, `entries_hash` the fingerprint of
the entries it parsed from them and wrote to `index.json` (a SHA-256 of their JSON, the rule `index-terms.json`
keys its `entries_hash` by), `scanner` a SHA-256 over the generality scanner's denylist and its version constant
(`SCANNER_VERSION` in plugin/lib/generality.mjs). The build commands write it, inside the map lock and atomically,
beside the other indexes: `hash`, `split`, `embed`, `setup`, a study snapshot, and the project map's `refresh`
publication, and each of them parses and scans whatever the record says, as `lint` does, so a forged record is
never laundered into a fresh one. Reads never write or repair it or `index.json`; a read that finds no usable
record or entries file validates the entries itself, with no warning, and leaves both files as they were.

A read trusts the record only when it is a regular unlinked file that parses, its `version` is 2 (or 1, below), its
`hash` equals the hash of the bytes just read (every byte is hashed on every read) and its `scanner` equals today's
digest. Anything else (missing, malformed, linked, a changed entry, another version, a denylist addition or a
scanner change) means the full parse, structural checks and scan. A trusted version 2 record then serves the
entries from `index.json` (T-MVP7HQFGBQ6A) when that file is regular and unlinked, parses as an array with one entry
per Markdown file, and its fingerprint equals the record's `entries_hash`. Such an index-served read:

- performs the walk (an `lstat` of every path under `entries/`, refusing a linked map folder, symlinks and special
  files, which the map hash does not cover), reads and hashes every entry byte, and checks the record and
  `index.json` as above;
- takes from `index.json` the parsed front matter and relative paths, so no entry's YAML is parsed and none of the
  per-entry or cross-entry checks run again (code and file name, duplicate codes, kind, domain, form, field types,
  citations, RFC and project-history citation shape, trust and lifecycle fields, `duplicate_of`): the build ran them
  on those same entries and wrote nothing unless they passed;
- takes the generality scan from the record.

A trusted record with a missing, linked, malformed or mismatched `index.json`, or a version 1 record (written before
the entries file and naming no entries), stands in for the scan alone: the read parses and structurally checks every
entry, as before T-MVP7HQFGBQ6A. The entry files stay the source of truth: an `index.json` left from another build
is never served, because its fingerprint is not the current record's, and an entry changed after `hash` changes the
map hash, so the next read parses and scans it. The hash check is what makes the record trustworthy: whoever can
forge it can write the entries. `get` scans the one entry it returns whenever the read trusted the record, from the
bytes that read hashed, and CLI `render` scans the entries it renders, so returned entry content is always scanned
by the process that returns it; `search` rows, `list` and `directives` come from the record-validated read. The
decisions and their measurements are in docs/research/dispatch-brief-latency.md and
docs/research/design-map-cold-retrieval.md (T-MVP6HLRJ45LB, T-MVP7HQFGBQ6A).

Term-based search is the first retrieval layer because the corpus says to begin there and measure failures before
adding embeddings: AIE-07A-START_RAG_WITH_TERM_BASED, AIE-06A-TERM_VS_EMBEDDING_TRADEOFF and
BAAA-06-BM25_FULL_TEXT_MEMORY. [RS-MV7QZUNAGBTT](../backlog/archive/rs-mv7qzunagbtt.md) records held-out queries,
relevance labels, precision/recall at 5 and 10, and MRR on a frozen map hash. Its pre-registered hybrid gate is
**recall at 10 below 0.8, or at least a fifth of misses classified as paraphrases the term index cannot reach**.
The [completed evaluation](research/design-map-retrieval.md) meets both triggers: recall at 10 is 0.2152,
and 32 of 77 misses are unreachable paraphrases. This measures a held-out candidate corpus with 35 answerable
questions out of 40, not full-map production ranking. It opens the hybrid-layer task; it does not measure
embedding quality or establish that a particular hybrid improves retrieval.

## Optional local embeddings and hybrid search

The cost order remains term-based first, embeddings when semantic matching is needed and its local compute/setup
cost is justified, then both retrievers with **reciprocal rank fusion** (AIE-06A-HYBRID_SEARCH_AND_RRF and
AIE-06A-TERM_VS_EMBEDDING_TRADEOFF). The RS-MV7QZUNAGBTT gate above authorizes this optional layer; ordinary
`search` and directive rendering still use BM25. The gate is evaluation evidence, not a command-time threshold.

The default model is **`intfloat/e5-base-v2`**, an open-weight 768-dimensional encoder chosen by the
[development comparison](research/design-map-dev.md#cpu-embedding-model-comparison). Its default query and passage prefixes
are `"query: "` and `"passage: "`; other models default to empty prefixes. Explicit prefix configuration wins,
including an empty string, even when `--model` overrides the model. Hybrid prefix defaults follow the
**saved** model, so an existing unprefixed MiniLM index remains usable after the global default changes.
The default command is **`python3 <Orbit checkout>/ops/design_map_embed.py`** (Orbit quotes its absolute path).
The adapter uses Sentence Transformers on CPU, loads the model once, and encodes batches of 32 within chunks of
64 entries. It sets Hub/Transformers offline mode, disables telemetry and remote code, and loads local files only.
It requires no key or service. It fails if Python, the optional package or model files are missing, rather than
downloading anything. Normal BM25 search has no Python dependency.

Provision the machine once with `orbit design-map setup --install`, then use
`orbit design-map setup --check` to verify it. Setup creates a dedicated Python environment and saves
self-contained embedding and rerank models; package installation and downloads require `--install`.
See [Runtime setup](#runtime-setup) for existing environments and the offline repair path.
Normal embed/search invocations remain offline. BM25 alone needs no Python environment.

`designMap.embed` in `.orbit/config.json` accepts `model`, `command`, `queryPrefix` and `passagePrefix`.
Prefixes are strings, may be empty and preserve whitespace; NUL is rejected. The adapter prepends
`queryPrefix` to each query and `passagePrefix` to each entry before invoking the provider.
For e5, configure `"queryPrefix": "query: "` and `"passagePrefix": "passage: "`.
`embed --model` and `--command` override configuration. Commands run in the project's main checkout (or the current
directory outside an adopted project), using the shell. Only trusted configuration/CLI arguments provide commands;
generated metadata never provides code to execute. A custom command is responsible for its own offline behavior.

The injectable protocol is one JSON object per line on stdin, `{"model":"model-name","text":"text to embed"}`,
and exactly one JSON object per input line, in the same order, on stdout: `{"vector":[0.1,0.2]}`. Send diagnostics
to stderr and exit nonzero on failure. Model and text travel over stdin, never through shell interpolation.
Each entry's text joins **title, directive, applies_when and individual tags**, in that order, with newlines.
The command has a ten-minute timeout and an output limit of 64 KiB per input (minimum 16 MiB); output must contain finite, nonzero vectors of
one consistent dimension. Failed generation leaves any previous embeddings file intact.

`index-embeddings.json` contains `version: 2`, `hash` (the same map hash as `map.json`), `model`, `dimension`,
`query_prefix`, `passage_prefix`, aligned `codes`, `command_hash` identifying the configured provider command,
and the binary vector file's `byte_length` and SHA-256 `checksum`. `index-vectors.f32` contains the aligned rows;
legacy version 1 JSON `vectors` arrays remain readable. The built-in
adapter has a location-independent identity, so the map can move between Orbit installations. Re-run `embed`
after editing entries, model files or provider code. It refuses to publish if entries changed during generation.
Metadata symlinks are refused, as with the term index.

Hybrid search embeds the query using the **saved model** and the same configured command, following
AIE-06A-EMBEDDING_RETRIEVAL_MECHANICS. If indexing used `--command`, use the same override for hybrid search or
put it in configuration. A changed command is refused until explicitly restored or the map is re-embedded;
provider errors and query dimension mismatches fail visibly. Missing, stale or invalid embeddings instead return
the ordinary BM25 results, with one warning and no model invocation. A saved query or passage prefix
that differs from configuration does the same: re-embed to use a new prefix pair. Legacy indexes without
prefix fields mean empty prefixes. Search never writes indexes.

For a small map, an in-process cosine scan over every vector is sufficient; there is no vector database.
Both complete rankings participate before `--max`: BM25 includes term matches, cosine includes all entries.
Each entry receives `1 / (60 + rank)` from each ranking in which it appears, with ranks starting at one.
The summed RRF score sorts descending, then code ascending for ties; each individual ranking also breaks ties
by code. JSON `score` is the fused RRF score (or BM25 score on fallback). A hybrid query can return semantic
candidates even with no term matches; there is no cosine relevance cutoff. This implements fusion, not a
measured claim of better relevance: rerun the held-out evaluation with the selected local model before making one.

## Directive snippets

Without a query, directives rank by **stated confidence before inferred**, then **distinct citing-book count
descending**, then **code ascending**. Multiple citations to the same book count once. With `--query "terms"`,
the command uses exactly the search analyzer and BM25 ranking over the whole map, then filters to matching
entries in the requested domain. Unmatched entries are omitted, including for an empty or stop-word-only query.
Domain filtering happens before the count limit, so matches in other domains cannot consume the requested slots.

The command takes the first `--max` ranked entries, then retains the longest prefix that fits `--budget`.
It never truncates a directive or skips a stronger directive to fit a shorter, weaker one. The budget counts
Unicode code points in the exact output: code, colon, space, directive, and each newline including the final one.
Newlines and tabs within a directive become spaces. Without `--budget` there is no character cap; zero budget,
zero count, no matches, or a first directive that cannot fit produces no output, not even a newline.

After selection, rank 1 goes first and rank 2 goes last; ranks 3 onward stay in rank order between them.
For ranks `1, 2, 3, 4`, the snippet order is `1, 3, 4, 2`. One or two retained directives keep their rank order.
This follows **AIE-06A-RERANK_FOR_CONTEXT_FIT**: rerank to the context budget and mind order because models
attend best to the start and end. Static confidence and book count are ordering signals, not claims of truth.

## Design-map study

`ops/design_map_study.mjs` (NF-MV8141ZZ99FM) prepares and runs the exposure side of the
[prospective measurement protocol](research/design-map-measurement.md): a program's units split into control A and
treatment B, recorded per launch. It is opt-in per program and changes nothing else: ordinary map commands,
briefs, the source map, the configured map, the installed copy and the project's config are untouched, and a
program without an enrolment launches exactly as before. Its commands, in order:

```sh
orbit design-map study prepare --dir "$SOURCE_MAP" --out "$STUDY" --expect-hash "$SOURCE_HASH" --reviewer claude [--review-model M]
orbit design-map study assign "$STUDY" --program <id> --roster roster.json [--size 40]
orbit design-map study enrol "$STUDY" --program <id>
orbit design-map study verify "$STUDY"
orbit design-map study teardown --program <id>
```

For the consultation protocol, prepare a new study with `--exposure consultation`, and pass
`--project-dir <project-map>` to freeze project history beside the design training snapshot. The default exposure
is `snippet`, including manifests created before this option existed. The exposure is frozen before assignment;
there is no per-task arm switch. Consultation assignment merges routed required domains from the roster's
`kinds` and optional `types` with its explicit `domains`, applying the project's routing overrides at assignment
time. Empty domains are allowed for optional classes such as docs. The resulting required domains are frozen
with the pair, so later config edits cannot change a recovered unit's treatment.

Consultation B receives the numbered retrieval procedure and PR-body record instead of directive text.
Its project queries use `search --dir <study>/project`, then design queries use `search --dir <study>/training
--domain <domain>`; the explicit paths keep both searches on frozen data. Without `--project-dir`, it records
the project snapshot as unavailable and searches only training. The project snapshot accepts only project
entry kinds, cannot overlap the design source, and its entry and snapshot hashes are rechecked before launch.
Both arms are denied the live project map and its source; A is also denied the project snapshot. Existing
review profiles, pairing, enrolment and provider isolation remain in force. Launch records store `consultation`
with its procedure hash, routed domains and project snapshot metadata; `snippet` is null. Legacy launches keep
their snippet evidence. Optional docs record `not applicable` unless they consult for design rationale.

**Setup.** `prepare` refuses unless the source map's entry hash equals `--expect-hash` and its `map.json` holds a
fresh, complete split: `hash` and `split_hash` both equal the entries' hash, `held_out` lists exactly
floor(entries × `held_out_pct` / 100) distinct existing codes, and they reproduce the seeded ranking. It writes a new
study folder outside every repository and outside the source map, never over an existing one:

| Part | Contents |
| --- | --- |
| `study.json` | Frozen manifest: source hash, split, held-out count and sorted-code digest; training entry hash and whole-snapshot hash; both profile hashes; review provider and model. Read-only. |
| `training/` | Exactly the non-held-out entry files at their original relative paths, its `index.json`, `index-terms.json` and `map.json` regenerated from them (no held-out codes). Read-only. |
| `profiles/default`, `profiles/map` | The shipped default profile, and `render profile` over the snapshot with `corpusDir` the snapshot; `--review-model` pins the same model in both. |
| `records/` | `exposures.jsonl`, each launch's actual prompt under `prompts/`, each unit's critique under `reviews/`. |
| `private/` | `held-out.json`, and the operator's experiment files: the eval set (`private/set/`), `source-manifest.json`, eval runs. |

`assign` freezes `assignment.json` once from a roster `{ "program", "units": [{ "plan", "unit", "kinds", "points",
"domains" }], "excluded": [{ "plan", "unit", "reason" }] }` (eligible units in plan order; a unit is the plan path
and the plan's unit `id`, its ID `<plan>#<unit>`). It takes the first `--size` units, sorts them on the protocol's
kind key, points and unit ID, pairs neighbours, and puts the member with the lower SHA-256 of
`[seed, program, unit ID]` in B. For snippet exposure it refuses a unit with no predeclared domain or a domain whose
training snippet is empty, since either member of a pair may become treatment. Both exposures refuse unknown domains. `enrol` writes the program's switch,
`<programs>/<id>/study.json` (study folder, `study.json` and `assignment.json` hashes); it is the only per-program
state, so no shared config is toggled between units. `teardown` appends a record and removes only that switch; the
study folder stays as evidence.

**Assignment and exposure.** With a switch present, `orbit chain run preflight` prints `study=<folder>` and
`chain/launch-agent.sh` calls `study launch` before starting the agent, on first launches, recoveries and
`--dry-run` alike. It rechecks every frozen hash, looks up the unit's row (an unlisted unit, or a repeat unit,
is refused; an excluded one gets control's isolation and no study block), and appends to the handover:

| Arm | Prompt | Review profile | Reads denied |
| --- | --- | --- | --- |
| A, control | The handover and the review step; no pointer, snippet or map path (audited) | `default` | source map, configured map, `private/`, `training/`, `profiles/map` |
| B, treatment | The handover, `Design map: <training>; search: orbit design-map search --dir <training> <terms>.` and either the legacy snippet (within 1,200 code points) or the consultation procedure and PR record (audited), then the review step | `map` (corpus: `training/`) | source map, configured map, `private/` |

The review step tells the agent to write its design note and run `orbit chain review <run> <unit> --file
<note.md>` once, before implementing. Both arms load no MCP server: Claude runs with `--strict-mcp-config` and
`--settings` denying the Read tool (and so Grep and Glob) the roots above and, for its shell, Claude Code's own
sandbox (Seatbelt on macOS, Bubblewrap on Linux) with `sandbox.filesystem.denyRead` on the same roots: every
command and its child processes get `Operation not permitted` there, writes stay open (`allowWrite: ["/"]`, as
Codex's profile has them; the sandbox still protects settings files and `.git/hooks`), no command is excluded, a
blocked command is never retried unsandboxed (`allowUnsandboxedCommands: false`) and a host whose sandbox cannot
start refuses the unit (`failIfUnavailable: true`) rather than running it open, since a control unit that ran
unsandboxed would void its arm. `enableWeakerNetworkIsolation: true` lets `gh` reach macOS's TLS trust service,
which Seatbelt otherwise hides (the probe below). Codex runs under a permission profile
(`orbit_study`: read-only base, `/` writable, network on, the roots `deny`) in place of `danger-full-access`, with
every server `codex mcp list` reports switched off and checked off again. Each launch appends a `launch` record:
program, run, unit, plan unit ID, arm, pair, attempt
and `recovery`, provider and model, `dry_run`, study and assignment hashes, handover and prompt SHA-256 (of the
exact bytes passed, archived under `records/prompts/`), the snippet's domains, codes and hash or the consultation evidence described above, profile name and
hash, corpus folder and hashes, MCP inventory, isolation mechanism (`read_isolation`: for Claude, both the Read
rules and the shell sandbox) and the denied roots. A recovery reads the same frozen row, so its arm never changes.

**The shell-sandbox probe.** Claude's sandbox settings were checked with real turns before a unit got them
(NF-MV8N8UDDCJGF, 2026-10-29): two `claude -p --model haiku` turns with the unit's exact flags
(`--dangerously-skip-permissions --strict-mcp-config --settings <file>`), the settings written by
`executionArgs('claude', { deny: [<scratch folder>] })` with one scratch folder under `/tmp` as the denied root,
run from a scratch git repository under `/tmp`, USD 0.013 in all. What the probe saw:

| Command | Verdict |
| --- | --- |
| `cat <denied>/entries/secret.md` | refused, exit 1: `Operation not permitted` |
| `ls <denied>` | refused, exit 1: `Operation not permitted` |
| the Read tool on `<denied>/entries/secret.md` | refused: `File is in a directory that is denied by your permission settings.` |
| `cat <allowed>/notes/open.md` | allowed, exit 0 |
| `git commit` in a repository under `/tmp`, outside the working directory | allowed, exit 0 |
| `npm ping` | allowed, exit 0 (`PONG`) |
| `curl https://api.github.com` | allowed, HTTP 200 |
| `gh api user --jq .login`, first turn (no `enableWeakerNetworkIsolation`) | exit 1: `tls: failed to verify certificate: x509: OSStatus -26276` |
| `gh api user`, `gh auth status` (keyring), `gh pr list` on a public repository, second turn with it | allowed, exit 0 |
| `git ls-remote --heads <HTTPS origin> main` | allowed, exit 0 |

So the wall holds against shell reads, and git, gh, npm and the network work; the first turn is why the settings
carry `enableWeakerNetworkIsolation`. To repeat it after a Claude Code upgrade, write the settings with the
`node -e` call above, pass them to a `claude -p --model haiku` turn with the unit's flags from a folder outside
the agent's job tree, and ask it to run those commands as separate Bash calls and report each exit code; a
`git` remote over SSH fails inside the macOS sandbox, so a study project's origin must be HTTPS.

**Read isolation.** `orbit chain review` takes the reviewer from `study.json`, the arm's profile from the study,
no MCP server, and denies the critic the arm's roots plus `records/`: Codex through the `orbit_review` permission
profile (not `-s read-only`, which would replace it), Claude through the same Read rules (its reviewer has no
shell). It records a `review` record (profile hash, corpus, note, prompt and critique hashes, MCP inventory,
denies) and stores the critique; a second call for the unit prints that critique and runs no turn. For the
eval, `node ops/socrates.mjs eval --set "$STUDY/private/set" --profile default --profile map --study "$STUDY"
--context "$EVAL_CONTEXT" --json` uses the study's profiles and reviewer and denies both critics `private/` (the
set and its `.flaws.json` sidecars), `records/`, the source map and the configured map, and the default critic the
snapshot; the report carries the study hash and each profile's `deny_read`.

**Failure behaviour.** Every refusal stops before anything starts or is written: a stale, incomplete or reseeded
split; a source hash other than `--expect-hash`; a study folder inside a repository or the source map; a changed
training file, profile, private held-out list, `study.json` or `assignment.json` ("altered frozen input"); a map
profile whose corpus is not the snapshot ("full-map corpus refused"); a held-out entry in the snapshot
("answer-key leak"); a control prompt carrying the map, or a treatment prompt without its pointer and snippet; a Codex server
that stays on; a malformed switch (preflight refuses the launch); a Claude unit whose main checkout has an SSH
origin (`git@host:` or `ssh://`: git over SSH fails inside the macOS sandbox, so the origin must be HTTPS), or whose
origin cannot be read; a Codex unit with a Codex reviewer (seatbelt
sandboxes cannot nest, so prepare such a study with `--reviewer claude`); an eval set outside `private/` or a
profile other than the study's two. The launcher then prints `the study exposure was refused; not launching`.
The program planner's boundary brief drops the map pointer for an enrolled program. A dry launch
(`orbit chain launch <run> <unit> --dry-run`) records the full exposure with `dry_run: true` and no model turn:
the measurement stays blocked until such a launch, on the real study folder, shows the expected records.

## Domain routing

`lib/design-map-routing.mjs` merges every matching task kind, task type and flow in that order, deduplicating
domains while preserving order. `designMap.routing` in project config replaces individual entries by qualified
key (for example `kind:feature`); see [config syntax and validation](CONFIG.md#design-map).

| Key | Required domains | On tag or scope |
| --- | --- | --- |
| `kind:bugfix` | testing-and-verification, code-design-and-refactoring, reliability-and-operations | concurrency, data-and-storage, security |
| `kind:refactor` | code-design-and-refactoring, architecture-and-boundaries, testing-and-verification | performance |
| `kind:feature` | architecture-and-boundaries, interfaces-and-apis, testing-and-verification | process-and-delivery, security |
| `kind:hook` | reliability-and-operations, security, ai-engineering-and-agents | none |
| `kind:ops-view` | interfaces-and-apis | performance |
| `kind:docs` | none | process-and-delivery |
| `type:DB` | data-and-storage, performance, distributed-coordination | concurrency |
| `type:RS` | none fixed | topic domains |
| `flow:brainstorm` | architecture-and-boundaries, interfaces-and-apis, process-and-delivery | topic domains |
| `flow:mint`, `flow:program` | process-and-delivery, architecture-and-boundaries | topic domains |
| `flow:einstein` | none fixed | topic domains |

These are the [consultation research defaults](research/design-map-consultation.md#kind-to-domain-routing),
with Einstein treated as investigation: it derives queries from its question. Topic domains can be any taxonomy
value. The pure module returns `required` and `onTag` lists; `onTag` lists are scope suggestions, not always-on
filters. Brief pointers name required domains plus explicit canonical domain tags (case-insensitive), and mint
and brainstorm append their explicit `--domain` hints. Explicit domains can extend the suggestions; filenames
are not automatically classified. Unknown kinds/types add no implicit domains, including the former AR/BF/CH
type guesses. Docs and research remain optional unless another matching key or an override supplies domains.

Task briefs use required routes to gate the consultation procedure described below; other flow pointers remain
search hints. Run `orbit design-map search <terms> --domain <domain>` with one flag per selected domain, then
inspect rows whose `applies_when` fits. Study consultation uses the routes frozen at assignment.
The defaults live in code; Orbit's own `.orbit/config.json` does not set this new nested key, so older installed
copies can continue reading its config during a program.

## Deployment layers, in cost order

The [measurement report](research/design-map-measurement.md) records a critic comparison that gave one Codex
reviewer a rendered map profile, with read access to the training corpus, on 20 one-sentence planted flaws. It found
no net gain (18/20 in each arm) and more irrelevant findings on flawed notes with the map (96 versus 71). Its
adjudication is provisional, the run deviated from its registration three ways, and its gate had no headroom: the
plain reviewer's 18/20 left room for a gain of 2, below the +3 the rule required. The delivery comparison never ran,
so nothing reached an implementer's brief and the report makes no adoption claim; [what the earlier tests can
support](research/design-map-test-validity.md) reads it no further than that. Ordinary briefs carry the pointer only
because the directive snippet has no measured benefit and costs prompt bytes in every brief.
Study profiles and snippets require a separate
training-only snapshot: the renderer does not automatically exclude the metadata's `held_out` entries,
and `corpusDir` exposes its source map. The protocol records the readiness gates before enrolment;
[Design-map study](#design-map-study) is the shipped setup that builds that snapshot and controls exposure.

1. Let agents and their read-only sandboxes read the folder directly, subject to their existing access rules.
2. Use `render profile` to supply a bounded Socrates review profile with `corpusDir` referencing the full map;
   see the [two-command Socrates recipe](SOCRATES.md#review-with-the-design-map).
3. Only the design-map study's legacy `snippet` treatment exposure opts into `designMapBrief(..., { snippet: true })`.
   It retains domain-ordered static ranking and a shared 1,200-character budget (Unicode code points,
   including the pointer and newlines), with whole directives and strongest-first/second-strongest-last
   placement within each domain. Its pointer and snippet are unchanged; control exposure still carries no map.
4. Use `search` when a task needs a relevant subset.
5. The brainstorm, mint, task, program-planning and Einstein briefs carry one pointer line naming the map folder
   (both folders, and `--map all`, when a project map is configured: [Serving the project map](#serving-the-project-map)) and
   `orbit design-map search --hybrid --rerank <terms>` when the embedding manifest matches the live entry hash,
   configured model and configured command (including defaults). Otherwise it names plain
   `orbit design-map search <terms>`, without an extra diagnostic for missing, stale or incompatible
   embeddings. The same line points to the `search` MCP tool on the `design-map` server when registered;
   it does not inspect or change client registration. This freshness check reads metadata and checks the binary file's presence and size;
   it never reads binary vectors or starts Python (legacy JSON manifests include their vectors inline).
   Search still validates vector contents when invoked.
   To enable hybrid pointers on a machine, install the optional Sentence Transformers dependency, cache
   the configured model, configure the interpreter if needed, and run `orbit design-map embed` using the
   [local setup recipe](#optional-local-embeddings-and-hybrid-search). Re-embed after changing the map,
   model or command. The program brief retains its 16,400-character cap.
   These lines require an existing `designMap.dir/index.json` and a valid current
   entry set. A missing map/index, invalid entries or rendering failure emits one diagnostic log line and
   no map content, including no pointer. Every brief rereads the entries to validate the current map.
   Task briefs add a numbered **Design map** procedure after **Tests that prove it**. Classes with required routed
   domains consult after the bugfix hypothesis and before the fix, or before writing other approaches. Search
   the project map first for decisions and incidents on the files or area touched (one or two queries), then
   each routed design domain once with an expected directive such as "Prefer X over Y when Z". Read only fitting
   `applies_when` rows: at most two gets per domain and four across both maps. If none fit, record the queries and
   `none found`, then stop without rephrasing. The PR body's `## Design map` names domains, queries, and each code's
   `applied` location or `not applicable` reason. Docs consultation is optional, with `not applicable` the default.
   This is instructed retrieval, not snippet injection; the consultation study measures it through the existing
   enrolment and launch path. Ops-dispatched tasks are outside that program-only study and consult as routed.
   The bugfix kind's **How** anchors consultation between the hypothesis and fix. BATCH's **How to do one** calls
   the same task renderer in `--design-map` output mode before drafting the approach, passing the backlog list
   on stdin. The existing `CHAIN_RUN_ID` and `CHAIN_UNIT` identify any study enrolment: control and excluded units
   receive empty output, treatment receives its frozen exposure, and malformed enrolment refuses without an
   ordinary-map fallback. The mode changes only which text is printed; it is not an arm-selection switch.
6. Register `orbit design-map mcp` for on-demand tool access in interactive Claude Code and Codex sessions,
   including sessions Orbit did not launch. See registration below.

Serving an assembled map: a build is frozen once an evaluation pins its hash, so a map that joins several builds
(the repaired book entries, an RFC intake, a project-history map) is a new folder, not an edit. `orbit design-map
assemble --out <new> <build> [<build> ...] [--drop-log <log>]` copies the entries, merges the trade-off tables,
records each build's name and hash, and splits, embeds and lints the result; `orbit design-map swap <new> <live>`
then renames it into the configured path, keeping the previous map beside it with a timestamp. Every later intake
repeats the same two commands against the same frozen builds, and a rebuild never changes `designMap.dir`, so no
MCP registration or brief pointer moves.

Brief-time cost measurement (2026-10-15, local built map, default MiniLM model): the existing brief took
2.53 s; creating a hybrid search session took 3.04 s and its first query another 3.73 s, versus 35 ms for
its next query. These are single local observations, not a latency guarantee. The added cold-start cost
keeps hybrid ranking out of dispatch; agents can request it through the pointer or a resident MCP session.

Brainstorm (`ops/brainstorm_brief.mjs` and `ops/brainstorm.mjs command`) and mint
(`ops/backlog_mint_brief.mjs`) still accept repeated `--domain <canonical-domain>` flags for compatibility.
Domains are validated and deduplicated, but ordinary briefs carry only the pointer regardless of domain flags,
task tags or task type. These callers never request `snippet: true`.

Retrieval commands do not execute directives or alter agent permissions. Build commands below run explicitly requested provider turns.

## Checking the PR consultation record

C1 checks the PR body's format; C2 resolves its codes locally. Neither judges whether an
`applied` claim matches the diff (review-based C3 remains deferred pending the A/B result).

```text
## Design map
Domains: architecture-and-boundaries, interfaces-and-apis, testing-and-verification
Queries: "prior validation decisions"; "keep one parser at the boundary"
- GEN-5-ONE_JUDGE: applied: the shared record parser
- GEN-3-UNKNOWN: not applicable: this change has no remote state transition
- none found (project map): "prior validation decisions"
```

Keep one verdict per line, optionally bulleted. Codes must match `CODE_PATTERN` from
`ops/design_map.mjs`; both code verdicts need a nonempty explanation. `none found (context)`
may include `: "query"` after its parentheses; record unavailable maps explicitly in that
context or explanation. `Domains:` and `Queries:` are metadata, not verdicts. Optional
consultation (for example docs) may use a bare `not applicable`. Duplicate sections,
malformed verdicts, and an empty section fail. Fenced examples and HTML-commented headings
cannot satisfy the record.

Four shapes that failed runs carried are also accepted (BF-MWBIW8OHJFBQ, from the audit in
docs/research/pr-pipeline-audit-2026-11.md): a `Queries` label with a parenthetical or with
nothing after its colon (`Queries (project first):`, `Queries, in order:`), followed by a
bulleted or numbered list of queries, each `- <label>: "<query>"` or `- "<query>"` in straight
or curly quotes, which the first verdict closes; a reason after the optional bare verdict,
`- not applicable: <why>`; a record that is the body's last section, followed by `Lesson:`
and the generated-with footer, which end it as a heading of any level or a `---` rule does; and a
source tag after the code, `- <CODE> (project): applied: <where>`, whose entry carries the code
alone. A refused line is reported as `line N: <what is wrong>`, one reason per fault: a domain
name or `none` where a code belongs (`- interfaces-and-apis: not applicable: <why>` is a
`none found (interfaces-and-apis)` line); a verdict word other than `applied` or
`not applicable`; a verdict or `none found` with no explanation or context; a query line
after the first verdict, or an unquoted query in the list; a bare `not applicable` under a
required record; and any other sentence, which is prose and belongs under another heading.

**Before it is published.** The format lint also runs where it costs nothing: in a project that sets
`designMap.requirePrRecord` to `true` in `.orbit/config.json` (off by default; Orbit's own config sets it), the
Claude plugin's rule-bypass guard lints a pull request's `## Design map` record before it is published. A
`gh pr create` or `gh pr edit` whose body is given as `--body <text>`, `--body-file <file>` or `-F <file>` and
fails the format-only lint, the same `lintDesignMapRecord` CI uses, is refused with exit 2, the linter's own
errors and `orbit design-map check-pr --body-file <file> --format-only`. The body is fixed locally: no CI run, no
close and reopen, no new push. The guard mirrors CI, so a body with no `## Design map` heading passes unless it
carries the study's arm B comment. It judges only a body it can read, and allows the rest: a command
substitution, variable or here-document as the body, `--fill`, `--body-file -`, a file that is missing or over
1 MiB, a `gh pr edit` that changes no body, and every other command. The guard is a Claude plugin hook, so a
Codex or Mirror session keeps the rule from its brief instead: the consultation steps say to write the body to a
file, run the check above and publish with `--body-file` only once it passes. The default chain brief publishes
from a file too: chain/briefs/AGENT.md, section 3, step 5 has a BATCH unit's agent write the body to a file, pass
the same check and open the pull request with `--body-file <file>`, so the brief and the consultation steps give
one instruction and the guard always has a body it can read. Without the key the guard reads nothing, so an
adopter changes only by choosing it.

**C1 — CI format lint.** The consultation study's treatment brief supplies an HTML comment
containing its frozen arm and required domains. Copy it unchanged into the PR body outside
the section:

```text
<!-- orbit-design-map: {"arm":"B","required_domains":["architecture-and-boundaries"]} -->
```

This is transport of the existing assignment, not a new arm selector. A nonempty required
domain list in arm B requires `## Design map`; arm A, exclusions, optional classes and
ordinary work without study metadata do not. Any section that is present is format-checked.
Malformed or repeated study comments fail. CI cannot independently attest to study enrolment:
missing metadata is ordinary work, so the study's exposure record remains the authority.
CI checks format only because the design and project maps live outside the repository.
A syntactically valid unknown code therefore passes C1 and fails C2.

The required `test` workflow lints the pull request's current body in its scope job (`--pr <number>`,
read through `gh api` with the job's read-only token), including backlog-only PRs. A separate
`design-map PR record` workflow lints each PR-body edit's own payload (`--event`) without cancelling or
republishing the suite. Its edit check is diagnostic unless the repository additionally
requires that check. Bodies are read as data, never interpolated into shell commands.
A re-run of the test workflow (`gh run rerun <run id>`) replays the run's original pull_request payload,
but the scope job reads the body as it is now, so after a PR body's `## Design map` record is
corrected a re-run of the same run accepts it: no new push and no close and reopen. The failing
step says so. A record pasted inside the brief's example fence is reported as fenced, by line.
[GitHub's pull-request activity types](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request)
describe when the edit workflow runs.

**C2 — local resolution before publication.** Save the exact proposed PR body and run:

```sh
orbit design-map check-pr --body-file pr-body.md --task backlog/<task>.md
orbit design-map check-pr --body-file - --task backlog/<task>.md --json < pr-body.md
orbit design-map check-pr --body-file pr-body.md --format-only
```

The command reads `designMap.dir` and an optional `projectMap.dir`. Each code must resolve
uniquely in those maps, including `not applicable` entries. An `applied` design-map entry must
be in a required domain. An `applied` project-map entry may be in any domain: the project-first
history search is unfiltered, while routed domains constrain design-guidance queries. The
resolved map, not the code's spelling, determines which rule applies.
`--task` reads kind/type and the canonical domain tags (case-insensitive) from task front matter and
uses `designMap.routing` overrides, the same set the task's brief consults (`taskDomains`): a docs task,
which routes no domain, may apply design guidance in a domain its own `tags:` names. A tag widens what may
be applied; it does not make the record mandatory. A study comment instead supplies the frozen required
domains, and task tags do not widen them. `Domains:` in the
body is descriptive and cannot grant an additional domain. With neither task nor study
metadata the required-domain set is empty, so applied design-map entries fail; uniquely resolved
project-map entries still pass. Unknown or ambiguous
codes, an unreadable configured map needed for code resolution, malformed input, or a missing
body/task file returns exit 1 with a diagnostic; success returns 0. `--json` includes each
resolved code's map and domain. No search, embedding or model calls occur. A record containing
only `none found` needs no map read.

Study agents must use their frozen snapshots, keeping live maps outside the check:

```sh
orbit design-map check-pr --body-file pr-body.md --dir <training-snapshot> --project-dir <project-snapshot>
```

With `--dir`, no project configuration or live map is read; omit `--project-dir` when the
study has no project snapshot. For a saved webhook fixture use
`node ops/design_map_check_pr.mjs --event event.json --format-only`; the required check uses
`--pr <number> --format-only`, which needs `GITHUB_REPOSITORY` and a `gh` login.

## Duplicate hygiene

Run `orbit design-map dedup --dir <map> [--threshold 0.92] [--apply]` against current embeddings.
The command reads the existing version-1 JSON or version-2 binary vectors of the map's embedded text;
it starts no model or provider. Missing, stale or invalid embeddings fail before entry edits.
Only active entries in the same domain are compared. The cosine threshold defaults to **0.92** and
accepts values from 0 to 1, inclusive. Every pair at or above it appears in the JSON output.

Automatic merging also requires **0.80 directive-token overlap**: the intersection divided by the union
of unique lowercase Unicode letter/number tokens, including stop words. The higher-confidence entry
survives (`stated` before `inferred`); equal confidence keeps the lexicographically earlier code.
Candidates below the lexical threshold go to `<map>/dedup-review.json`, with both codes, cosine and
token overlap. A candidate with either entry already retired in this pass also goes to review:
similarity through an intermediate entry never proves two other entries are duplicates.
The report is replaced on each pass and includes the map hash and thresholds it assessed.

Without `--apply`, entry files are unchanged; the review report is still written. With `--apply`, only
the loser's front matter changes to `status: deprecated` and `duplicate_of: <surviving code>`.
Bodies, citations and other entry fields are retained, and no entry file is deleted. Search, directives
and study brief snippets exclude deprecated entries; `get` and existing code links still reach them.
An applied pass changes the map hash, so run `orbit design-map hash` and `orbit design-map embed`
before the next vector-based pass, then restart existing MCP servers to refresh their snapshots.
Review and apply on your own map; Orbit's tests use synthetic maps only.

## Local MCP server

`orbit design-map mcp [--dir <folder>] [--project-dir <folder>] [--log <file>]` serves newline-delimited JSON-RPC on stdio with no new runtime
dependency. It implements initialization, tool discovery/calls and ping; stdout contains protocol messages only.
It supports MCP versions 2024-11-05, 2025-06-18 and 2025-11-25, negotiating other versions to 2025-11-25.
The batch-requiring 2025-03-26 revision is not advertised. Closing stdin ends the server.

| Tool | Arguments and result |
| --- | --- |
| `search` | Required `query` (1–2,000 Unicode characters), optional `max` (1–20, default 5), canonical `domain` and `source` (`project`, `design` or `all`, default `all`). Returns a JSON array of `map` (`design` or `project`), `code`, `title`, `directive`, `applies_when` (first clause, at most 160 Unicode characters), `kind`, `confidence`, and map-relative `path` in text content. Domain filtering happens before the limit; results are never padded to `max`. |
| `get` | Required `code`, optional `source` (default `all`: the design map, then the project map). Returns exactly one complete Markdown entry, including its front matter, then a line `Trust tier: <tier>; status: <status>; map: <design or project>` (see Unit format). Paths and citations are never accepted as lookup keys. |
| `directives` | A canonical `domain`, a `query`, or both, plus required integer `budget` (0–12,000 Unicode characters). With a domain and no query, lists at most 20 entries by stated confidence before inferred, then title ascending (code breaks ties), retaining the longest prefix of whole directive lines that fits the budget, including newline costs. With a query, uses the shared BM25 renderer and its context placement order; a query without a domain searches across domains. |

Phrase a search query as the directive you expect, for example, `Prefer X over Y when Z`, and call `get` on
at most two rows whose applicability fits. The `applies_when` preview ends at the first comma, semicolon,
sentence-ending punctuation or line break, then is capped at 160 Unicode characters; an empty field stays empty.
Use `get` to read the complete applicability, exceptions and rationale before applying a rule.

Search automatically uses **confined hybrid** BM25/cosine retrieval through the shared `searchMap`
seam when current embeddings match an explicitly prepared offline runtime. The server owns one
entry/vector snapshot and private resident embedding and cross-encoder children, each restarted at most
once after death. The adopted MiniLM reranker scores the top 50 fused candidates by default when its
prepared assets are registered; missing assets or scorer failure warn once and preserve fused order.
Both children close with the server. Missing or stale
embeddings never start Python. Incompatible policies, unavailable sandboxes and failed inference warn
once on stderr and use BM25; other tools and subsequent requests keep working. Every `search` result from a
degraded searcher also carries a second text block, `Degraded retrieval (<map> map): <reason>`, naming BM25
alone or fused order, so the agent reading the rows knows their ranking; the rows themselves stay one JSON
array. Restart the server to pick up map/index/runtime changes, including after fallback. Domain filtering precedes the requested result
limit (five by default, at most twenty). `get` and `directives` reread current entries; `get` returns bytes from that
validated read, scanned again when the read trusted the map's [validation record](#validation-record).

The MCP never executes `designMap.embed.command` or `designMap.rerank.command`. The CLI retains its operator-configured shell provider.

The server serves the project map beside the design map when one is named: `--project-dir <folder>`, else the
`projectMap.dir` of the project the server runs in, also with an explicit `--dir`. Claude Code and Codex start a
stdio server in the session's directory, so the one user-scope registration `orbit design-map setup` writes, which
names only the shared design map, serves each repository its own project map, none outside an adopted project,
and never the history of the project setup ran in. A session project whose configuration cannot be read leaves
the server on the design map alone, with one warning on stderr. `search` and `get` take `source`; `directives`
stays on the design map. Each map has its own
resident searcher and snapshot. With `source: all`, a project map that is unconfigured is simply absent and one
that cannot be read warns once on stderr and drops out; asked for alone (`source: project`), either is a tool
error. The query log's `top10` rows carry `map` when a search reached the project map, and keep their
design-only shape otherwise. [Serving the project map](#serving-the-project-map) has the search and brief side.

### Optional query log

Set `designMap.log` to a local JSONL file in `.orbit/config.json`, for example
`"designMap": { "dir": "knowledge/design-map", "log": ".orbit/design-map-queries.jsonl" }`.
Relative paths resolve from the main checkout; absolute and `~/` paths work too. Logging is **off when
unset**: no default file or directory is created. Both `orbit design-map search` and plain
`orbit design-map mcp` use this setting. CLI search also reads the log setting with an explicit `--dir`
when run inside an adopted project; outside adoption it searches without logging. An explicit-directory
search also continues if optional project configuration is invalid, with one logging warning.
MCP does the same: with an explicit `--dir` it logs to the `designMap.log` of the project the server runs in, so
each session's queries land in its own project's log; `--log <file>` names one instead, including outside
adoption. The user-scope registration carries no log, so changing the setting needs no setup rerun.

A search that may not write the log, as in a seedling's sandbox where the main checkout is denied, keeps its row
without a warning: the row waits in `design-map-query-spool-<hash of the log path>` in the project's ideas folder
(`ORBIT_IDEAS`, else `paths.ideas`), which a seedling can already write, so the sandbox gains no permission. The host
moves it into the log with `orbit design-map collect-log [--main <checkout>] [--ideas <folder>]`: a seedling's tab
runs that after the agent exits, and any search that can write the log does the same, so a tab closed early loses
nothing. Collected rows follow what the host wrote meanwhile, so order rows by `ts`. Because a sandboxed session
wrote the file, collection refuses a link, a fifo or a file over 16 MiB, and drops and counts any line that is not a
version-1 row. With no writable ideas folder either, the search warns once, as for any other logging failure.

Each MCP `search`, `directives` and `get` call, and each CLI search (`tool: "cli-search"`),
appends one version-1 JSON object with `ts`, `tool`, the
`query` or `code`, complete `parameters`, `request_id`, `session_id`, `latency_ms` and `top10`.
`top10` contains up to ten candidates in retrieval order, independently of the response's row limit
or directive character budget. Each has `code`, one-based `bm25_rank`, one-based `vector_rank` and
`rerank_score`; unavailable legs or scores are `null`. Search records the actual hybrid/rerank results,
including lexical fallback. Query directives retain BM25 ranking; domain-only directives retain
confidence/title ordering and have null leg ranks. `get` records the requested entry with null ranks.
Tool errors include `error`; a missing code has an empty `top10`. A search row also carries `reranker`, an
object keyed by map label (`design`, `project`) whose value names what ordered that map's rows: `"jev"`
([Jev reranking](#jev-reranking)), `"cross-encoder"` or null for fused or BM25 order; `jev_fallback`, keyed the
same way, appears only for a map whose Jev leg fell back and holds the reason code.

CLI `parameters` contains `query`, numeric `max`, boolean `hybrid` and `rerank`, plus supplied
`dir`, `command`, `rerank_k`, `rerank_model` and `rerank_command` options. `--map` adds `map`:
one CLI call still writes one row, with the combined candidates labelled by map. JSON versus text
output does not change the observation. Repeated `--domain` flags are recorded as a `domain` array;
`top10` follows that filter while retaining the original retrieval leg ranks.
`--max 0` performs no retrieval and records an empty `top10`.
Search failures after argument validation include `error`.

One random `session_id` identifies a server lifetime and is shared by its calls; `request_id` preserves
the client's JSON-RPC ID. Join a later `get` to earlier searches in that session by code and time.
Restarting a server creates a new session ID and appends to the same log. CLI calls use
`ORBIT_DESIGN_MAP_SESSION` when supplied by the agent brief or session environment; otherwise they
share a random ID for the process lifetime. When logging is configured, generated map pointers give
the agent a session value to set on every CLI command, joining separate shell processes into one
agent session. Each CLI call has a fresh UUID `request_id`.
The log contains the raw
queries and codes locally; it never receives entry bodies or citations. Entries and generated map
metadata cannot be log targets. An unavailable log warns once on stderr while retrieval continues;
stdout and the concise tool responses retain their existing shape.

### Runtime setup

Run these commands from an adopted project, using the installed Orbit command:

```sh
orbit design-map setup --check       # offline, read-only inventory; nonzero if missing or stale
orbit design-map setup --install     # explicit permission to install packages and download models
orbit design-map setup               # offline repair using already prepared local assets
```

Run `orbit design-map setup` after `orbit update` and after rebuilding the map, then restart existing MCP
sessions to pick up the runtime and index. A second successful run reports “nothing to do”. Setup prints
`ok`, `missing` or `stale` for the Python/Sentence Transformers environment, both local models, the runtime
manifest, current embeddings, and Claude Code and Codex registrations. It never edits map entries or project
configuration. A failed prerequisite is reported with a nonzero exit; ordinary retrieval remains available
through its existing BM25 fallback.

The manifest defaults to `~/.orbit/design-map/runtime.json`. `--runtime <absolute-path>` or
`ORBIT_DESIGN_MAP_RUNTIME` selects another manifest, which must stay outside generated map data, including
through symlinks. Setup uses an existing manifest's interpreter/model paths; otherwise its assets live beside
the manifest in `venv/` and `models/<organization>--<name>/`. To reuse an existing environment, supply
`--python /absolute/path/to/venv/bin/python`. Without that flag, `--install` creates the dedicated venv using
Python 3.13, 3.12 or `python3`, in that order of availability. Install a compatible Python first if the
machine has no supported interpreter or PyTorch build. Setup does not install Python or either client CLI.

Without `--install`, missing packages or local model files are reported without network access. To provision
a machine without downloads, copy a prepared environment and self-contained model directories to these
locations (or the paths in an existing manifest) and run setup with `--python`. With `--install`, setup
installs Sentence Transformers if needed and downloads/saves only missing or unusable configured models.
Models are saved into a new private directory before replacement; previous unusable assets are retained
in a sibling backup whose path is printed, so existing asset links cannot redirect installation writes.
Model loading always uses `trust_remote_code=False`; the check and all retrieval use local-only loading.

Setup writes version 1 of the existing confined runtime manifest: `python`, explicit `readOnly` runtime
roots, `models` keyed by the configured organization/name identity, and `rerank` with its model, local path
and `k`. On macOS the `readOnly` grants also name, file by file, each native library the prepared interpreter
loads from outside its prefix, its base, `/usr/lib` and `/System/Library`, under the install name the loading
image records (Homebrew Python's `_ssl` links `/opt/homebrew/opt/openssl@3/lib/libssl.3.dylib`): dyld checks
that path, not its realpath. On Linux setup derives grants for native libraries too, outside the interpreter's prefix,
its base, `/usr/lib`, `/lib` and `/lib64`: each is named by the path the ELF loader opened it by, which the loader
itself reports (`dl_iterate_phdr`), not by the realpath `/proc/self/maps` shows. That is the soname found on its
search path, usually a symlink such as a Linuxbrew or conda `lib/libssl.so.3`, or the path given to `dlopen`;
Bubblewrap binds the grant at that path and at its realpath. On either system a library is granted when its path or
its realpath lies outside the granted roots, and one that cannot be granted (inside the map) makes setup refuse with
its path named. Grants already in the manifest are kept, and one whose path no longer exists drops out. Setup and `--check` then prove the manifest end to end, as the `confined launch` row: one confined
embed and one confined rerank, launched as the MCP server launches them, must each score one text. A failure
names what the sandbox blocked; setup refuses before embedding or registering clients, and a path added to
`readOnly` by hand is kept on the next run. It derives the selected model's `commandHash` directly from the trusted configured
`designMap.embed.command` using `commandHash`, and records the configured query/passage prefixes.
It checks current entry hashes, model, provider identity, prefixes and vector integrity before deciding to
re-embed. Built-in CLI embedding, hybrid/rerank search and resident retrieval automatically use the prepared
interpreter and local models, while retaining the configured logical model/provider identity in the index.
They read the manifest selected by `ORBIT_DESIGN_MAP_RUNTIME` or its default home location; when using a
custom `--runtime` path, export it as `ORBIT_DESIGN_MAP_RUNTIME` for later CLI retrieval. Without a manifest,
the existing Python command behavior remains available, including for older or alternative model identities
that the manifest does not register. A custom indexing command continues
to run as configured; its environment, offline behavior and compatibility with the bundled encoder are the
operator's responsibility. Setup never runs that command merely to check it.

Setup discovers the installed Orbit copy from the machine's installation records, so the registered
absolute `bin/orbit` path never points at a dev checkout. It keeps unrelated client servers, removes an old
`design-map` registration by name, and adds a user registration in both clients with the absolute configured
map folder and `ORBIT_DESIGN_MAP_RUNTIME` in its environment. Claude's server name precedes its variadic
`-e` option. `--check` reads Claude's user record and Codex's per-server JSON configuration without starting
an MCP server or discovering authentication for unrelated HTTP servers.
`--check --install` still only checks. Starting the MCP server itself never edits client configuration.

The host must also provide macOS Seatbelt (`/usr/bin/sandbox-exec`) or Linux Bubblewrap (`/usr/bin/bwrap`)
with user namespaces enabled. On Linux, setup records the required system library trees when present;
it never changes host security policy. Unsupported platforms or unavailable sandbox facilities retain the
existing BM25 fallback. Ubuntu's AppArmor restrictions may require an administrator-provided Bubblewrap
profile; see [Ubuntu's Bubblewrap guidance](https://discourse.ubuntu.com/t/understanding-apparmor-user-namespace-restriction/58007).
Model assets and Python packages are trusted executable inputs; review them as installed software.

To populate a map from an existing canonical library built by
`docs/research/design-map-depth/corpus.mjs`, run this on each machine:

```sh
orbit design-map library-sections "$LIBRARY" --map "$MAP"
```

The map must be the root of a git clone outside the Orbit repository. The command verifies the library's
indexes and section hashes, copies complete canonical section payloads into `sources/`, and writes the
`segments.json` format the reader already uses. It skips and lists `fail` and `unsupported-format` books;
unfinished sources or malformed inputs refuse the build. Citation book/file names come from the library's
map bindings when available. Multiple editions sharing a citation retain the book alias and use a source-ID
filename for the additional edition; unbound sources use their source IDs.

This copy is **local-only**: before writing text, the command adds `/sources/` and `/segments.json` to the
clone's local `.git/info/exclude` (the common git directory for linked worktrees). It refuses if either output
is already tracked, never stages or commits, and writes nothing under Orbit's repository. Keep these exclusions;
do not force-add the private books. Rerunning rebuilds this command's outputs; unrelated manifests and source
files are not overwritten. The canonical library remains authoritative and unchanged.

With `designMap.sections: true`, MCP `search` then adds up to two whole matching guidance sections alongside
cards, selected independently with the same query and no score cutoff. The query log records the added
characters and estimated tokens. Restart an existing MCP server after rebuilding so it loads the new sections.
Leave the setting off to keep card-only searches. This command neither resumes the study nor uploads the corpus.

The exact trust boundary is:

- The Node server reads the selected map and ordinary Orbit configuration/runtime code. Generated entries,
  indexes, model identifiers, queries and citations are data. Card citation paths are never opened. With
  `designMap.sections: true`, independent BM25 retrieval reads whole segments from `segments.json` and the
  selected map's `sources/` folder, rejecting escaping paths and symlinks. It ignores external source roots in
  manifests. [Configuration and cost accounting](CONFIG.md#design-map) describe the opt-in. Linked maps,
  entry trees, entries and indexes are refused. Map validation, cache checks and rank fusion stay in the
  shared modules. Retrieval never installs packages, downloads models or writes indexes/locks.
- The encoder receives only query text and a manifest-selected local model path over stdin. The
  cross-encoder also receives the selected entries as text over stdin; it never opens their map files. A model name
  must be an explicitly registered `organization/name`; absolute/relative paths from generated metadata
  are refused even if project configuration agrees. Hash and prefix checks establish cache compatibility,
  not permission to read additional assets.
- The trusted read set is the manifest's Python launcher (including intermediate file aliases and its canonical target), explicit
  `readOnly` assets, selected model directory and the fixed bundled adapter (`design_map_embed.py` for embeddings or
  `design_map_rerank.py` for cross-encoder scores). Roots that include
  the entire map or filesystem root are refused. Do not put unrelated data or mutable project code inside
  trusted runtime trees. Launcher aliases never grant their containing binary directories. Other symlink
  targets outside the grants remain inaccessible. The child cannot read
  map entries or project sources unless the operator deliberately places them in a trusted runtime tree.
- macOS uses `/usr/bin/sandbox-exec` with deny-by-default Seatbelt rules, Apple's `dyld-support.sb` loader
  bootstrap rules, read-only `/System/Library` and `/usr/lib`, random/null devices, and metadata lookup for
  asset paths and their symlink ancestors. Additional permissions cover process execution/forking, the child's own process identity, hardware
  sysctls (`hw.*`, `machdep.cpu.*`), and `kern.osrelease`, `kern.ostype`, `kern.osversion`, `kern.version`,
  `kern.hostname` for Python's `os.uname()`. Other-process information is explicitly denied: a broad
  sysctl grant can expose parent arguments/environment despite the default denial. Network and other
  filesystem access remain denied. Apple's loader bootstrap
  includes OS Cryptex assets and root directory lookup, not general user data.
- Linux preserves uncovered exact interpreter-file aliases and omits redundant binds inside approved
  directories, avoiding hidden launcher mounts and symlink mount destinations. These aliases resolve to
  the already-approved interpreter; their containing directories are not implicitly readable. Bubblewrap uses a read-only root and read-only asset mounts, private process/network/IPC
  namespaces, no capabilities, a private `/proc`, and only the null device. Randomness uses the Linux
  `getrandom` syscall; no random device tree is mounted. A seccomp filter rejects socket
  and socketpair creation, io_uring, foreign ABIs and x32 syscalls (x86-64 and ARM64 supported). This also
  blocks loopback and Unix sockets; namespace isolation alone is not treated as a network prohibition.
- The child inherits no user environment or credentials. Python runs with `-I -B`, offline library flags,
  and a private temporary HOME/cache/cwd. Its only writable filesystem tree is that temporary directory
  (plus the null device and protocol pipes). EOF, timeout or inference failure terminates the child and
  attempts to remove its scratch directory; cleanup is best-effort if runtime code changes scratch
  permissions, or on abrupt parent `SIGKILL`/power loss. Cleanup failure cannot terminate the MCP server.

Requests are capped at 65,536 bytes per line and tool result text at 65,536 bytes. Optional source sections
share that result budget and are omitted whole, with a notice, when they do not fit. Oversized card/get results return
an error rather than partial files. Invalid inputs, missing/invalid maps, unknown domains and unknown codes
produce tool results with `isError: true`; malformed protocol messages produce JSON-RPC errors. Both leave
the server available for the next request. Tool errors are capped at 1,024 characters.

Folder resolution follows the CLI: use the project's `designMap.dir` (default `.orbit/design-map`), then
override it with `--dir` if supplied. Configured relative paths resolve from the project's main checkout;
relative `--dir` paths resolve from the server's working directory, and both support `~/`. An explicit
`--dir` needs no adopted project, so an absolute folder works in any repository, including an unadopted one; the
project map and query log still come from the session's project when it has adopted Orbit.
An unavailable project/map still permits initialization and tool discovery; calls report the error.

`orbit design-map setup` manages user registration for access from any repository. See
[Claude Code MCP configuration](https://code.claude.com/docs/en/mcp) and
[Codex MCP configuration](https://developers.openai.com/codex/mcp/) for client details.

**A seedling consults through this server.** Ops → SEEDLING starts it for both agents when the project has a built
map, on the host side, outside the seedling's shell sandbox: there the Jev leg has the network and the key, and the
query log is written in the main checkout, which the shell may not touch. The seedling's brief sends the agent to these
tools first and to `orbit design-map search` only when the server is absent
([the design-map server](OPS-MENU.md#seedling-brainstorm-a-read-only-sandbox-for-idea-sessions)). The launch names its command and arguments and starts it with
`ORBIT_DESIGN_MAP_RUNTIME`, as setup's registration does: without the manifest in its environment the server ranks
by BM25 alone. Under Codex, which hands a stdio server only a short list of variables, the launch also names the
rerank backend's key variable (`TYPESAFE_API_KEY` by default) in the entry's `env_vars`.

**Restricted sessions:** user registration alone does not include this server in brainstorm or Socrates.
Brainstorm uses the project's explicit `brainstorm.mcpServers` list, the launch's own `design-map` entry above and
Context7; Claude uses `--strict-mcp-config`, and Codex disables servers outside that list. To run a different
definition in a seedling, or to give one to the Socrates reviewer, add a read-only definition, which replaces the
launch's own:

```json
{
  "brainstorm": {
    "mcpServers": {
      "design-map": {
        "command": "node",
        "args": ["{ops}/design_map.mjs", "mcp", "--dir", "/path/to/design-map"]
      }
    }
  }
}
```

Socrates includes only names selected by the review profile's `mcpServers`; for Codex, a missing profile
list defaults to `brainstorm.reviewerServers`, while Claude defaults to none. Add `"design-map"` to the
profile list (and define it under `brainstorm.mcpServers`) to enable it for either reviewer. This preserves
the explicit server boundaries of read-only sessions. Study treatment snippets and generated Socrates
profiles remain available without opting into the server.

## Segment and distill a source library

`orbit design-map segment <sources> --out <segments.json> [--report]` reads only the exact
`<slug>/<slug>.md` or `<slug>/<slug>.txt` conversion in each book folder. It excludes `CONVERSION.md`
and `.described.md`, rejects linked sources and duplicate book codes, and records the source directory.
A fixed abbreviation/priority table preserves existing citation codes; other slugs derive their code from
significant word initials and follow in alphabetical order.

The chapter detectors recognize Markdown `# Chapter N.`, bare `CHAPTER N` with its following title,
`Chapter N: Title` running headers (first sequential occurrence), and `Topic N`. Four substantial sequential
chapters distinguish chapter starts from a contents list. Both backtick and tilde fences are excluded.
Long chapters split at headings, then blank lines, then line boundaries, up to 60,000 characters; pieces under
8,000 join or rebalance with a neighbour. A shorter book/chapter stays short. An individual line longer than
60,000 is refused for explicit preprocessing. More than 26 parts in a chapter is refused. Keys are
`<CODE>-<NN>[A-Z]`; books without chapter marks use `<CODE>-S001` windows after detected front matter.
Back matter starts at an index, bibliography, glossary or author heading anywhere after the last chapter start,
including an index starting at 63 percent of the file. Windowed books scan after their front-matter region.

```sh
orbit design-map segment sources --out knowledge/segments.json --report
orbit design-map distill knowledge/segments.json --raw knowledge/raw --parallel 4 --cap-usd 46
```

`distill` also accepts `--sources <dir>` to relocate sources, `--books <slug,...>`, `--only <prefix,...>`,
`--model <alias>` (extraction default `sonnet`), and `--max-7d <percent>` (default 80).
`--claude <executable>` and `--orbit <executable>` select provider/headroom commands, otherwise found on PATH.
Inputs and prompts retain original source line numbers. Image-only lines are removed and fenced code retains
eight lines followed by a continuation marker. Mostly index entries, numbered references, contents or code
are explicitly skipped by rule, without a model turn.

Each headless turn disables tools, settings sources, MCP servers, Chrome and session persistence, and runs in
an empty temporary directory. The prompt requests 6–24 atomic units without padding, one idea per unit,
in original words with cited lines. Pattern sections, summary lists, tips, red flags, checklists, tables and
worked examples have explicit extraction rules. Field limits are retained: title 12 words, directive/rationale
40, problem/trade-off 30, applicability/exceptions/anti-pattern 25, check 35. Structured schema and citation
ranges are checked before accepting units. This checks structure, not truth or the quality of the advice.

Results go to `<raw>/<book>/<prefix>.json`, including units/citations, range, usage, cumulative retry costs,
duration, skipped material and errors; `log.jsonl` records each attempted or deliberately skipped segment.
Existing nonempty units and explicit `skip` markers resume without another turn. A failed empty structured
response retries once. Independently, a temporarily missing CLI waits 30 seconds and retries up to four times
(five launch attempts). Failed attempts' reported costs remain in the budget.

The cap is cumulative across runs, computed from the log; a malformed cost log is refused. At most `--parallel`
turns are active (default three), and no queued turn starts after reported spend reaches the cap. Already-active
turns can exceed it because their final costs are not known beforehand. The headroom gate reads both 5h and 7d
windows before every book needing turns: above 90 percent 5h or the configured 7d line, it **pauses** and reads
again every ten minutes. Blocks, missing percentages or unreadable readings end the run. The multi-pass driver
retries outstanding segments at most three times and persists `distill-missing.json`, including on cap/block,
so later merge work can report every hole.

Historical first-build evidence (2026-10-14), not a benchmark of this Node port: the Sonnet trial cost USD
0.03–0.17 per 8,000–60,000-character segment and yielded 5–23 units. The full build used four turns in parallel:
820 segments, 11,930 units, about USD 121 notional subscription use, 40–90 seconds per segment and roughly
USD 0.01 per unit. Mechanical lint found 8 structural faults and 77 twelve-word quotation runs. The 5h window
reached its gate twice and the 7d window rose about 15 points. Field word limits halved output cost in the trial.

## RFC intake (`--class rfc`)

Use a separate sources directory containing the operator-selected RFCs, one plain-text `.txt` file per RFC
at the directory root (for example `rfcs/rfc9991.txt`). The filename is not the identity: the
`Request for Comments: <number>` header supplies it. Duplicate numbers, missing headers and linked files
are refused. This command does not choose or download a corpus.

```sh
orbit design-map distill --class rfc rfcs --raw knowledge-rfc/raw --parallel 3 --cap-usd 10
orbit design-map merge --raw knowledge-rfc/raw --out knowledge-rfc --sources rfcs --mixed-models
orbit design-map lint --dir knowledge-rfc --sources rfcs
# Optional manifest for inspecting sections, ordinary distill, or pipeline:
orbit design-map segment --class rfc rfcs --out knowledge-rfc/segments.json
```

The RFC layout supports numbered headings such as `2. Requirements` and `2.1. Delivery`, plus
lettered appendix intake. All headings must be unindented. Appendix starts may use `Appendix A. Title`,
`Appendix A: Title`, `Appendix A Title` or `A. Title`; nested headings use `A.1 Title` or `A.1. Title`
(and deeper forms such as `A.1.1 Title`). The canonical section identities are `A`, `A.1`, and `A.1.1`;
the heading prefix and final punctuation are removed from the title. Repeated identities are refused.
Each section is its own segment, ending before the next heading, so appendix clauses never inherit the
preceding numbered section's citation. Indented contents entries and contents lines with dot leaders are
ignored. Page headers, footers and form-feed lines do not start sections and are removed from the extraction
prompt without renumbering the original lines. Reference sections are skipped. Other sections without extractable material
may return an explicit empty result, which resumes without another provider turn. The existing provider
isolation, models, spend caps, headroom gates, `--books` (identities such as `RFC9991`) and `--only`
(section prefixes such as `RFC9991-2.1` or `RFC9991-A.1`) apply.

The separate RFC prompt and schema ask for one unit per normative clause or coherent group, with no target
unit count. Clauses of different strengths remain separate. `requirement` records the uppercase keyword;
`directive` must retain that keyword and its negation. MUST and MUST NOT yield `rule`; SHOULD and SHOULD NOT
yield `heuristic`; MAY yields a permission `heuristic`, never an obligation. The equivalent uppercase terms
REQUIRED, SHALL, SHALL NOT, RECOMMENDED, NOT RECOMMENDED and OPTIONAL are also supported. A described procedure
without a normative keyword uses `requirement: PROCEDURE` and kind `pattern` or `mechanism`. Lowercase prose
and keyword-definition boilerplate do not establish requirements. Confidence is `stated`; applicability and
exceptions must retain the protocol context. A normative directive can quote the clause (within the existing
40-word limit); other fields still face the twelve-word quotation gate. Mechanical checks validate the keyword,
negation, kind and cited passage, but do not prove the model captured every clause or preserved its meaning.

When a reply contains invalid units, distill keeps the valid units and sends one repair turn to the same
provider and model, subject to the remaining cumulative spend cap. The turn includes the numbered section,
the failing units and each unit's validation messages, asking for corrected units or separate clauses.
Repaired units face the same schema, citation-range and RFC checks. There is no second repair turn, including
when the repair response is malformed. The raw record aggregates both turns' costs, usage and attempts;
the cumulative log includes their combined cost and usage. Reaching the cap suppresses further repair or section turns.

After repair, passing units are written individually. The raw record's `dropped` array lists each rejected
unit's `code` and validation `messages`; an omitted correction retains the original failure. Corrections keep
the original slug (the first clause of a split keeps it), so a passing correction replaces that code's failure.
The optional `repair` object records whether the turn was attempted, the original failing units with their
codes and messages, and any repair error, including a cap that prevented it. A section with any passing units
has `error: null` and resumes without further spending, even if other units were dropped. If none pass, its
`error` records the refusal and a later distill run retries the section. An initially valid empty reply still
records an informative skip; an empty repair does not turn a refusal into a skip.

Codes are `RFC<number>-<section>-<SLUG>`, for example `RFC9991-2.1-SEND_FRAME`, `RFC9991-A-VALIDATE_TOKEN`
or `RFC9991-A.1-SEND_FRAME`; section identities retain their letter and dots. Citations record `class: rfc`,
numeric `rfc`, the section identity string and `section_title`, original line range, originating segment and
file, plus numeric `updates` and `obsoletes` lists parsed from the header (including continuations).
For `A.1. Delivery`, the citation has `section: A.1`, `section_title: Delivery`, `chapter: A.1 Delivery`
and `prefix: RFC9991-A.1`; `lines` and `segment` are inclusive, one-based ranges in the original file.
The shared `book` field holds `RFC<number>`. Publication and source lint check those facts against the text,
using the same requirement-strength validation for appendices and numbered sections.
Raw files live under `<raw>/RFC<number>/<section-prefix>.json`, for example `<raw>/RFC9991/RFC9991-A.1.json`.

RFC units pass through merge individually, preserving their codes, strength and citations. They are not
collapsed by the book similarity/duplicate merger, including when their wording is identical. Header
Updates/Obsoletes relationships deterministically add document-history topics to `trade-offs/<domain>.md`,
listing earlier and newer positions with their directives, even when vocabulary differs or no merge model
turn is available. A missing older RFC/domain is explicitly marked as not ingested here. The header determines
direction, not RFC-number sorting. These rows describe positions in time, not contradictory advice or a claim
that every clause in an updated RFC is replaced. An Updates relationship can affect only part of a document;
consult the cited clauses for applicability. Book-only merging remains unchanged.

Publication sets aside units that fail its gates and publishes the rest. `<out>/merge-refused.json` is
replaced on each merge, including a clean merge (an empty `refused` array). Its version 1 object records
`raw`, `sources`, optional `segments`, the `published` count, and `refused` rows with each unit's `code`,
validation `messages` and editable text `fields`. Quotations, directives over 40 words, missing checks and
ambiguous originating citations are reported individually. Refused units are also excluded from the
trade-off matrices. Merge exits successfully when it publishes valid entries; `--strict` restores whole-publish
refusal if any unit fails. Strict and all-refused runs write the report and exit 1, preserving any previous map.
Malformed input files, duplicate codes, model mismatches and operational errors still fail normally.

An optional shortening pass repairs refused text in a **new raw copy**:

```sh
orbit design-map shorten --refused knowledge-rfc/merge-refused.json --raw knowledge-rfc/raw --out knowledge-rfc/raw-shortened
orbit design-map merge --raw knowledge-rfc/raw-shortened --out knowledge-rfc --sources rfcs --mixed-models
```

Shortening uses one isolated Claude turn per batch (default 24 units), with no retry of malformed or empty
replies. `--batch`, `--model` (default sonnet), `--cap-usd` (default 15), `--max-7d`, `--claude` and `--orbit`
control the turn and its existing spend/headroom gates. Sources and the segment manifest come from the report;
`--sources` and `--segments` can override them after moving an intake. Only the refused text fields may change.
Codes, citations, requirement metadata and all other fields stay intact. RFC keywords and negation must match
exactly. PROCEDURE directives contain neither an uppercase requirement keyword nor a label such as `PROCEDURE:`.
Corrections must pass the original source and text gates, including the 40-word directive limit and the
twelve-word quotation detector; normative RFC directives retain their existing quotation exemption.

Citation refusals need manual provenance repair and consume no shortening turn, even if text also fails. Invalid, omitted or duplicate
corrections leave their original unit in the copy. `<copy>/shorten-refused.json` records unresolved units and
messages, and `<copy>/shorten-log.jsonl` records each batch's cost, usage and provider errors. Shortening exits 1
if any refused units remain or scheduling stops. Inspect the report before re-merging; another pass can consume
that report into another new copy. The command never overwrites an existing raw directory or publishes a map.

## Merge, quality gates, and the build driver

```sh
orbit design-map merge --raw knowledge/raw --out knowledge --sources sources --mixed-models --dry
orbit design-map merge --raw knowledge/raw --out knowledge --sources sources --mixed-models --cap-usd 14
orbit design-map lint --dir knowledge --sources sources
orbit design-map pipeline knowledge/segments.json --out knowledge --parallel 4 --distill-cap 46 --merge-cap 14 --mixed-models
```

`merge` reads `<raw>/<book>/*.json` and refuses malformed units or duplicate codes. Source paths are taken from
`--sources` or the `segments.json` beside the raw directory. `--segments <file>` explicitly selects that manifest.
`--domain <domain>` rebuilds one domain while preserving other domains' entries and matrices. `--dry` prints
clusters and the number of turns without writing files or calling a provider. `--parallel`, `--model`, `--max-7d`,
`--claude` and `--orbit` have the same meanings as for distill. The merge cap defaults to USD 15.

Clustering is deterministic per domain over lowercased title, slug and tag tokens, removing stop words and
applying the prototype's light suffix normalization. A token's weight is `log((N + 1) / (df + 0.5))` within its
domain. Similarity is shared token weight divided by the **smaller** unit's total token weight. Pairs scoring
at least **0.4** join in descending score order, with canonical code ordering to break ties; no cluster exceeds
**12** units. Singletons need no model turn. Historical first-build evidence: 11,930 units formed 9,044 clusters;
1,199 multi-unit clusters held 4,085 units, with a largest cluster of 12. Threshold 0.5 missed cross-book duplicates;
0.35 admitted vocabulary neighbours.

Merge turns combine identical ideas while keeping every input citation, retain distinct/opposing claims,
and return disagreements as a topic plus code/position rows. They must cover every input code exactly once in
`merged_from`: dropped, invented or repeated codes refuse the result. The canonical code is the first input code
among those merged. Source citations are assembled mechanically, not supplied by the model. A stated input
retains stated confidence. Rejected or absent results fall back to original units, one entry per unit, and their
clusters are listed in `map.json` as `clusters_missing`. Fallback entries face the same quality gates.

Turns run in batches of **24**, with the pausing headroom gate read before every batch. The worker pool also
checks cumulative spend before each launch. Results are resumable under `merged/<cluster>.json`; a fingerprint
of input units and model prevents reusing results after changed raw input. `merged/log.jsonl` retains cumulative
reported costs, usage, duration and errors, including failed attempts. Historical Sonnet merge turns took
6–90 seconds and USD 0.015–0.3 each; these are prototype observations, not a new Node benchmark.

`lint --sources <dir>` and merge mechanically reject a run of **twelve** source words in any unit text field,
folding case and punctuation, and print the matched run for inspection. They also reject missing source files,
unsafe paths, invalid line ranges and citations outside their originating segment. Segment provenance comes
from the manifest or the citation's recorded `segment` range; legacy entries need a manifest when they lack it.
`lint --segments <file>` selects one explicitly. Merge prompts ask to paraphrase flagged fields. A bad merge
cannot evade quotation refusal through its original-unit fallback. Named-term lists can trigger the detector;
showing the run lets a reader distinguish those from prose. No model grades the units.

Every unit field is in YAML front matter, with long fields repeated in the body. `index.json` contains all front
matter and relative paths. `trade-offs/<domain>.md` contains topic headings and one table row per position/code.
Publication stages all entries and validates their schema, duplicate codes and source checks before replacing
outputs. Existing published entries remain untouched on quality failure. `map.json` records counts by book/domain,
cumulative merge cost, unmerged clusters, outstanding distill prefixes, the same sorted-path/byte hash as `hash`,
and the seeded held-out split. Defaults are seed 20261014 and ten percent; override with `--seed` / `--held-out`.
The term index is rebuilt for the landed BM25 retrieval path.

`pipeline <segments.json> --out <map dir>` runs up to three distill passes, records `distill-missing.json` before
merging, then runs the same merge and mechanical publication gates. It defaults to `<map>/raw` and independent
cumulative caps USD 46 for distill / USD 14 for merge; `--raw`, `--distill-cap`, `--merge-cap` override these.
`--skip-distill` still records all outstanding prefixes. A cap permits publishing the available checked units
with holes disclosed; a blocked or unreadable distill headroom reading ends the pipeline before merge.

## Faithfulness repair

A built map's entries can say more than their books do: the first audit (RS-MV82K9IPPN2P,
[design-map-faithfulness.md](research/design-map-faithfulness.md)) found a possibility made categorical, a dropped
condition or an invented justification in about a third of a 200-entry sample. `orbit design-map repair` grades
each entry against the source lines it cites and makes the smallest edit that restores what the source says.

```sh
orbit design-map repair --dir <built map> --sources <books> --out <copy> [--provider codex|claude] [--model <m>]
  [--batch 30] [--parallel 5] [--usage-stop 90] [--codes <codes.json>] [--max-batches N] [--records <folder>]...
orbit design-map repair --stats --out <copy>
orbit design-map assemble --out <new map> <copy> [<other map> ...] --drop-log <copy>/repair/log.jsonl
orbit design-map swap <new map> <live map>
```

**The copy.** `--dir` is read, never written: a built map keeps the hash its evaluations pin. A missing `--out`
is made from the map's `entries/` and `trade-offs/` (not its `map.json`, so the copy's hash is its own); an
existing one must hold an `entries/` folder and lint. `--out` inside `--dir`, or the reverse, is refused under
every spelling (real paths are compared, and an existing folder by device and inode), and a lock in
`<copy>/repair/.repair.lock` holding the run's pid keeps a second run off the same copy (a lock whose process is
gone is reclaimed). Each
change is made field by field on the copy's entry, written with the map's own serializer (the one merge
publishes with) beside the entry and renamed over it, so a folded long field can never be left half-replaced.

**The rubric.** One prompt per batch (default thirty entries) gives the rubric, then each entry with one window
per citation: the cited lines marked `>>`, twenty lines of context either side. Up to 400 cited lines are shown
(the first run showed 160 in all); a longer citation's window ends with a line saying which cited lines are not
shown, and such an entry cannot be dropped. The grader
checks only the claim (title, directive and rationale) and grades it faithful, partial, unsupported or
contradicted, naming the failure modes (strengthened claim, invented rationale, dropped qualification or
exception, scope generalization, merge scope and others). It then keeps the entry, revises it or drops it:

- A revision is the smallest edit that restores the source's strength (a "can" must not read "always"), restores
  a dropped condition or exception (in the directive or in applies when / does not apply when), or removes a
  justification the source does not give. It never adds a claim, number, tool or example; it keeps the entry's
  voice; it never copies twelve consecutive source words.
- The editorial fields (problem, applies when, does not apply when, trade-off, check, anti-pattern) may go beyond
  the source and change only when the source contradicts them or a stated exception belongs in them.
- No field is ever emptied. A drop needs an unsupported or contradicted central claim and no narrower rule the
  windows would support.

This rubric took three pilots. The first dropped nearly everything because one citation's source path did not
resolve, so the grader saw no text; the second deleted useful trade-offs and checks as unsupported; the third, this
one, checks only the claim and never empties a field.

**Refusals.** The command enforces the rubric's mechanical rules on every reply rather than trusting it. A drop
graded faithful or partial, and a revision graded faithful, are applied as a keep. Within a revision, each field is
refused on its own, and the rest still applied, when it would empty the field, copy twelve consecutive words of
the windows shown (a stricter test than `lint --sources`, which reads the cited lines only), add a field the entry
did not have (except applies when or does not apply when, up to forty words), grow by more than a fifth plus two
words, add a number that appears neither in the entry nor in its windows, or make the directive longer than forty
words. On the first run's 6,443 field changes, the growth limit would have refused 47. A refused revision's offered
fields are recorded with the refusal.

**Sources.** A citation's file is found under `--sources` as `<book>/<file>`, then `<file>`, then
`<stem>/<file>` (a converted book's folder named after its file), whatever the file's extension; links and paths
out of the folder never resolve. An entry with any citation that does not resolve, or whose cited lines run past
its file, is skipped and listed in `repair/no-source.json` with what was missing: it is never sent, so it is never
revised or dropped for want of text.

**Order and provider.** Merged entries (several books, or `merged_from` longer than one) go first, since merge scope
was the audit's most common failure, then the rest in an order seeded by SHA-256 of seed 20261015 and code, so a run
stopped early leaves a uniform sample repaired rather than the first domains. `--provider codex` (the default) runs
`codex exec -s read-only` with the same read-only configuration as the Socrates reviewer, the JSON schema as
`--output-schema` and its configured MCP servers switched off (not `--ephemeral`: the usage gate reads the weekly
window from the session file each turn leaves); `--provider claude` runs `claude -p` with
the distill turn's isolation. Either way the turn starts in an empty temporary folder with no `ORBIT_`, `CHAIN_` or
`CLAUDE_CODE_` variables, and sees only the prompt. `--model` passes a model name through.

**Records and resume.** Everything is under `<copy>/repair/`: `batch-NNNN.json` per finished batch (its codes,
seconds, the weekly usage reading it started at, and each result), `log.jsonl` with one line per grade (code,
grade, modes, the applied action, the reason, changed fields with before and after, any refused field with its
reason, the `verified` event) and per failed batch, `no-source.json` and `schema.json`. The format is the first
run's script's, so a copy that script left resumes as it is: a code with a result in any `batch-*.json` is skipped,
new batches are numbered after the highest recorded one, and `--records <folder>` adds another folder's records to
skip without writing there. A result row in `log.jsonl` marks its code graded too, so a run killed between an
entry's edit and its batch record does not grade it twice. A batch with no valid reply leaves no batch record and
its entries are retried by the next run; so is a code missing from a reply. A dropped entry stays in the copy: `assemble --drop-log
<copy>/repair/log.jsonl` leaves it out. A keep graded faithful, and a revision applied, each with nothing refused, append
`verified: {by: process:design-map-repair/1, at}`.

**Rate limits and the usage gate.** A reply that does not come back is tried again once; a rate limit (a 429 or a
rate-limit message) backs off 1, 2, 4, 8, 8 and 8 minutes before giving the batch up for this run. Before starting
each batch, the command reads the provider's weekly window through `orbit chain headroom --json --cached
--provider <provider>`; at or over `--usage-stop` percent (default 90) it starts no more batches, lets running
ones finish and prints why it stopped. An unreadable reading stops it too, and so does a provider error that
says its usage limit is reached (the window will not come back within the back-off). It prints a JSON summary: entries
already processed, to grade, graded, kept, revised, dropped, refused fields, verified, failed batches, the usage
at start and end, and the lint of its output. That lint reads the copy as `lint` does and runs `lint --sources`
over the entries this run revised (with the map's `segments.json` when it has one); an invalid entry or a
quotation exits 1.

**What it measured.** The paired re-audit (RS-MV85NF5KKJWY,
[design-map-faithfulness.md](research/design-map-faithfulness.md#paired-results)) graded the same 150 entries
before and after the repair, in fresh sessions with the condition masked: fully faithful rose from 39.3 to 58.0
percent, and unsupported plus contradicted fell from 4.7 to 2.7 percent. The first run (2026-10-15, the script this
command ports) processed 5,430 of the first build's 10,991 entries before the Codex weekly window reached its gate:
revise 3,699, keep 1,722, drop 9. The command completed the remaining 5,561 on 2026-10-22 to 2026-10-23; totals
over all 10,991 first-build entries are revise 7,437, keep 3,534, drop 20, refused fields 31, verified events
5,533 and no entries skipped for missing sources. The script-graded 5,430 still have no `verified` event.
The [completion record](research/design-map-build.md#faithfulness-repair-completion) gives the retry, usage,
lint cleanup and swap to the served map of 17,072 entries, hash `23718074`. The fourth intake's run over 4,044 entries
([design-map-build-batch4.md](research/design-map-build-batch4.md#faithfulness-repair)) moved Codex's weekly window
about 0.6 points per 100 entries.

## Models and allowance

Extraction defaults to **sonnet**; merge defaults to **haiku**. Each command accepts `--model <alias>`.
Every raw and merged result file and every turn log line records the selected stage model, including failures;
singleton merge records say `turn: false` and preserve `source_models`. Merge records the extraction models
separately from the selected merge model. Resume fingerprints include the merge model, so changing it does not
reuse a turn made by another model.

The model compatibility rule is literal: merge refuses raw files whose recorded model differs from the merge
run's model, with a one-line reason. Unknown models are also refused. Pass **`--mixed-models`** explicitly to
permit differing provenance. Consequently, combining the Sonnet and Haiku defaults requires that override:

```sh
orbit design-map distill knowledge/segments.json --raw knowledge/raw --model sonnet
orbit design-map merge --raw knowledge/raw --out knowledge --sources sources --mixed-models
orbit design-map pipeline knowledge/segments.json --out knowledge --mixed-models
# Or select the same model for both stages:
orbit design-map pipeline knowledge/segments.json --out knowledge --distill-model sonnet --merge-model sonnet
```

`pipeline` accepts `--distill-model` and `--merge-model` independently (`--model` sets both unless overridden).
It checks differing selected models before any extraction spend. Existing raw data still faces the merge's
provenance check. Deliberately skipped segments remain resumable regardless of the current model selection.

On the subscription path, account usage windows are the binding constraint. Merge compares only two to twelve
short units, making Haiku the cheaper default; extraction keeps Sonnet for the quality of checks and citations.
Allowance options, in order: the built-in **pause gate**, Haiku for merge, **idle-hours runs** for heavy stages,
and an operator-provided **batch-endpoint key** for library-sized intakes. This port does not acquire a key or
switch to a paid batch API. The historical costs above describe the first build only.

## Development retrieval benchmark

Use the [300-question development set](research/design-map-dev.md) to tune retrieval before the once-only
frozen evaluation. Its known-item metrics use the complete map as candidates and exclude held-out entries
only as question targets. With `MAP_DIR` set to the expanded configured map folder, run:

```sh
node docs/research/design-map-dev/evaluate.mjs "$MAP_DIR" > results-bm25.json
```

The evaluator refuses a different map hash. These are comparative development scores, not general recall.
See the research report for the pending hybrid adapter and embedding prerequisites.

## Resident hybrid search and vector storage

`embed` writes `index-vectors.f32` (row-major little-endian float32) and a version 2
`index-embeddings.json` manifest: map hash, model, dimension, ordered codes, command hash,
byte length and SHA-256 checksum. The reader checks the manifest, file type, length,
checksum and finite nonzero vectors before retrieval. Missing, stale or corrupt vectors
produce one warning and BM25 results. Version 1 JSON vectors remain readable, so existing
maps do not require an immediate re-embed. A new `embed` replaces them with binary storage.
An interrupted publication of the data/manifest pair fails validation safely.

Long-lived callers use `createMapSearcher(dir, options)` from `ops/design_map.mjs`:
`await searcher.search(query, {max: 20})`, then `searcher.close()` when finished.
Each instance owns a validated snapshot of entries, term index and vectors. Recreate it to
see map updates. Optional `query_prefix` and `passage_prefix` metadata is preserved in binary
indexes and checked against `queryPrefix`/`passagePrefix` options; resident queries apply the
saved query prefix. This keeps storage and resident retrieval compatible with model-specific prefixes. The trusted configured command receives `ORBIT_EMBED_STREAM=1` and must
flush one JSON response per JSON input line without waiting for EOF. The bundled Python
adapter loads one CPU model and supports this protocol; ordinary indexing still batches.
Requests are serialized on a private child's stdin/stdout. One restart is allowed after
child death; malformed responses, timeout or exhausted restart fall back with one warning
for the session. Closing the caller terminates the child's process group. After a child exits on
its own, its PID still names that group only while the group has members and no other process holds
the PID; the caller signals the group only when both probes say so, and releases its pipes either
way. Distillation's provider runner applies the same check at completion. No shared socket,
network service, vector database or model download is involved. One-shot CLI semantics and
its startup cost remain unchanged.

### Real-map latency measurement (2026-10-15)

Measured on an Apple M1 Pro laptop, CPU inference only, Python 3.13, cached
`sentence-transformers/all-MiniLM-L6-v2`, 10,991 entries and 384 dimensions. The machine was
shared with other agent/test processes; these are wall times under that load, not isolated
microbenchmarks. Each row uses the same twenty distinct queries, `max: 10`, sequentially.
Percentiles use nearest rank (`ceil(p * n)`). Every measured query returned ten results with
no fallback warning. The earlier operator observation (2026-10-14) was approximately 16 s
for one hybrid CLI call and 230 s to embed the map.

| Path | n | p50 | p95 |
| --- | ---: | ---: | ---: |
| Before: one-shot CLI, JSON vectors | 20 | 10.071 s | 15.403 s |
| Before: loaded-map caller, JSON vectors, fresh embedder per query | 20 | 4.958 s | 6.467 s |
| After: one-shot CLI, float32 vectors | 20 | 8.108 s | 11.675 s |
| After: resident caller, float32 vectors and loaded model | 20 | 0.032 s | 0.045 s |

The resident row excludes initial snapshot loading (6.484 s) and one cold model query
(6.843 s), both measured separately. It meets the **warm resident p95 < 1 s** target;
the first call still pays startup. Before/after CLI runs use
`node ops/design_map.mjs search --hybrid <query> --json --max 10`. The before loaded-map
caller caches entries/term index/vectors but calls the original `embedTexts` and cosine/RRF
functions for every query. The after caller creates one `createMapSearcher`, runs one
warm-up query, then times twenty awaited `search(query, {max: 10})` calls before closing.
The binary run uses a scratch copy of the same real map and converts the existing vectors
without re-embedding; the operator's live JSON index remains usable and unchanged.

Storage drops from **88,882,583 bytes** of JSON to **16,882,176 bytes** of float32 plus
**432,874 bytes** of metadata: **17,315,050 bytes total**, an 80.5% reduction.

Queries, in order: prepared launch; cache invalidation; retry failed requests; database
transaction isolation; avoid race conditions; interface boundaries; distributed consensus;
testing concurrent code; graceful shutdown; backpressure queues; monitor service health;
secure input validation; memory allocation; schema migration; idempotent operations;
event ordering; dependency injection; performance measurement; error propagation; reduce coupling.

## Optional cross-encoder reranking

`orbit design-map search --hybrid --rerank "prepared to launch" --max 10` scores the top 50 fused candidates
jointly with the query, then returns the requested number in descending cross-encoder order. `--rerank-k N`
sets the candidate count independently of `--max`. Entries below that prefix retain their fused order,
and equal cross-encoder scores retain fused order. JSON retains the original `score` and adds `rerank_score`
only to rescored entries. A failed scorer warns once and returns the unchanged fused order.

The cached local default is `cross-encoder/ms-marco-MiniLM-L-6-v2`; `--rerank-model` and `--rerank-command`
override [configuration](CONFIG.md). The bundled Python adapter requires Sentence Transformers, loads
local files only with remote code disabled and forces CPU execution. It never installs or downloads anything.
The [development experiment](research/design-map-dev.md#cpu-cross-encoder-reranking-predeclared-rule)
records the adoption decision. MCP reranks by default with a resident cross-encoder, and briefs advertise
`--hybrid --rerank` when embeddings are current. Brief generation only inspects metadata; it does not load
a model or inject domain directives. Explicit CLI searches keep reranking opt-in.

## Jev reranking

A project can have the design map's reranked searches scored by Jev 1.14 through OpenRouter instead of the local
cross-encoder, with the cross-encoder as the fallback. The larger pre-registered study
([design-map-jev-rerank-larger.md](research/design-map-jev-rerank-larger.md), T-MVSRHPC595QM) is the evidence:
on 160 fresh design-scoped agent queries, Jev at window 50 raised hit@5 from 70 to 101 of 160 (36 gained, 5 lost,
exact McNemar p = 7.8e-7) and nDCG@5 from 0.468 to 0.803 over the production hybrid plus MiniLM, at an end-to-end
p95 of 928 ms with 50 requests in flight and USD 0.00096 per query. Every registered condition held, so the study's
rule adopted Jev for design-map searches; this section is the implementation (T-MVTDP8C3CBRK).

**Is it firing?** A cooldown or a refused key leaves the search on the fallback order, so `orbit gates check` asks
the backend directly, and TOKENS's `jev:` line shows the last state a search or a check reached ([GATES.md](GATES.md)).
A project can move the leg to another door with `gates.rerank`. The default door is TypeSafe's own; the study above
measured the same Jev 1.14 release through OpenRouter.

**Enabling.** Set `designMap.rerank.jev` to `true` in `.orbit/config.json` ([CONFIG.md](CONFIG.md#design-map)) and
put a TypeSafe key in the `TYPESAFE_API_KEY` environment variable of the shell that runs the CLI or the MCP
server. It is off by default; Orbit's own config turns it on. With it on, every search that reranks the design map
takes the leg: the CLI under `--hybrid --rerank` (a plain or BM25-only search is unchanged) and the MCP `search`
tool, which reranks by default. The leg runs only on the design map: **a project-map search never sends anything**
(`--map project`, `source: project`, and the project half of `--map all` or `source: all` keep the cross-encoder),
because that map's queries need their own decision before they leave the machine. The MCP reads the switch from
the project the server runs in, as it reads the log setting; it still never executes a configured command.

**What leaves the machine.** Only the design-map query and, for each of the fused, filtered first 50 candidates,
its passage: title, directive, problem, applies-when and does-not-apply-when, the five fields the study scored.
Each pair is one request to TypeSafe's System One API (`https://api.typesafe.ai/v1/systemone`, model `jev-1.14.0`)
or to the door `gates.rerank` names, all 50 in flight together, asking the study's registered question unchanged (rubric
`design-map-rerank/1`, SHA-256 `5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b`, pinned by
`tests/design-map-jev-production.test.mjs`). The key travels only in the bearer header. Nothing in a response is
executed, opened or treated as a path: each is one Noul in [0, 1], and the search accepts it only when the response
names the pinned snapshot (`jev-1.14.0`; through OpenRouter, `typesafe/jev-1.14-20261014`). Entry bodies, rationale and citations, the project map, and
anything outside the window stay on the machine. `ops/design_map_jev.mjs` holds the leg; production imports
nothing from the research folder.

**Ranking.** The window sorts by Noul, descending; equal Nouls keep fused order; a pair that got no score sorts
below every scored one, with a null `rerank_score`; entries after the window keep their fused order. JSON rows and
the query log's `top10` carry the Noul as `rerank_score`. In a `--map all` or `source: all` search the two maps'
rows interleave by rank, since a Noul and a cross-encoder logit do not compare; two maps sort by score only when
the same reranker scored both.

**Fallback.** A search is never slower to fail and never fails because of Jev. The cross-encoder scores the same
window while the Jev requests are in flight, so the fallback order is ready when it is needed. The leg follows the
research client: at most two attempts per pair and 30 s per attempt, a 429's Retry-After honoured up to 5 s, and
the recipe's stop after four consecutive failed attempts, which ends a dead provider's retries in one round. When
the key is unset, a request times out, the provider answers 401, 403, 429 after its retry or 5xx, or a response
names another snapshot or a malformed answer, the search returns the cross-encoder order (or the fused order when
the cross-encoder is also unavailable) and says so: the CLI prints `design-map: jev reranker: <reason>; using the
cross-encoder order` on stderr, and the MCP adds that line as a `Degraded retrieval (design map): ...` text block
to that call. The reason is a code (`missing-credentials`, `timeout`, `unauthorized`, `rate-limited`, `http-503`,
`unexpected-model`, ...), never the key. A 401, 403 or wrong snapshot stops the leg for the rest of the session; any
other search in which no pair scored rests the leg for five minutes before the next search tries again; a search
in which some pairs scored uses them.

**Behind a proxy.** The leg's requests honour the proxy variables (`lib/proxy-fetch.mjs`): where `HTTPS_PROXY`,
`https_proxy` or `ALL_PROXY` names an `http://` proxy and `NO_PROXY` does not name the endpoint, each request goes
through a CONNECT tunnel, so the leg works in a session whose only egress is that proxy (a seedling's sandbox).
The key travels inside TLS with the endpoint; the proxy sees only the endpoint's host. A proxy that refuses or
cannot be reached reads as `network-error`.

**Query log.** Each row's `reranker` names what ordered each map's rows, keyed by map label (`"jev"`,
`"cross-encoder"` or null), and `jev_fallback` carries the reason for any map whose Jev leg fell back, so a later
study can compare the rerankers on real traffic ([Optional query log](#optional-query-log)).

## Project-history intake

`orbit design-map segment --class project <repo>` snapshots the history a model cannot know. This is the
first build step of the [project knowledge map](research/project-knowledge-map.md); the built map is served
beside the design map by search, the MCP server and the brief pointer ([Serving the project map](#serving-the-project-map)).
Existing lint, embed, search and MCP also accept it alone with `--dir <project-map>`.

Configure the output per project in `.orbit/config.json`:

```json
{
  "projectMap": {
    "dir": "~/project-history-map",
    "memory": "~/project-memory"
  }
}
```

`projectMap.memory` is optional. The default is the project's Orbit memory folder if present. It must be its
own committed Git repository. Configured relative paths resolve from the main checkout; an explicit `--memory` path resolves from the target repository. An explicit missing folder is an error. Intake also reads committed `memory/**/*.md` in the project; it excludes
`MEMORY.md` and `INBOX.md` indexes. Output and sources must live outside all checkouts of the repository. `--sources` overrides
the configured map's `sources/` folder, and `--memory` overrides the external memory repository.

```sh
orbit design-map segment --class project . --out ~/project-history-map/segments.json --report
orbit design-map distill --class project . --raw ~/project-history-map/raw
orbit design-map merge --raw ~/project-history-map/raw --out ~/project-history-map --model sonnet
orbit design-map lint --dir ~/project-history-map
orbit design-map embed --dir ~/project-history-map
orbit design-map search 'why did we choose fencing' --dir ~/project-history-map
```

The sources are closed Markdown tasks under `<backlog.dir>` (default `backlog/`): a task record whose front-matter
status is DONE or WONTFIX, wherever it sits, and every file under `<backlog.dir>/archive/`, the frozen history of
older closes (an open task is skipped; a task record outside `archive/` without a status is refused), including
front matter, acceptance criteria, body, agent decisions and root causes; committed Markdown under
`docs/research/`; memory topics; and merged pull request titles and bodies. The first intake uses
`gh pr list --state merged --json number,title,body,mergedAt,mergeCommit,url` with a 10,000-record ceiling and
refuses a result at that ceiling rather than silently truncating it. `--prs <recorded.json>` accepts that exact
array offline. The list is saved once in a repository-bound envelope as `sources/pull-requests.json`; subsequent runs use the snapshot without
network access. Task and research files are read from `HEAD`, never from uncommitted edits. External memory is
read from its own `HEAD`.

Each snapshot contains `project-sources.json` bound to the checkout family and origin remote, with source kind, stable identity, repository (`project` or
`memory`), path, commit, source filename and SHA-256. Tasks are identified by `task:<ID>`, PRs by `pr:<number>`,
and research and memory by `path:<repository>:<path>@<commit>`. PR records retain their merge commit. Segments
carry that provenance and original line ranges; long sources are split at line boundaries below 60,000
characters. A snapshot is immutable: a changed repository identity or commit requires a new sources directory. Changed
snapshot bytes fail checksum validation. A later commit is taken in by the refresh
([Keeping the project map current](#keeping-the-project-map-current)), never by a second intake into the same folder.

Units keep the existing entry fields for retrieval and add a `details` mapping with these required fields:

| Kind | Required details |
| --- | --- |
| `decision` | `choice`, `why`, `alternatives` (rejected choices and reasons) |
| `incident` | `symptom`, `cause`, `fix`, `guard` |
| `finding` | `result`, `denominator` (positive integer observations), `date` (valid YYYY-MM-DD) |
| `convention` | `rule` (a repository-enforced rule) |
| `gotcha` | `trap`, `workaround` |

Lexical search and embedding passages include these details, so a rejected alternative, incident cause or
measured denominator can be retrieved even when it appears only in the structured evidence.

The provider must omit candidates whose source lacks any required detail. Every accepted unit has stated
confidence and a citation supplied by the pipeline, including its source identity, path at commit and lines.
Project lint checks membership in the immutable source set even without `--sources` (using `segments.json`,
then the map's `sources/`). This proves provenance, not semantic faithfulness; an invented explanation still
needs a source audit. The twelve-word quotation gate applies to the details as well as common entry fields.

The shared scanner used by `tests/scan.test.mjs` refuses denylisted names (including long-name substrings),
non-placeholder home folders and known secret shapes throughout an entry, including structured details and
citations. Diagnostics name the kind of violation without echoing its value. Raw source snapshots and provider
records remain local outside the repository; they can contain private source material.

Project distill reuses the isolated provider, headroom and cumulative cost gates, resumable raw records, and
one repair turn for rejected units. Headroom is checked before each batch of up to 24 project sources. Valid siblings survive a failed repair; remaining dropped units and their
messages stay in the raw record. An informative empty extraction is resumable. Merge preserves project units
individually, without another model turn, so it cannot blend a decision's alternatives with another incident's
cause. It uses the same publication gates and `merge-refused.json` set-aside as other intakes. The defaults
remain Sonnet extraction and Haiku merge; the example selects Sonnet for merge provenance compatibility even
though project singletons consume no merge turn.

## Serving the project map

A project configures its project map beside its design map, in `.orbit/config.json`:

```json
{
  "designMap": { "dir": "~/design-map" },
  "projectMap": { "dir": "~/project-history-map" }
}
```

`projectMap.dir` is the folder the [project-history intake](#project-history-intake) builds into (its `sources/`
and `segments.json` live there too). Both maps live outside the repository and are read by the same tooling;
the project map keeps its own hash, embeddings and refresh cadence, so it is never assembled into the design map
and the design map's evaluations keep their pinned hash.

**Search.** `orbit design-map search --map project|design|all <terms>` reads one map or both. Each map ranks its
own hits (BM25, `--hybrid` fusion and `--rerank` as flagged, with one reranker per map); rows from two maps then
interleave by rank, or sort by score when every row has one from the same reranker, since BM25 and fused scores
are per corpus and a design map's [Jev](#jev-reranking) Noul is not the project map's cross-encoder logit. Each
row is labelled with its map: a first `map` column in text output, a `map` field in `--json`.
Without `--map` the command keeps its design-only output. The multi-map layer is `ops/design_map_maps.mjs`, the
entry `orbit design-map` runs: it collects one ordinary search per map through `ops/design_map.mjs` in the same
process, then prints the combined results and writes one query observation. `--dir` names one folder, so it combines only with
`--map design`. With `--map all`, an unconfigured or unreadable project map leaves the search on the design map
alone, with one diagnostic on stderr; `--map project` refuses in those cases.

**MCP.** The `search` and `get` tools take `source` (`project`, `design` or `all`, the default) and return the
map label; the [Local MCP server](#local-mcp-server) section has the rules. `orbit design-map setup` registers
only the shared design map (`--dir`); the server takes `projectMap.dir` from the project each session runs in, so
every project keeps its own history.

**Briefs.** Every brief that names the design map carries one pointer line, with no entry text. With a project
map configured it names both folders and `--map all`:

```text
Design map: <design folder>; project map: <project folder>; search: orbit design-map search --map all [--hybrid --rerank] <terms>. MCP: design-map search (source project|design|all, when registered).
```

The Einstein brief and the program planner's brief put the project map first (`Project map: <project folder>;
design map: <design folder>; ...`), since investigating and planning are where "we tried that, here is why it
failed" matters most; the brainstorm, mint and task briefs keep the design map first. `--hybrid --rerank` is
advertised only when both maps have current embeddings, so the pointed-at command runs without a fallback
warning. An unconfigured project map changes nothing and logs nothing; a configured but unreadable one logs one
`design-map brief:` line and the pointer names the design map alone. A design-map study's explicit `--dir`
pointer never names the project map.

**Orbit's own map.** The first intake of Orbit's history (NF-MV8S9J43MM98) built into a dated folder under the
operator's home; a copy of it is served from `~/orbit-project-map-live`, which Orbit's `.orbit/config.json` names as
`projectMap.dir` (2026-10-24), and the refresh below keeps it current. The dated intake folder stays frozen as the
acceptance record. On a machine without that folder the pointer names the design map alone, after one diagnostic.

## Keeping the project map current

A project map built once goes stale within a program: every closed task and merged pull request is history the map
does not have. `orbit design-map refresh --class project [<repo>]` takes in what changed since the last build, at a
cost that scales with the change and not with the history.

```sh
orbit design-map refresh --class project .                       # the configured projectMap.dir, Haiku, USD 10 cap
orbit design-map refresh --class project . --model sonnet --cap-usd 5 --prs recorded.json
orbit design-map refresh --class project . --provider codex --max-turns 12 --prs recorded.json
orbit design-map refresh --class project schedule daily --check  # the launchd agent or cron line it would install
orbit design-map refresh --class project schedule daily          # install it; weekly, or off
```

**What one refresh does.** It snapshots the repository's `HEAD` into a scratch folder exactly as the intake does
(archived tasks, research reports, memory topics and the merged pull request list, so the first run on a machine
needs `gh` or `--prs`), then diffs that snapshot against the map's built source set by **stable identity**: a
task's ID, a pull request's number, a research or memory file's path without its commit. An unchanged source keeps its
first record, so its units, codes and citations stand; a source whose bytes changed is **superseded** (its units are
dropped and it is distilled again at the new commit, so a reopened and re-closed task, or an edited pull request
body, replaces its own units); a new source is **added**; a source that is gone is **removed**. The new and changed
sources are distilled into the map's `raw/` records. Merge reads only completed records belonging to the entire
next catalog, excluding abandoned deltas from interrupted attempts. Project histories remain distinct singleton
entries, so project merge is deterministic and launches no additional provider turn. Merge and embedding run in
`refresh/publish-next/` before any served file changes. Entries that already have a vector under the same model,
command and prefixes keep it; missing or invalid old embeddings cause a full embed. `--no-embed` explicitly leaves
embeddings stale for a later `embed`.

The complete entries, indexes, embeddings, `sources/project-sources.json` and `segments.json` are promoted under
the map lock with rollback on failure. This is a sequence of renames, not one filesystem-atomic transaction; a
publication journal restores the previous generation on the next refresh after process interruption during the
swap. A provider failure, quota refusal, exhausted budget or embedding failure before promotion leaves the served
map, catalog and embeddings exactly as they were. Superseded raw records are deleted only after publication.
Restart a running MCP server afterwards so its snapshot picks up the new entries.

**Provider and budget.** `--provider claude` is the default and keeps `--model haiku`, three parallel workers,
the cumulative raw-log dollar cap (`--cap-usd`, default 10), and the merge dollar cap (`--merge-cap`, default 1).
Reported dollar costs accumulate across attempts and repairs; an unreported cost stays unknown and closes the
dollar gate rather than being treated as free work.

`--provider codex` explicitly selects isolated `codex exec` turns and defaults to the Codex model in
`chain/harnesses.mjs` (`gpt-6.1-sol` at this writing); `--model` overrides it. A model name alone never selects a
provider. Codex reports token usage, not dollar cost: raw records and refresh ledger rows carry `cost_usd: null`,
never a price estimate. `--cap-usd` and `--merge-cap` are refused for Codex because they cannot be enforced.
Instead each invocation has these execution ceilings, which flags may lower but cannot raise:

| Flag | Default and hard maximum | Scope |
|---|---:|---|
| `--max-turns` | 24 | All provider launches, including repair attempts and retries |
| `--timeout-ms` | 120000 | Each provider process group (two minutes) |
| `--budget-ms` | 600000 | Shared elapsed execution budget including quota reads (ten minutes) |
| `--parallel` | 1 | Serial Codex execution; other values are refused |

This is an execution budget, not a dollar or token-price cap. An explicit rerun gets a new bounded budget and
uses saved successful records. No provider is selected automatically when another provider is constrained.

**Skips and quota.** No changed sources means `skipped` with `no change since the last build`, without reading
quota or launching a provider. Otherwise preflight reads `orbit chain headroom --json --provider <provider>`.
Claude requires fresh 7d and 5h percentages: the weekly limit is `--max-7d` (default 80 percent), the 5h limit
is 90 percent, and its existing distillation batch gate still applies. Codex requires its own fresh 7d percentage
before every turn, including repairs, and requires `as_of` no older than 15 minutes (future or missing timestamps
fail closed). The headroom command rereads local account/rollout evidence; it does not fetch account usage itself.
If the evidence is stale, refresh the account reading through TOKENS or a normal Codex session before retrying;
refresh never launches a provider turn to discover quota. Its weekly ceiling is 80 percent (`--max-7d` may lower it). When Codex also
reports a 5h window it must be at most 90 percent. Blocks, missing/invalid readings and a failed quota command
fail closed; neither a Claude reading nor an old cached refresh reading can authorize a Codex turn.

An exhausted preflight quota skips; missing quota fails. Exhausted quota after work starts, malformed structured
output, timeout or insufficient execution budget stops as `incomplete` (exit 1) with an explicit reason and missing
segment count. No waiting or automatic provider fallback occurs on the Codex path.

**Resume provenance and diagnostics.** Raw records retain `provider`, `model`, nullable `cost_usd`, token `usage`,
`attempts` and errors. Records without a provider are legacy Claude records. Completed incoming sources resume
only under the same provider and model; switching either re-distils unpublished incoming records. Already
published unchanged sources keep their first identities and original provider/model, even across a provider
switch. A partial or abandoned incoming catalog cannot enter merge.

Every invocation appends `<map>/refresh-log.jsonl`: `at`, `trigger` (`manual`, `scheduled`, `program-end` or
`drain-end`), `provider`, `model`, `outcome`, `reason`, commits, source/segment/unit counts, published entries/hash, `cost_usd`,
`embedded` and `reused`. Codex rows also include `turns` and `limits` (`max_turns`, `timeout_ms`, `budget_ms`).
Successful or incomplete invocations print the same JSON row; failures are recorded and reported on stderr.

**Schedule, and after a drain or a program.** `refresh --class project schedule daily|weekly|off [--check]` installs
a per-user job beside Einstein's, with the same scheduler (`ops/einstein_schedule.mjs`'s `installSchedule`): on macOS a
`org.orbit.project-map.<project hash>` launchd agent, on Linux one marked crontab line, each running the installed
`orbit design-map refresh --class project --scheduled` in the main checkout with the current `PATH`. Cadence lives
in `<state>/project-map/schedule.json`; `--scheduled` skips with `schedule is off` when that file is absent, so
`off` also disarms a job that is still loaded. Like Einstein's, the command refuses a dev copy except with
`--check`. While the schedule is on, a drain's end also starts the scheduled refresh in the background, logged to
`<state>/project-map/drain-end.log` with the trigger `drain-end`, so the history the drain just made is in the map
before the next work plans (docs/DRAIN.md, "After the end"; a signal starts nothing, since it is the restart path). A
program still recorded does the same at its end (`program-stop`, from settlement or `program stop`), logged to
`<state>/project-map/program-end.log`. Without a schedule neither end changes anything. The job reads the main
checkout's `HEAD`: keep it on the current base.

**Cost per run.** Distillation is the only paid step and is proportional to the change. The acceptance corpus
cost USD 9.62 of provider-reported usage for 1,037 segments with Haiku (about one cent per source, repairs included);
a refresh after a program that closed 20 tasks and merged 25 pull requests distils about 45 segments, under half a
dollar, and merge spends nothing on project singletons. Embedding runs locally and only for the new entries. The
first refresh of Orbit's own map is recorded in NF-MV8S9JXFTIHN's task file with its counts and cost.

## Project lint intake (`--class lint`)

`orbit design-map distill --class lint <checkout>` reads **explicitly enabled** linter and static-analysis
rules as project boundaries. It writes searchable entries directly into that checkout's `designMap.dir`; no
book-style `--raw` or merge step is needed. These rules belong to the project's own map: its non-negotiable
boundaries must never become another project's rules in a shared map. The destination must be a separate folder
inside the checkout. External destinations (including a configured shared retrieval map), symlinks and escaping
paths are refused before output or model calls. Use a repository-local map for this intake; do not point it at a
shared assembled map. For this checkout-local intake, relative paths resolve against the input checkout,
including when it is a linked worktree; the main checkout is not written through a worktree's relative setting.

```bash
orbit design-map distill --class lint .
orbit design-map lint --sources .
orbit design-map hash
orbit design-map search 'remove unused imports'
```

Discovery reads this fixed list at the checkout root. It does not execute project configuration or linters,
walk dependencies or import rules from parent directories.

| Tool | Configuration names | Explicit enablement read |
| --- | --- | --- |
| ESLint | `eslint.config.js`, `eslint.config.mjs`, `eslint.config.cjs`, `.eslintrc`, `.eslintrc.json`, `.eslintrc.yaml`, `.eslintrc.yml`, `.eslintrc.js`, `.eslintrc.cjs` | `rules` in objects or literal flat arrays, plus legacy `overrides`; `warn`/`error` or 1/2, including option arrays; `off`/0 disables |
| Biome | `biome.json`, `biome.jsonc` | Individual `linter.rules.<group>.<rule>` levels, including objects with `level`; `off` and `linter.enabled: false` disable |
| golangci-lint | `.golangci.yml`, `.golangci.yaml`, `.golangci.json`, `.golangci.toml` | `linters.enable`, excluding `linters.disable` |
| Ruff | `ruff.toml`, `.ruff.toml`, `pyproject.toml` | `lint.select` and `lint.extend-select` (under `tool.ruff` in pyproject), excluding `ignore`/`extend-ignore` prefixes |
| Clippy | `Cargo.toml`, `clippy.toml`, `.clippy.toml` | Individual `[lints.clippy]` and `[workspace.lints.clippy]` `warn`/`deny`/`forbid` levels; `allow` disables. Standalone Clippy files configure parameters and do not themselves enable lints |
| SonarQube | `sonar-rules.json`, `sonar-profile.xml` | A profile's exported active rules: JSON `rules` objects with `key` and optional `active` (`false` excludes), or XML `rule` elements with `repositoryKey`, `key` and optional `priority` |
| EditorConfig | `.editorconfig` | Properties inside file-glob sections; `unset` excludes a property, `root` is discovery metadata, and `false` remains a meaningful configured policy |

JavaScript inputs must contain only `export default <literal>` or `module.exports = <literal>`; functions,
imports, spreads and computed values are refused. JSONC comments and trailing commas are accepted. TOML supports
literal scalar values, lists, inline tables and section headers; unsupported syntax is refused with the file
name. Ruff selections must name individual rule codes; expand broad selectors such as `F` first. Clippy groups
such as `pedantic` must likewise be expanded. Defaults, inherited presets and command-line rule overrides are
not inferred: this intake records the explicit configuration boundaries, not a version-specific effective
linter configuration. Resolve those separately when a complete effective rule list is needed.

Each rule produces `LINT-<TOOL>-<RULE>` (`LINT-ESLINT-NO_CONSOLE`, for example): uppercase tool/rule names,
with runs of punctuation replaced by underscores. A collision between distinct rule IDs is refused. Repeated
rules become one entry with multiple citations and scopes; a later ESLint object replaces an earlier setting
for the same file scope. Options and scopes remain visible in `applies_when`. Entries have `kind: rule`,
`confidence: stated`, an imperative directive, and `domain: code-design-and-refactoring` unless the rule plainly
belongs elsewhere (for example, ESLint `no-eval` is security). The check names the enforcing command: `eslint .`,
`biome lint .`, `golangci-lint run`, `ruff check .`, `cargo clippy`, `sonar-scanner` or `editorconfig-checker`.
Each citation records the relative configuration file and its exact enabling key/item line; `lint --sources`
opens those files directly under the checkout. Lint options are structured data retained exactly; the prose
quotation detector does not apply to this source class. File existence and citation/segment bounds still apply.

`ops/design_map_lint.mjs` bundles one-line meanings for common rules: ESLint's `no-console`, `no-debugger`,
`eqeqeq`, `no-eval` and unused declarations; Biome's debugger, console, unused-variable and equality rules;
golangci-lint's `errcheck`, `govet`, `staticcheck`, `ineffassign` and `unused`; Ruff's `F401`, `F841`, `F821`,
`E501`, `E711`, `E712` and `I001`; Clippy's unwrap, expect and unfinished/debugging rules; Sonar cognitive
complexity; and standard EditorConfig properties. Meanings follow the official references for
[ESLint](https://eslint.org/docs/latest/rules/), [Biome](https://biomejs.dev/linter/rules/),
[golangci-lint](https://golangci-lint.run/docs/linters/), [Ruff](https://docs.astral.sh/ruff/rules/),
[Clippy](https://rust-lang.github.io/rust-clippy/stable/), [Sonar](https://rules.sonarsource.com/), and
[EditorConfig](https://editorconfig.org/).

Known rules need no provider or headroom call. For each unknown tool/rule identity, one small isolated turn
supplies only its title, imperative meaning and domain; configuration, identity, check and citation stay
mechanical. The default model is `haiku`, overrideable with `--model`; `--claude`/`--orbit` select the existing
provider/headroom executables. The existing provider isolation and headroom checks apply. `--cap-usd` (default
1) gates cumulative unknown-rule spend before the next turn; `lint-costs.jsonl` preserves charged attempts even
when a response fails validation. Malformed responses stop publication; successful entries are validated before
writing. `lint-intake.json` tracks intake-owned paths: rerunning replaces those rules and removes ones now
disabled, while preserving unrelated project-map entries. A rule code already present outside that ownership
manifest is refused before publication, even in another domain. Run hash/embed afterwards to refresh generated
retrieval indexes. No live map or paid provider was used to verify this intake: tests use temporary adopted
repositories, scratch homes and stub executables.
