# Dispatch brief latency

[Documentation index](../README.md)

Task `EN-MVP43K8YB4RM`, measured 2026-10-26 against parent `ee70a4e`. A diagnosis only: no runtime code changes
here, and each remediation below is **proposed** until a follow-on task lands it. Options 1 and 3 landed in
`T-MVP6HLRJ45LB` (2026-10-26); the brief now makes two passes, each trusting a current validation record for the
scan, and tests/helpers/dispatch-brief-benchmark.mjs writes that record for its maps (`--no-record` for the old path).
`T-MVP7HQFGBQ6A` (2026-10-29) then took the YAML parse out of those passes as well: see
[After T-MVP7HQFGBQ6A](#after-t-mvp7hqfgbq6a).

Dispatching a task from BACKLOG in a project whose config names a design map now waits a minute or more between
choosing the agent and the "dispatched" line. The worktree is cut at once. The wait is the task brief that is
rendered after it: one brief makes three full, validated `readMap` passes, one over the design map and two over the
project map, and nearly all of their time is the generality scan of project entries. A project that configures no
map reads no entry and renders the same brief in under 0.2 seconds.

## The slow path in the code

Both Ops dispatch paths in ops/agents.zsh cut the worktree first and render the brief second:

1. `_task_pick` (the BACKLOG key and `task`) runs `_main_sync`, then for Claude `_bg_wt` (a `git fetch` of the base
   and `git worktree add` under `.claude/worktrees/`), or for Codex `wt`, and only then `_brief`, which is
   `_task_brief`. `_task_headless` (`orbit dispatch --headless`) does the same: `_main_sync`, `_bg_wt`, `_task_brief`.
2. `_task_brief` pipes the backlog rows into `node ops/task_brief.mjs <id> <claude|codex> <main> <branch> <worktree>
   <fresh> [inside] [headless]`, unless the project names its own `taskBrief` command.
3. task_brief.mjs calls `designMapConsultation(repo, { task })` (lib/design-map-brief.mjs) through
   `consultationForTask`, for every brief and every kind of task.
4. `designMapConsultation` first calls `designMapBrief`, which calls `readBuiltMap(dir)` on the design map and,
   through `projectMap()`, `readBuiltMap` on the project map. `currentEmbeddings` then hashes both maps' files for
   the hybrid hint, which costs little next to the reads.
5. `designMapConsultation` then calls `readBuiltMap(p.projectMap.dir)` a second time, only to choose between the
   project-search step and the "project map is unavailable" step. The first read already answered that question.
6. `readBuiltMap` checks that `index.json` is a regular unlinked file and calls `readMap(dir)` (ops/design_map.mjs),
   which opens, parses and validates every entry. For each project entry it calls `projectUnitFaults`
   (ops/design_map_project.mjs), which runs the generality scan (`createTextScanner`, plugin/lib/generality.mjs) over
   the serialized unit, and then scans the entry's raw Markdown a second time. Design entries carry no project
   citation, so their pass is the YAML parse and structural checks only.

The scan hashes every word, and every window of each long denylisted name's length, with SHA-256 through the bounded
memo of `BF-MVOJTWXUUT3B`. On a varied corpus the memo turns over (design-map-cold-retrieval.md, Diverse corpus
control), so most windows are hashed afresh in each pass.

The same renderer runs elsewhere: a BATCH backlog unit calls `task_brief.mjs <id> --design-map` (three passes), and
the MINT, BRAINSTORM, Einstein and program briefs call `designMapBrief` directly (two passes: design, then project).
Those waits are smaller only by the second project pass.

## Why an unmapped project dispatches at once

`designMapBrief` gives up before any entry is read when the project names no usable map. In the code there are two
ways in:

- With no `designMap.dir` on the project object, it throws `no map configured`.
- A project loaded from `.orbit/config.json` never reaches that throw: `resolveConfig` (plugin/lib/config.mjs)
  fills `designMap.dir` with the default `<main>/.orbit/design-map`. For a project without that folder, the first
  `readBuiltMap` fails on the `lstat` of `index.json` with `ENOENT`.

Either way `designMapBrief` logs one `design-map brief: ...` line to stderr and returns an empty string,
`designMapConsultation` returns an empty string when the pointer is empty, and `readMap` is never called. The
benchmark confirms it: zero `readMap` calls, and stderr reads
`design-map brief: ENOENT: no such file or directory, lstat '<fixture>/plain/.orbit/design-map/index.json'`. The
shell captures only stdout, so an operator who dispatches in an unmapped project sees that line at each dispatch.

## How the wait grew

| Commit | Date | Change |
| --- | --- | --- |
| `cce5cf7` | 2026-10-14 | Maps validated, searched and rendered; `designMap.dir` defaults to `.orbit/design-map` |
| `55d2134` | 2026-10-23 | `readMap` validates cited project history with `projectUnitFaults` and the generality scan |
| `3ad9f08` | 2026-10-25 | `designMapBrief` reads the project map beside the design map (`projectMap()`) |
| `08b93fa`, `5ffac90` | 2026-10-25 | `projectMap.dir` dropped from, then restored to, Orbit's own `.orbit/config.json`: from `5ffac90` on, every Orbit dispatch validates the project map |
| `d06dd71` | 2026-10-25 | Routed consultation: `designMapConsultation` wraps the pointer and reads the project map a second time |
| `0616717` | 2026-10-26 | `BF-MVOJTWXUUT3B` (docs/research/design-map-cold-retrieval.md): a bounded per-read hash memo shortened each pass, and kept full validation on every fresh read, dispatch included |

The installed copy the mint session measured (`d21f8f9`) already contained `0616717`.

## Stage timings

Reproduce from a development checkout with dependencies installed:

```sh
node tests/helpers/dispatch-brief-benchmark.mjs              # 6,053 project and 17,072 design entries
node tests/helpers/dispatch-brief-benchmark.mjs --diverse    # the memo-turnover control
node tests/helpers/dispatch-brief-benchmark.mjs 64 64        # a smoke run, a few seconds
```

tests/helpers/dispatch-brief-benchmark.mjs builds a temporary HOME (through `withoutOrbitEnv`) and two adopted
fixture projects, each a clone of its own bare origin whose base then moves by one commit. One project's
`.orbit/config.json` names a synthetic design map and project map in `designMap.dir` and `projectMap.dir`; the other
names neither. The maps come from tests/helpers/project-map-corpus.mjs (`writeCorpus`) with an `index.json`, a term
index (`buildTermIndex`) and a vector index (`writeEmbeddings`) matching the default embed settings, the same
generator and counts as design-map-cold-retrieval.md (its map hashes match that note's tables). Each step below is
one fresh process, timed from spawn to exit, in the order a Claude dispatch runs them. A load hook in the brief's
process (`module.registerHooks`) rewrites ops/design_map.mjs as it loads so that each `readMap` call appends its map
and duration to a file; nothing on disk changes, and a missing hook marker fails the run. The helper asserts that the
mapped brief contains its `## Design map` section and that the unmapped one reads no map. There is no download,
embedding model, provider call or reading of the operator's maps or history.

Environment: Apple M1 Pro, arm64, Darwin 25.3.0, Node v26.3.0. One run per corpus, OS filesystem caches not flushed;
the main-checkout sync goes through `plugin/lib/launch-lock.mjs --sync`, which `_main_sync` calls.

| Workload | Entries | Markdown bytes | Map hash |
| --- | ---: | ---: | --- |
| Project | 6,053 | 14,161,924 | `2ed150ae4ff7bacd750b7ba1327ee11c0abdac1375bee6c9296a16a0da4a33f5` |
| Design | 17,072 | 27,266,508 | `f93fa7d4542594d1774f598af4eba5e21bf6f46f18af9a09ca0515a0e9c93193` |
| Project, `--diverse` | 6,053 | 28,483,307 | `ea638830d0b2d8fbb09dc26fec21671e3756fe8407e89b67e06f858bff312ab2` |
| Design, `--diverse` | 17,072 | 51,879,182 | `1e8e1d62ffa72f06b0c8f3c74079d0491764b916cc91335a71a7d441f8c96e7e` |

| Dispatch step (fresh process) | Default, ms | Diverse, ms |
| --- | ---: | ---: |
| Main-checkout sync (`launch-lock.mjs --sync`, one-commit fast-forward) | 352.8 | 388.5 |
| `_task_brief --branch` (`task_brief.mjs <id> --branch`) | 117.5 | 119.7 |
| `git fetch` of the base (`_bg_wt`) | 37.5 | 38.3 |
| `git worktree add` (`_bg_wt`) | 33.1 | 38.2 |
| Brief render, both maps configured | **25,816.6** | **40,022.7** |
| Brief render, no map configured | 178.7 | 188.7 |

| `readMap` pass in one mapped brief | Caller | Default, ms | Diverse, ms |
| --- | --- | ---: | ---: |
| 1. Design map | `designMapBrief` → `readBuiltMap(dir)` | 4,622.4 | 3,513.6 |
| 2. Project map | `designMapBrief` → `projectMap()` → `readBuiltMap` | 9,639.1 | 18,146.8 |
| 3. Project map again | `designMapConsultation` → `readBuiltMap(p.projectMap.dir)` | 11,255.5 | 18,094.0 |
| All three | | 25,516.9 (98.8% of the render) | 39,754.4 (99.3%) |

So one brief makes **three** full passes, and the two project passes are 81% (default) and 91% (diverse) of the
render. Everything before the render takes about half a second together.

Where a project pass goes: one `readMap` of the diverse 6,053-entry project map, run in process with `--cpu-prof`
(a scratch script, not part of the helper), took 17,098 ms inclusive. The generality scan was 14,435 ms of it (84%):
8,192 ms under `projectUnitFaults` (the serialized unit) and the rest on the raw Markdown. The memoized hash function
accounted for 10,416 ms of the scan, SHA-256 itself for 2,106 ms of that and the window loop and memo lookups for the
remainder. The YAML parse was 1,906 ms.

The mint session's observation on the live maps (about 17k design and 6k project entries, installed copy at
`d21f8f9`, the same machine) was 112 s for the whole brief and 89 s for `--design-map` alone, with 81.5 s inclusive in
`readMap` via `readBuiltMap`, about 70 s of it in the generality scan and 53.5 s under `projectUnitFaults`. That is an
operator observation on a different, larger and more varied workload; the synthetic runs reproduce its shape (three
passes, the project passes and their scan dominant, an unmapped brief instant) and do not claim its absolute figures.

## After T-MVP7HQFGBQ6A

With the record in place, `T-MVP6HLRJ45LB` measured a mapped brief at **8,018 ms** against 208 ms unmapped on the
default corpus: the design pass 4,296 ms and the project pass 3,501 ms, both by then the YAML parse and structural
checks of every entry. `T-MVP7HQFGBQ6A` (2026-10-29) makes the record version 2, naming the entries its build wrote to
`index.json`, and a read that trusts it takes them from there (docs/DESIGN-MAP.md, Validation record). Each pass is now
the walk, reading and hashing every entry byte, plus reading `index.json` and checking its fingerprint.

`node tests/helpers/dispatch-brief-benchmark.mjs` on the default corpus (the map hashes above), Apple M1 Pro, arm64,
Darwin 25.6.0, Node v26.10.0. The helper now builds each map's indexes as `hash` does and prints the YAML `parse`
calls of every pass; `--no-entries-file` leaves an `index.json` that names no entries (the T-MVP6HLRJ45LB path), and
the parent revision `c40e954` was run from a `git archive` of it. The machine was shared, with load averages about 35 to
45, so these three runs, taken back to back, compare with each other rather than with the 2026-10-26 figures:

| Run | Mapped brief, ms | Unmapped, ms | Design pass, ms (parses) | Project pass, ms (parses) |
| --- | ---: | ---: | ---: | ---: |
| Parent `c40e954`, version 1 record | 11,638.1 | 160.3 | 5,114.2 | 5,951.1 |
| This task, `--no-entries-file` | 10,908.6 | 158.5 | 8,405.5 (17,072) | 2,315.4 (6,053) |
| This task, record and entries file | **1,439.5** | 145.6 | 747.5 (0) | 526.7 (0) |

Two more default runs at load averages 45 to 50 took 2,012.7 and 2,257.1 ms for the mapped brief (unmapped 142.9 and
751.5 ms), with zero parses in every pass. The mapped brief now waits about 1.3 to 1.9 s longer than the unmapped
one, against about 7.8 s after T-MVP6HLRJ45LB. The two passes no longer parse: what remains is opening and reading
23,125 files and hashing their 41 MB, which the trust rule keeps on every read. An in-process profile of one design pass
(three rounds, at heavier load than the table) put reading, parsing and fingerprinting its 27 MB `index.json` at 60
to 390 ms, and the walk at 0.8 to 1.7 s.

## Remediation options

The trust boundary to weigh each option against is design-map-cold-retrieval.md's: search and `get` validate the
current bytes, every fresh read opens, parses and validates every entry, and no cache is persisted or survives
between map loads. An ordinary dispatch brief injects no entry content: it prints the map folders, the search command
and the consultation steps, so what the brief's reads prove is only that the map is readable and valid at render
time. The agent's later search or `get` validates again regardless. The options can combine.

1. **landed** by `T-MVP6HLRJ45LB` (2026-10-26): one read shared by both pointer steps. `designMapBrief` already knows whether the project map
   read cleanly. Hand that result (for example from an internal function both callers use) to
   `designMapConsultation` instead of calling `readBuiltMap(p.projectMap.dir)` again. Three passes become two; the
   measured saving is one project pass (about 11 s default, 18 s diverse, 44% and 45% of the render). Trade-off: none
   against the boundary. Both reads are in the same process milliseconds apart and validate the same bytes; the
   second read today proves nothing the first did not. It changes nothing for search, `get` or the BF-MVOJTWXUUT3B
   decision, so it is the smallest first step. Its limit: two full passes remain, so a dispatch still waits about
   15 s (default) or 22 s (diverse) on these corpora, longer on the live maps.

2. **proposed**: a cheap pointer check at dispatch. For the ordinary pointer, check what the brief prints, not every
   entry: `index.json` a regular unlinked file, the entries folder present, and the embedding index's own metadata
   for the hybrid hint, with no `readMap`. Dispatch then reads no entry, as an unmapped project does today. Trade-off:
   the brief no longer proves the map valid, so it may point an agent at a map whose entries now fault; that agent's
   search or `get` still validates current bytes and refuses, and the consultation steps already say to record an
   unavailable map, so content trust holds, but the "project map is unavailable" step would be chosen on a weaker
   test, and the hybrid hint would trust index metadata instead of recomputing the map hash (a stale index makes the
   pointed-at search fall back with a warning). Study and snippet briefs, which render entry directives, must keep the
   full read. It keeps the BF-MVOJTWXUUT3B rule for search and `get` but relaxes "every fresh read validates" for one
   caller, so the follow-on task must say so in docs/DESIGN-MAP.md rather than leave it implicit.

3. **landed** by `T-MVP6HLRJ45LB` (2026-10-26) as `index-validation.json` (docs/DESIGN-MAP.md, Validation record):
   a validation cache keyed by map hash. Record that a map with a given `mapHash`, scanner and denylist
   version passed validation, and skip the per-entry scan when the current bytes hash to a recorded value (hashing
   the bytes is cheap next to scanning them). Trade-off: this reverses BF-MVOJTWXUUT3B's explicit "no cache is
   persisted" decision, so it needs the operator's decision, not a follow-on's judgment. The cache file joins the
   trust base: anyone who can write an entry can usually write the cache too, so the record must be written only by
   the commands that build a map (`hash`, `split`), never by a read, to keep search and dispatch read-only (project
   map: stale indexes are rebuilt in memory on read and persisted only by hash or split). The key must change with
   the scanner and denylist, or a denylist addition is silently not applied to an unchanged map. Search and `get`
   would still have to validate current bytes, so the cache could serve the dispatch pointer only.

A perception fix (print "rendering the design-map brief" before the render, so the wait is not read as the worktree
cut) would help with any of these and changes no boundary; it shortens nothing.
