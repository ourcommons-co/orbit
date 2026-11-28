# Harness memory: what Orbit's processes hold, and why

[Documentation index](../README.md)

Research note for BF-MWX7469EX092, **2026-11-26**. It changes no code, config or installed file and ended no process
but its own probes. Line numbers are as of commit `c2f95928`.

A 16 GB laptop running Orbit sessions was found about 9 GB overcommitted. A read-only report on it listed eight
findings (F1 to F8) about memory Orbit's harness holds or fails to notice, from one six-minute snapshot, and left
five questions open (Q1 to Q5). This note tests each finding against the code and against measurements, says which
causes are Orbit's, and names the fix task minted for each.

## Summary

- **One pattern explains most of it.** Orbit's long-lived node processes hold three to seven times what they
  retain. Each repeats a large read on a timer (every task file, a whole snapshot, a whole index), V8 lets the
  garbage pile up between collections and gives little of it back, and macOS compresses the idle pages, which is
  what fills swap. The Morse host held 433 to 517 MB and retained 70 MB; the backlog observer 221 to 473 MB against
  48 to 71 MB; the design-map server 1,060 to 2,024 MB against 835 MB.
- **F1 is confirmed and larger than reported.** After one `source: all` search a design-map MCP server and its four
  Python children held 2.6 to 3.8 GB, and 2,602 MB was still held 15 minutes later: 1,542 MB in the children, which
  never stop while the session lives, and 1,060 MB in the node server, most of it the source-section index.
- **F3, F4 and F6 are one cause in three places**: no reader reuses what it parsed on the last tick.
- **F2 was not reproduced.** The status-line wrapper allows the behaviour the report saw, but with the usage tool
  installed here one refresh takes a second. Whether it bites depends on that tool's speed, not on Orbit.
- **F7 is confirmed on a second machine.** Six orphaned processes of Orbit's own tests and drains, 4 to 12 days old,
  and a KEEP AWAKE toggle that had been On for 24 days. `orbit load salvage` reported nothing to salvage.
- **Eleven tasks are minted**, ten for the findings and one for the test orphans found on the way. F5 gets none.

## Method

**Where.** A 16 GB Apple M1 Pro laptop (8 cores, macOS 26.6, Node 26.10) on 2026-11-26 between 18:22 and 20:00 local
time, with nine Claude sessions, two Codex lanes, a Morse host, a backlog observer and an open Ops menu running. It
is not the machine in the state the report sampled: none of the report's processes existed, the load was lower and
no project hook ran. So each finding was measured again here, on live processes where one existed and otherwise on
a probe that runs the dev copy's own code. Where only the report saw something, the row says so.

**Load.** The 1-minute load average was 3.9 at 18:22 with 50% of memory free and 707 MB of a 2 GB swap file in use.
Between about 18:40 and 18:55 other sessions ran test suites and it read 25 to 47. After 19:00 it was 4 to 5.
Memory figures moved little with load; the seconds in this note are from the quiet periods unless said.

**Reading memory.** Every MB figure is footprint(1)'s `Footprint` or the MEM column of
`top -l 1 -o mem -stats pid,mem,cmprs,ppid`, both of which count compressed pages. `ps -o rss` was never used for a
figure: an idle design-map child with a 351 MB footprint, 348 MB of it compressed, shows a few MB resident. Two
figures are labelled as something else: `process.memoryUsage()` fields (heapUsed, external, arrayBuffers), which
split a node process's own heap, and `/usr/bin/time -l`'s peak memory footprint for a one-shot command.

**Probes.** All read-only on the repository, the maps and the user's processes; each starts the dev copy's code,
never the installed copy's. They are kept under `docs/research/harness-memory/` so a fix task can run the same
measurement again:

| Probe | What it does |
|---|---|
| `node docs/research/harness-memory/process-tree.mjs '<pattern>'` | Every matching process with top's MEM and CMPRS, its age and its subtree's total. |
| `node docs/research/harness-memory/design-map-server.mjs [--hold 5,60,300,900] [--heap]` | Starts this checkout's design-map MCP server as a session does, runs one cold `source: all` search and three warm ones, samples the server and its children while they idle, then closes stdin. The query log goes to a scratch folder and the Jev key is withheld, so no query leaves the machine. |
| `node --expose-gc docs/research/harness-memory/design-map-heap.mjs` | Builds each structure the server holds, alone, and reports what each retains after a forced collection. Its section rows skip the non-guidance filter, so they read about 13% high; the totals quoted below are the real searcher's. |
| `node docs/research/harness-memory/backlog-ticks.mjs --reader drain\|morse [--ticks n] [--nap s] [--every n]` | Repeats the backlog read the drain supervisor or the Morse host makes each tick, at a chosen cadence, sampling its own footprint. |
| `node docs/research/harness-memory/observer.mjs [--minutes n]` | Runs this checkout's backlog observer and one BACKLOG subscriber under a scratch HOME, samples both, ends both. |

A sampler also read the process table twice a second and top every 30 s from 18:29:48 to 18:49:51 (38 samples), for
the status-line refreshes, the Morse host's children and the long-lived processes' range.

**Limits.** One machine and one evening. The seconds are from a machine other sessions were using. The report's
Docker, debug-browser and hook measurements could not be repeated: nothing of the kind was running. Heap splits use
a forced collection, which a normal run never gets; that is the point of them (what is retained, not what is held).

## Findings

Verdicts: confirmed, partly true, wrong, or not Orbit's. Every measurement is from 2026-11-26 on the machine above.

| # | Verdict | Root cause | Measured in this task | A fix recovers | Task |
|---|---|---|---|---|---|
| F1 | confirmed, and larger than reported | Children: `ops/design_map_resident.mjs:18` stops a child only on a timeout, `close()`, exit or failure, and `ops/design_map_mcp.mjs:246` is the only caller of the close, after stdin ends. One pair for each map: `ops/design_map_mcp.mjs:171`. Node: `ops/design_map_sections.mjs:53` and `ops/design_map.mjs:181` | Load 4 to 5. Idle server 26 to 28 MB. After one `source: all` search: node 1,911 to 2,024 MB at 2 s, 1,510 MB at 60 s, 1,060 MB at 300 s and 900 s; embedders 337 and 351 MB, rerankers 424 and 430 MB, all four still there at 900 s. 2,602 MB in all at 15 minutes | 1,542 MB for each session that has searched and gone idle; about 775 MB while it searches; about 460 MB of the node server | EN-MWX9JP9EST01, EN-MWX9MLTC7AZK, EN-MWX9MLYYB9C8 |
| F2 | partly true: the wrapper allows it; the cost was not reproduced | `claude/statusline-throttled.sh:19` (`TTL=300` for each session) and `claude/statusline-throttled.sh:50` (a refresh starts whenever a cache is stale and the one lock is free; nothing spaces runs by their duration) | Load 4 rising to 40, nine sessions. Eight refreshes in 20 minutes, 0.5 to 1.9 s each. One run alone: 1.06 s, 15.7 MB peak memory footprint for the launcher, 116 MB maximum resident across launcher and binary. 1.06 GB of transcripts in 538 files | Nothing here (a refresh ran under 1% of the time). On a machine where one run takes minutes, the 225 to 414 MB the report saw held continuously | EN-MWX9MMSK128U |
| F3 | confirmed | `ops/morse.mjs:274` reads the backlog at the top of every tick, unconditionally. A project's own CLI: `lib/morse/schedule.mjs:134` and `:135` start it twice. The built-in backlog: `lib/morse/schedule.mjs:131` parses every task file in the host | Load 4 to 40. Live Morse host on the built-in backlog (1,208 task files): 433 to 517 MB on 38 samples over 20 minutes, flat. Probe, 30 reads back to back: 734 MB peak, 70 MB of heap after a forced collection. Fixture with a stub CLI: 5 ticks, 5 `list --json` and 5 `blockers --json` | About 260 to 340 MB for each Morse host; for a project's CLI, 240 child processes an hour (54 to 176 MB each in the report) | EN-MWX9MM5R4XFD, EN-MWX9MMD2PPTS |
| F4 | confirmed: held without need, and not a leak | `ops/drain.mjs:548` calls `ledger()` (`ops/backlog_cli.mjs:263`) every 60 s tick; it parses every task file, archive included, about 70 MB of allocation and 0.65 to 1.0 s of CPU a time | Load 4 to 47. No drain was running, so a probe made the supervisor's read at its cadence: 227 to 314 MB over 68 minutes, flat. 600 reads back to back: 390 to 701 MB, and 70 MB of heap after a forced collection at tick 1 and at tick 600 | About 50 to 140 MB for each supervisor, and its CPU | EN-MWX9MM5R4XFD |
| F5 | partly true: each session does start every server; Orbit's own share is small and already lazy | `ops/dispatch_headless.mjs:142` launches a headless Claude lane with no MCP selection, and `ops/design_map_setup.mjs:180` registers Orbit's server for every session of the user | Load about 40. Nine Claude sessions, each with the same three MCP children: 41 to 42, 12 to 13 and 24 to 26 MB, 79 to 80 MB for each session. Orbit's server is the 24 to 28 MB one | None from Orbit's server. At most 55 MB for each headless lane by trimming servers Orbit did not register | none (see Fix tasks) |
| F6 | confirmed for the observer and the views that subscribe to it; not for the tab watchers | `ops/backlog_observer.mjs:206` publishes after every reconcile and `ops/backlog_observer.mjs:72` serialises the whole snapshot for each subscriber; `lib/backlog-index.mjs:397` builds a new one each time and `lib/backlog-index.mjs:413` stores it | Load 4 to 40. Live observer: 221 to 473 MB on 36 samples. Under a scratch HOME: observer 309 to 390 MB with 48 to 71 MB of heap after a forced collection; its subscriber 230 to 274 MB. Live Ops menu at 14 to 19 s old: BACKLOG view 255 MB, menu state 198 MB (up to 317 MB in a later one), unblock view 182 MB. Tab watchers: 29 to 39 MB each, flat | About 150 to 250 MB of the observer and about 100 MB of each subscriber, three for each open Ops menu | EN-MWX9MMLK1GIH |
| F7 | confirmed | `ops/load.mjs:384` (`checkLoad` reads no process); `ops/load.mjs:458` with `ops/load.mjs:408` (salvage offers only a process using 1% of a core or more, so never an idle one); `ops/keep_awake_view.mjs:19` (the row shows the state and no age) | Load 4 to 25. Six orphans of Orbit's tests and drains, 4 to 12 days old, 182 MB with their children; `orbit load salvage` printed "Nothing to salvage". KEEP AWAKE On for 24 days: helper 41 MB, its assertion held for 578 hours. No container runtime or debug browser was up | Visibility, not MB by itself: it would have named the report's 5.2 GB a week earlier, and the 182 MB here | NF-MWX9MMZDD493, EN-MWX9MND75W7H |
| F8 | partly true: the overlap is the project's hooks; Orbit's slot is opt-in and its own lanes' runs are small | `ops/load.mjs:211` holds the slot only for a command passed to `orbit load run`; `ops/task_brief.mjs:148` tells a lane to run targeted tests outside it | Load about 40. No hook ran during the task, so the 2.0 and 2.7 GB runs were not measured again. A lane's `node --test` run of 34 processes: 349 MB outside the slot while another command held it. The adopting project's hook files name `orbit load` nowhere | The report's 4 to 5 GB overlap, once that project wraps its heavy hook steps; nothing in Orbit's own runs | DO-MWX9MNL721LO |

### F1 in detail: the design-map MCP server

One run of `design-map-server.mjs --hold 5,60,300,900` on this repository's maps (design: 17,072 entries; project:
6,053; `designMap.sections` on), by footprint(1):

| When | Node server | Embedders | Rerankers | All five |
|---|---|---|---|---|
| Idle, before any search | 27 MB | none | none | 27 MB |
| 2 s after the first `source: all` search | 1,911 MB | 342 and 342 MB | 436 and 461 MB | 3,492 MB |
| 60 s after the last search | 1,510 MB | 351 and 352 MB | 424 and 430 MB | 3,067 MB |
| 300 s after | 1,060 MB | 351 and 337 MB | 424 and 430 MB | 2,602 MB |
| 900 s after | 1,060 MB | 351 and 337 MB | 424 and 430 MB | 2,602 MB |

Three more runs agreed within 5% on the idle children and gave 1,922 to 2,024 MB for the node server at 2 s and 1,152 MB
in one of them at 60 s. At 900 s, 97 to 99% of every process was compressed: idle, and what fills swap.

**How long the children stay.** Until the session ends. They were all present at 900 s, which is as long as the
probe waited, and the code has no path that stops an idle child: `ops/design_map_resident.mjs` stops one on a
request timeout (line 85), on `close()` (line 93), on the server's exit (line 34) or when the child fails
(line 60), and `ops/design_map_mcp.mjs` calls the close only in the `finally` after its input ends (line 246). When
stdin closed, all five were gone in 0.7 to 0.8 s. The restart cap at `ops/design_map_resident.mjs:43` counts every
start for the life of the worker, so an idle stop would have to stop counting as one.

**What the node process holds.** `process.memoryUsage()` in the server after one `source: all` hybrid reranked
search: heapUsed 1,335 to 1,349 MB, external 164 MB, arrayBuffers 131 MB. After a forced collection: heapUsed 700
to 701 MB, external 135 MB, arrayBuffers 131 MB. Eight more searches added nothing to that. So the server retains
about 835 MB, and the 300 to 1,100 MB above it is heap the load used and V8 kept. Set against the files it loads
(`index-vectors.f32` 52.4 and 18.6 MB; `index.json` 31.6 and 18.0 MB), by building each structure alone:

| Structure | Retained after a forced collection |
|---|---|
| The section searcher's snapshot, design map: 6,201 whole-segment texts and a BM25 term index over them (`ops/design_map_sections.mjs:53`) | 384 MB of heap, about a quarter text and three quarters index |
| The same for the project map | 51 MB of heap |
| Both maps' entries (parsed from the entry files or `index.json`) and their term indexes | about 255 MB of heap |
| Both maps' unit vectors (`ops/design_map_embeddings.mjs:85`) | 68 MB of arrayBuffers, the size of the two `index-vectors.f32` files |
| Every entry file's bytes, kept in the snapshot after hashing (`ops/design_map.mjs:181`) | 62 MB of arrayBuffers |

The loaded vector index is 8% of what is retained; the section index, which the report did not know of, is 52%.
Model output is none of it: a child's reply is capped at 1 MB (`ops/design_map_resident.mjs:67`).

**One embedder and one reranker for both maps.** They could serve both. Both maps here were embedded with the same
model and share the one reranker the runtime manifest names; a request carries its model name and nothing about a
map; and the confined launch grants a child the interpreter, the model and the adapter, never the map
(`ops/design_map_confined.mjs:92`). The duplicate pair exists only because each map's searcher builds its own
(`ops/design_map.mjs:397` and `:405`). Sharing saves one pair, about 775 MB.

**Across sessions.** Nine sessions each ran their own server. EN-MV847S0OFNGI, which made the embedder resident,
rejected "a background embedding daemon shared across sessions" as "a service to supervise, and a socket other
users of the machine could reach". The fix tasks stay inside that decision: one private child tree for each server.
A daemon shared by the user's sessions would save the most (one pair for the machine instead of one for each
session that searched) and is **proposed** only, in no task, until someone answers that cost: who supervises it,
and how a socket is kept to one user.

### The pattern behind F3, F4 and F6

`ledger()` reads and parses every task file on every call. The Morse host calls it every 30 s and the drain
supervisor every 60 s. Each call allocates about 70 MB; V8 collects when it chooses, so the footprint sits wherever
the last collection left it, and with a tick every 30 to 60 s it rarely returns pages to the system. That is why the
report's older drain supervisor was the smaller one: the figure is a point in a sawtooth, not an age.

The observer has a parse cache and still shows the pattern, for a different repeated read: it rebuilds, serialises,
stores and sends a 12 MB snapshot on every reconcile, 20 times in four minutes with one subscriber, and each
subscriber parses all of it to keep 3.2 MB.

A heap cap is not the fix. With `--max-old-space-size=128` the tick read crashed out of memory; at 192 it ran at
280 MB and kept all of its CPU. Reusing what did not change removes the allocation.

## Open questions resolved

| # | Status | Answer | Measurement |
|---|---|---|---|
| Q1 | answered | The node server retains about 835 MB: 435 MB is the source-section index of the two maps, about 255 MB the entries and their term indexes, 68 MB the unit vectors and 62 MB entry-file bytes. The loaded vector index is a small part and model output buffers are none of it. The rest of its 1.0 to 2.0 GB footprint is heap from the load that V8 has not returned | `design-map-server.mjs --heap` (heapUsed 700 to 701 MB, arrayBuffers 131 MB after a forced collection) and `design-map-heap.mjs` (the split), two runs each. The report's 712 MB is consistent with a server that had no section index; that was not checked |
| Q2 | answered | On every tick. With a project's own CLI it starts two children each tick, `list --json` and `blockers --json`; with the built-in backlog it parses every task file in the host each tick | `ops/morse.mjs:274` has no condition. A fixture project with a stub CLI, read five times through `scheduleInputs`: five runs of each command. The live host, on the built-in backlog, started three short-lived children in 20 minutes (two `ps`, one `node`), not two a tick |
| Q3 | answered | No. It holds 227 to 314 MB from the first minutes on and does not grow: 247 MB at 3 minutes, 228 MB at 68. Its heap retains one ledger, the rows of every task, about 70 MB; the rest is uncollected garbage from the read it repeats every tick | `backlog-ticks.mjs --reader drain --ticks 68 --nap 60`: 18 samples over 68 minutes, the first and last more than an hour apart. 600 reads with no pause: 70 MB after a forced collection at tick 1, 100, 200, 300, 400, 500 and 600. A probe of the read, not a live supervisor: no drain was running |
| Q4 | answered, by a match and not by seeing the same process again | `lib/router/launch-ledger.mjs`, the history walk the Router's report cache starts in the background for a project whose backlog CLI has no `ledger` command (`lib/router/report-cache.mjs:69`). It is short-lived work in the side slot, not a resident | Run here on this repository's 238 run folders: 0.93 s, 189 MB peak memory footprint, 214 MB maximum resident, by `/usr/bin/time -l`. For the built-in backlog the same refresh runs `backlog_cli.mjs ledger --json` instead, seen at 213 to 215 MB on five samples |
| Q5 | answered | Sharing one pair across both maps recovers about 775 MB while the children are resident. An idle stop recovers all 1,542 MB once the idle period passes. A cold restart costs the next `source: all` search about 16 s: 18.3 s to load both pairs (10.4 s for the design map's, 7.8 s for the project map's) against 1.7 to 2.3 s warm. With one shared pair it is about 9 s | Children by footprint(1) at 900 s. Cold starts timed with the index already loaded in the process; warm searches from four server runs. The very first search of a session took 38.6 to 50.8 s, of which about 20 s is the node-side index load an idle stop of the children does not repeat |

## Not Orbit's

- **The two strays in the report**: a container runtime's virtual machine pinned by one forgotten container
  (4.6 GB) and a debug browser left by an agent job (634 MB). Agent sessions started them; Orbit did not. Orbit's
  part is that nothing noticed them (F7).
- **The KEEP AWAKE helper** was working as designed on both machines, and is 41 MB. Orbit's part is that the row
  does not say how long it has been On (F7).
- **Transcript volume** (3.4 GB on the report's machine, 1.06 GB here) and **the usage tool's speed** (F2). The
  tool here, version 20.0.26, is a launcher over a native binary and reads all of it in a second. Orbit installs the
  wrapper, not the tool.
- **The other MCP servers** each session starts (F5): a documentation server at 41 to 42 MB and a project's own
  database server at 12 to 13 MB, registered by a plugin and by the operator.
- **A project's hooks and its locks** (F8). The 2.0 GB test run and the 2.7 GB type-check belong to the adopting
  project, as do the two locks that let them overlap.
- **The agent processes themselves**: 166 to 345 MB for each Claude session's own process, about 100 MB for a Codex
  lane's.

## Fix tasks

One task for each confirmed cause that is Orbit's, minted in this pull request. Each has a criterion naming the
footprint it must cut, the value measured before and the probe that measures it.

| Task | Cause | Footprint it must cut | Finding |
|---|---|---|---|
| EN-MWX9JP9EST01 | The embed and rerank children never stop while a session lives | 1,542 MB in four children 900 s after the last search, to none | F1 |
| EN-MWX9MLTC7AZK | Each map's searcher starts its own embedder and reranker for the same two models | Four children, 1,542 MB, to two, about 775 MB | F1, Q5 |
| EN-MWX9MLYYB9C8 | The node server keeps a 435 MB section index, 62 MB of entry bytes and the load's high-water | 1,060 MB at 300 s to 600 MB or less; heapUsed 701 MB to 400 MB or less | F1, Q1 |
| EN-MWX9MM5R4XFD | `ledger()` parses every task file on every tick of the Morse host and the drain supervisor | 227 to 314 MB at a 60 s cadence (433 to 517 MB in the live Morse host) to 200 MB or less, and 650 to 1,000 ms of CPU a read to 150 ms or less | F3, F4 |
| EN-MWX9MMD2PPTS | The Morse host starts a project's backlog CLI twice on every tick | Ten child processes in five quiet ticks, to two | F3, Q2 |
| EN-MWX9MMLK1GIH | The observer rebuilds, stores and sends the whole snapshot on every reconcile and each subscriber parses it | Observer 327 to 354 MB to 200 MB or less; subscriber 230 to 274 MB to 130 MB or less | F6 |
| EN-MWX9MMSK128U | The status-line wrapper restarts a slow refresh the moment it ends | A refresh running all the time (225 to 414 MB in the report) to about a tenth of it | F2 |
| NF-MWX9MMZDD493 | `orbit load` reads no aged or idle process, so strays go unnamed while it refuses lanes | Reported, not cut: 182 MB of orphans here, 5.2 GB in the report | F7 |
| EN-MWX9MND75W7H | The KEEP AWAKE row shows no age | None in MB: a toggle left On for 24 days is shown as such | F7 |
| DO-MWX9MNL721LO | Nothing tells an adopter that a project's hooks can share the heavy slot | The report's 4 to 5 GB overlap of two hook steps, by the project wrapping them | F8 |

**Found work.** BF-MWX9MNRAR3RJ: the drain and update-freeze tests leave helper processes running after a failed or
interrupted run. Five of the six orphans measured for F7 are theirs.

**Confirmed findings with no task of their own.**

- **F4** shares F3's cause and F3's task (EN-MWX9MM5R4XFD): one cache in the read both processes make.
- **F5** gets none. Orbit's own server idles at 24 to 28 MB because it loads nothing until asked, which is the
  design working. The other 55 MB of each session belongs to servers Orbit did not register, a headless lane may
  need them, and with two lanes the most a trimmed set could save is 110 MB.
- **F6's observer memory is not folded into BF-MWG7D4XQ1M07.** That task is the observer's CPU (closing file
  watchers blocks its event loop); the memory has a different cause, so it has its own task. BF-MWAO0VWN2PXJ, the
  socket folder under /tmp, is also separate: 2,676 such folders were on the machine.
- **Q4's history walk** is short-lived work that already runs in the side slot. No task.

**Order.** By what each recovers on a machine like the report's: EN-MWX9JP9EST01 first (1.5 GB for each idle session
that searched, and the smallest change), then EN-MWX9MLYYB9C8, EN-MWX9MM5R4XFD and EN-MWX9MMLK1GIH, which between
them cover every long-lived node process Orbit starts. EN-MWX9MLTC7AZK waits on EN-MWX9JP9EST01 because both change
the resident worker. NF-MWX9MMZDD493 recovers nothing itself and would have caught the largest waste.

**Decisions made in this research** (recorded in the pull request as agent decisions): F8 is answered by
documenting the slot for a project's hooks, not by making it a default; F5 gets no task; sharing design-map workers
across sessions stays a **proposed** design change outside every task.

## Sources

- The opening report: a read-only investigation of one machine on 2026-11-26, kept by the operator. Its findings
  are restated in BF-MWX7469EX092; none of its figures is repeated here as this task's own.
- Code read, at commit `c2f95928`: `ops/design_map_mcp.mjs`, `ops/design_map_resident.mjs`, `ops/design_map.mjs`,
  `ops/design_map_sections.mjs`, `ops/design_map_embeddings.mjs`, `ops/design_map_vectors.mjs`,
  `ops/design_map_confined.mjs`, `ops/design_map_embed.py`, `ops/design_map_rerank.py`,
  `claude/statusline-throttled.sh`, `ops/morse.mjs`, `lib/morse/schedule.mjs`, `lib/morse/host.mjs`,
  `ops/drain.mjs`, `ops/backlog_cli.mjs`, `ops/backlog_observer.mjs`, `lib/backlog-index.mjs`,
  `lib/backlog-state.mjs`, `ops/backlog_view.mjs`, `lib/router/report-cache.mjs`, `lib/router/launch-ledger.mjs`,
  `ops/dispatch_headless.mjs`, `ops/design_map_setup.mjs`, `ops/load.mjs`, `ops/load_forecast.mjs`,
  `ops/keep_awake.mjs`, `ops/keep_awake_view.mjs`, `ops/task_brief.mjs`.
- Probes: the five scripts under `docs/research/harness-memory/` and `probe-preload.mjs`, which the server probe
  loads for `--heap`.
- Earlier work: EN-MV847S0OFNGI (the resident embedder and its rejection of a shared daemon); [Machine throttle:
  the inherited diagnosis, tested](machine-throttle.md), which found the same machine's slowdown to be CPU and
  measured the observer's and the menu's call counts; [Capped TypeScript language
  server](capped-typescript-lsp.md), an earlier memory study; EN-MWKSTXGWP7UQ, which put untracked CPU by process
  class into load history; docs/DESIGN-MAP.md for the resident session and the confined runtime.
- Tools: footprint(1), top(1), ps(1), lsof(8), pmset(1), `/usr/bin/time -l`, `process.memoryUsage()`.
