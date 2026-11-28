# Machine throttle: the inherited diagnosis, tested

[Documentation index](../README.md)

Research note for BF-MWKO1N9GX8VP, **2026-11-17**. A planning and design note: it changes no code and mints no
task. Line numbers are as of commit `ab8224e8`.

An operator's 16 GB, 8-core machine keeps slowing down while Orbit sessions run. A session in an adopting project
diagnosed it from outside Orbit and proposed a fix (claims C1 to C10 and proposals P1 to P8 below). This note tests
each against Orbit's code and against measurements taken on that machine with real sessions open.

## Summary

- **The slowdown is CPU, not memory.** Over 14 days of Orbit's own load history, CPU was under 10% idle in 33.7% of
  94,676 samples; memory pressure was above normal in 7.7%. During the measurement, memory pressure stayed normal
  and nothing was swapped out.
- **Orbit's own monitoring used about 1.8 of the machine's 8 cores, continuously, with no test suite running**:
  182% and 176% of one core in two 329-second windows. That was about half of all CPU the samples saw.
- **Most of it is four per-call costs, not cadences.** Each can be removed without making any display staler than
  it is now, or (for the two the operator named as convenience) by a stamp that skips unchanged inputs:
  1. backlog CLI queries for a project with a custom adapter: 65 process starts a minute, 64% of a core;
  2. the observer's harness collection: 58 a minute for readers that asked 3 times a minute, 26% of a core, three
     quarters of each collection spent on file lookups that fail;
  3. the LOAD pane re-reading a 47 MB history file every 10 seconds per open menu, 24% of a core;
  4. the TOKENS pane re-reading every transcript of the last week every 10 seconds per open menu, 19% of a core.
- **The inherited route would not have fixed it.** Its main proposal, an opt-in "low-memory" profile with slower
  fixed cadences (P1), aims at memory, is off by default, and slows checks whose cost can be removed instead. Its
  reviewer's alternative, a memo in the project's adapter (P6), leaves Orbit's call count alone, and Orbit's own
  built-in backlog CLI costs the same per call as the adapter's.
- **The burst cause is real and only partly gated.** `orbit load check` returned `fit` at 0% CPU idle, and the load
  slot was taken 32 times in 14 days against 352 overload episodes.

## How this was measured

Everything was read-only: nothing was stopped, restarted or reconfigured, and no full suite was run. The machine had
two Ops menus open (one on a repository with Orbit's built-in backlog, one on an adopting project with a custom
backlog adapter), nine Claude Code processes, two Codex processes and eight MCP servers.

| # | What | Command | Duration and samples |
|---|---|---|---|
| M1 | Process table | `ps -axo pid=,ppid=,rss=,time=,lstart=,command=` once a second, each process classed by its command line; CPU is the growth of a process's CPU time between its first and last sample | Window 1: 329 s, 311 samples. Window 2: 329 s, 311 samples |
| M2 | Memory counters | `sysctl -n vm.loadavg vm.swapusage kern.memorystatus_vm_pressure_level` and `vm_stat`, every 10 s | 32 samples in each window |
| M3 | The observer's own counters | `sqlite3 -readonly ~/.cache/orbit/backlog-state/index.sqlite` reading `generation` and `diagnostics` from the `harness_observations` table, with the observer's CPU time from `ps`, every 5 s. The observer writes these itself (lib/harness-observations.mjs:180-182), so the reading asks it nothing | Window 1: 325 s, 65 samples. Window 2: 329 s, 66 samples |
| M4 | Interval between harness collections | The same table, opened read-only and polled every 0.1 s, recording `observedAt` each time `generation` changed | 180 s, 1,707 polls, 162 intervals over two repositories |
| M5 | Cost of one harness collection | A private `HarnessObservations` with no database, calling `collect` on the live session folders: one cold call, then 10 warm calls timed with `process.cpuUsage()`, then 21 calls under `node --cpu-prof` | 32 collections |
| M6 | Cost of one backlog query | `/usr/bin/time -l node <backlog CLI> list --json` in each main checkout | Adapter: 4 runs. Built-in: 4 runs |
| M7 | 14 days of load | `~/.cache/orbit/load-history.jsonl`, which the LOAD pane and `orbit load check` append to (docs/OPS-MENU.md, "LOAD: machine load") | 94,676 samples, 2026-11-03 to 2026-11-17, covering 308 hours |
| M8 | Load slot use | `~/.cache/orbit/load-slot/events.jsonl` | 262 events since 2026-10-16 |

Limits a reader should hold against the figures:

- **One condition, twice.** The task asked for one, three and six live sessions. The session count could not be
  changed without stopping sessions, so both windows are the same condition. Measuring the others needs the operator
  to run M1 and M3 with that many sessions open.
- **Short processes are undercounted.** A process that starts and ends between two samples a second apart is never
  seen. `git`, `ps` and `lsof` mostly fall here, so their rows are floors.
- **Resident memory is not reclaimable memory**, and it moves: the same process read 51 MB and 582 MB in one window.
- **M1 is not free.** One `ps` a second costs a few percent of a core. `orbit load check`, run once during window 1,
  appends one sample to the load history; that is the only thing this work wrote outside its own temporary folder.
- **M7 is biased.** It has samples only while an Ops menu was open or a load check ran, so it cannot compare a
  machine with menus open to one with them closed.
- **Not measured:** what drives `fseventsd` and `WindowServer` (needs `sudo fs_usage`, operator-run); the machine
  with every menu closed; where the live observer's remaining CPU goes (needs a profile of that process, which
  means restarting it with one).

### What the two windows saw

Share of one core, from M1. "Starts" are processes first seen during the window.

| Class | Window 1 | Window 2 | Starts per minute | Largest single process |
|---|---|---|---|---|
| Backlog CLI queries (the adapter's `list --json`, `list --actionable --json`, `blockers --json`, `unblockers --json`) | 63.9% | 59.9% | 64.7 | 218 MB |
| Backlog observer (`ops/backlog_observer.mjs`) | 25.9% | 24.1% | long-lived | 788 MB |
| LOAD pane (`ops/load.mjs --pane`) | 23.8% | 24.8% | 9.1 | 366 MB |
| TOKENS pane (`ops/tokens.mjs`) | 19.2% | 16.5% | 9.5 | 465 MB |
| `ops/backlog_view.mjs live` | 17.8% | 20.0% | 9.3 | 671 MB |
| PROGRAMS pane (`ops/menu_programs.mjs`, two) | 9.8% | 9.7% | long-lived | 293 MB |
| `ops/backlog_view.mjs rows` | 6.4% | 7.2% | 9.8 | 580 MB |
| Menu publisher (`ops/menu_state.mjs --serve`, two) | 4.9% | 5.0% | long-lived | 583 MB |
| `ops/clean_view.mjs` | 2.6% | 2.8% | 8.4 | 74 MB |
| Morse (`ops/morse.mjs run`) | 2.1% | 2.2% | long-lived | 240 MB |
| Other Orbit Node processes | 5.9% | 4.0% | | |
| **Orbit's Node processes, total** | **182.3%** | **176.2%** | **about 135** | |
| Everything else seen (window server, terminal, a browser an agent drove, Claude and Codex, containers, the status line) | 186% | 161% | | |

Outside Orbit, and no further than naming them: a status-line usage tool the operator runs used 9% to 13% of a core
and up to 1,072 MB resident; local database containers and their virtual machine used 9% of a core and about 1.2 GB,
and their parents are the container application and `launchd`, not an Orbit process.

## Claims

| ID | Verdict | Evidence | Strongest counter-argument tried |
|---|---|---|---|
| C1 | **Confirmed**, and it holds over 14 days, not one snapshot. | M2: pressure level normal in 32 of 32 samples in each window; swap-outs grew by 0 in both; swap in use was 3.2 GB of 4 GB. M7: memory normal in 92.3% of samples, warn in 7.7%, critical in 2 samples. | "Swap in use means memory is the cause." Tried: the compressor was busy (177,287 and 622,046 compressions per window) and memory warnings do happen. But in M7 the warn samples have a median 1-minute load of 23.5 on 8 cores, so memory warnings arrive with CPU overload and not before it; 70% of the samples at load 16 or more had normal memory. The leading signal is CPU: under 10% idle in 33.7% of samples. |
| C2 | **Partly.** The cadence is right; the size is understated and the cause is not the cadence. | M3: 83.8 CPU seconds in 325 s, 25.8% of a core (window 2: 24.1%), and 169 CPU minutes over the observer's 13 h 58 min life, 20% of a core all day. 313 collections in 325 s, 57.8 a minute over two repositories. M4: median interval 2.50 s for each. M5: a warm collection costs 128 ms of CPU, and 3,231 of 4,323 profiled ms (74.7%) is `statSync`. | The lead from minting: file events on transcript folders queue a refresh 100 ms later (ops/backlog_observer.mjs:107-111), so refreshes run back to back and the two-second timer is the wrong explanation. Tested with M4: 104 of 162 intervals (64%) were 1.9 to 2.6 s, the timer; 24 (15%) were under one second, the event path. So the timer explains most collections at this session count and the lead is refuted as the main mechanism. It may grow with more active sessions, which was not measured. |
| C3 | **Partly.** The limit of two is real; the size is larger than stated and the limit does not bound the volume. | M6: 217 to 224 MB peak resident, 1.2 CPU seconds and 0.9 s wall for each adapter query (4 runs). `boundedMap(..., 2, ...)` at ops/backlog_view.mjs:159 and :190. M1: never more than 2 alive in any sample. | "Two at a time makes it harmless." Tried: 355 queries started in 329 s; at least one was alive in 62% of samples and 1.19 on average. Two at a time, without pause, is a permanent 64% of a core and about 260 MB. The limit is also per `backlog_view.mjs` process, so two menus on one project would each run two. |
| C4 | **Partly: the mechanism is unmeasured, and the conclusion drawn from it is refuted.** | M6: Orbit's own built-in CLI on Orbit's backlog costs 187 to 200 MB peak and 1.3 to 1.5 CPU seconds for the same kind of query (4 runs), against the adapter's 217 to 224 MB and 1.2. A bare `node -e 0` is 47 MB and 0.06 s. | "The adapter is unusually expensive, so the fix belongs there." The adapter's cost per call is what Orbit's own costs. What differs is the number of calls. A built-in backlog is read from the observer's index (ops/backlog_view.mjs:156-157, :184-185); a custom adapter is refused that index (lib/backlog-state.mjs:37), so the menu spawns the CLI four times for the ledger and once for every worktree that holds a task or a branch, every 10 seconds. Whether the adapter exports its whole landed ledger was not established: its query module loads every record, as Orbit's does. |
| C5 | **Confirmed by reading; it never applies while a menu is open.** | ops/backlog_observer.mjs:303 exits after 60 s with no subscriber and no request. | "So the observer is not a standing cost." It is, whenever a menu is open: each menu's 10-second collection asks it (ops/backlog.zsh:26, ops/agent_holds.mjs:710), so `lastRequest` is never 60 s old. The observer measured had been running for 13 h 58 min. |
| C6 | **Partly.** The shape holds; the figures are a different evening's. | M1: 8 MCP server processes, at most 151 MB together and 0.1% of a core; 9 Claude Code processes, at most 1.9 GB together and 8% to 10% of a core. Every MCP server had a living session as its parent. | "Sessions are a memory cost only." Tried: each live Claude session also multiplies the observer's cost, because every collection looks for each session's transcript in every Claude project folder (C2, route 2). The "truly idle reserve of about 93 MB" was not measured: resident memory cannot tell an idle process from a busy one. |
| C7 | **Partly.** The processes exist; one figure each does not describe them, and memory is not their cost. | M1 over 311 samples: the two menu publishers read 50 to 71 MB and 51 to 582 MB (median 513); the two PROGRAMS panes 77 to 139 MB and 208 to 291 MB. | "About 190 MB for two panes is the cost of an open menu." The cost of an open menu is its collectors: the two menus' Node processes used 1.8 cores. The PROGRAMS pane alone is 9.8% of a core, re-reading every chain run's log every 3 seconds (ops/menu_programs.mjs:27, 55 run logs in one repository). |
| C8 | **Partly.** No orphan or leftover was found; the containers are not idle. | M1, last sample: no orphaned Node, Claude, Codex or MCP process (the three with `launchd` as parent are the harnesses' own daemons); one transient defunct `mkdir`; no development server; a file-watching service at 7 MB. Containers: 1.2 GB and 9% of a core. | "The containers are the largest idle resident, so they are the thing to remove." They are outside Orbit, no Orbit process is their parent, and whether a session needs them is the adopting project's to say. At 9% of a core they are not idle, but they are a twentieth of Orbit's own share. |
| C9 | **Partly.** Bursts are real; "bursts, not residents" leaves out the steady floor underneath them. | A burst was seen as measuring began: an agent ran its project's test command directly, 7 workers at about 350 MB each, and the 1-minute load read 32 to 39 on 8 cores. M7: 352 episodes of at least one minute at load 16 or more in 15 days, 66 hours in all. `orbit load run --help` records two suites beside a unit reaching load 35 on 2026-10-15. | "So chase bursts and nothing else." Tried: with no suite running, Orbit's monitoring alone held 1.8 cores (table above). A burst lands on a machine that has six cores left, not eight. Only 25 of the 352 episodes had a BATCH unit running, so the history cannot say what the other 327 were: it attributes load only to units. `fseventsd` at 3 GB was not seen (10 MB, 2% to 15% of a core). |
| C10 | **Partly.** Both mechanisms exist; neither covers the case measured. | `checkLoad` (ops/load.mjs:381-390) refuses on memory pressure, or on CPU only when the caller asks for cores. Run at load 33 on 8 cores it printed `LOAD check: fit` with `warn CPU 0% idle, under 10%`. `orbit drain` is the one caller in code and passes no `--cpu` (ops/drain.mjs:370); `chain/headroom.mjs:381` makes low CPU a warning. M8: the slot was taken 32 times in the last 14 days. | "The burst cause is handled wherever those are used." They are used rarely, and the gate does not gate CPU. 32 slot holds against 352 overload episodes; the burst seen while measuring was a direct project command, which `orbit load run --help` says bypasses the slot. Memory, the one thing the check refuses on, was normal throughout. |

## Proposals

| ID | Verdict | Failure looked for, and what was found | Alternative |
|---|---|---|---|
| P1 | **Replace.** | A saving that does not materialise, and a guard gone stale. Found both. The profile is opt-in, so it changes nothing by default. It is named and aimed at memory, and the cause is CPU (C1). Its 60-second cadence for session activity would delay the tab watcher's bell and spoken cue, which prompts the operator to act (ops/tab_status.mjs:389, :421): that is an action-triggering monitor, whose cadence the freshness rule leaves unchanged. And slowing a check by six leaves a sixth of a cost that routes 1 to 5 remove outright. | No profile. Remove the cost per call (routes 1 to 5). Where the operator named a display as convenience (token use, CPU load), make the slower reading the default and show its age. |
| P2 | **Adopt.** | A guard that reads a cached display. None found in the paths read. Dispatch already rescans with `--fresh-holds` and reads the ledger authoritatively, past the index (ops/backlog.zsh:179, :182; ops/backlog_view.mjs:831). The harness snapshot is declared monitoring only (lib/backlog-state.mjs:149). A `fresh` snapshot already bypasses the 30-second reuse (ops/backlog_observer.mjs:290). | Delivered here as the Consumer inventory. The part about running ahead of queued refreshes is not needed if collections stop being expensive: a fresh request waits behind at most one collection in the observer's queue. |
| P3 | **Amend.** | A cost moved rather than removed. Sharing an in-flight collection already exists: one serial queue, a `pending` flag per entry, and reuse of a sample under two seconds old (ops/backlog_observer.mjs:68, :108, :262). Marking dirty instead of collecting would remove only the event-triggered collections, 15% to 20% of them (M4). The other four fifths are the timer. | Route 2: stop collecting on the timer for an entry nobody subscribes to, and stop probing every project folder in each collection. |
| P4 | **Amend.** | A guard gone stale, and a cost moved. A cache keyed by worktree, adapter and arguments alone must expire by time, so it is either stale or pointless. One convenience subprocess per repository halves throughput and turns a 10-second cycle into a 20-second one: queueing, not saving. | Route 1: reuse an answer while the inputs Orbit can see are unchanged (the worktree's commit and the base ref), with a ceiling on age, shown. The dispatch guard and ctrl-r bypass it, as they bypass the cache now. |
| P5 | **Amend.** | A saving that does not materialise: counters cost little and save nothing by themselves. The counters asked for partly exist and were used for M3: every harness snapshot carries `observedAt`, `state`, `generation` and `diagnostics` (lib/harness-observations.mjs:180-181), and `status` returns the index's (ops/backlog_observer.mjs:294). | Keep the part the freshness rule needs: any display that routes 1, 3 or 4 let go stale shows its observation time. Put attribution where the overload evidence already is: route 6. |
| P6 | **Replace.** | A saving that does not materialise. The adapter's call costs what Orbit's built-in call costs (C4), so the adapter is not the outlier. A memo keyed by the base branch's commit cannot answer the per-worktree queries, whose input is each worktree's own commit; those are most of the calls. Each call still pays a Node start and its module load. And every other adopter with a custom adapter stays exposed. | Route 1, in Orbit, where the call count is decided. An adapter may still memoise for its own callers; that is the adopter's choice and not a fix for this. |
| P7 | **Amend.** | A cost left in place because no existing task owns it. The inventory-first half is right and is delivered here. But none of the open tasks covers a measured cause: BF-MWG7D4XQ1M07 (slow watcher closes), BF-MWG7D566WWFH (cold reconcile), BF-MWAOFV7Z8OAT (watch errors), BF-MWAO0VWN2PXJ (socket folders), T-MVZRQ5EPDPF5 (watchman hygiene), T-MVZTP65OSH7B (session reuse). | New, small tasks for routes 1 to 6 (Follow-up candidates). T-MVZTP65OSH7B gains a second reason: until route 2 lands, each extra live Claude session adds one failed lookup per project folder to every collection. |
| P8 | **Adopt**, as operator practice with a small return. | A saving that does not materialise. MCP servers: 0.1% of a core and at most 151 MB for eight. Retiring finished sessions does help CPU a little until route 2 lands (C6). Never killing by name is right and is kept. | None. It does not replace any route. |

## Consumer inventory

Classes are the operator's: **action-gating** stays immediate; **required cadence** is unchanged; **convenience**
may go stale; **mixed** could not be put in one class and keeps its present timing.

### The observer's commands

| Command | Call sites | Present cadence | Class |
|---|---|---|---|
| `ping` | lib/backlog-state.mjs:79 and :87, before every request | Per request; answered outside the queue (ops/backlog_observer.mjs:240) | Required cadence: it decides whether an observer is started |
| `cue` | ops/tab_status.mjs:421 | Once per agent state change a tab watcher sees | Action-gating: it decides which tab rings the bell and speaks |
| `disable` | lib/backlog-state.mjs:102 | When a project's config turns the live index off | Action-gating |
| `invalidate` | lib/backlog-state.mjs:125, from ops/backlog_cli.mjs:1406 after a mutation | Per backlog write; debounced 100 ms (ops/backlog_observer.mjs:163) | Action-gating: a write must show |
| `snapshot` | ops/backlog_view.mjs:157 and :185 (rows and marks); ops/backlog_state.mjs:12 (associations, with `--fresh` unless `--observed`); ops/backlog_state.mjs:33 | Per menu collection, every 10 s; a reconcile under 30 s old is reused unless `fresh` (ops/backlog_observer.mjs:290) | Mixed: `fresh` is action-gating and already immediate; without it, convenience |
| `status` | ops/backlog_state.mjs:33 | On request | Convenience: diagnostics |
| `watch` | ops/backlog_view.mjs:787, started at ops/backlog.zsh:106 and ops/ops_menu.zsh:574 | A subscription; published on each reconcile, at least every 29 s (ops/backlog_observer.mjs:316) | Convenience: the BACKLOG rows; dispatch re-reads |
| `rebuild` | ops/backlog_state.mjs:33 | On request | Action-gating: an operator's repair |
| `harness` | ops/agent_holds.mjs:710 (`--observed`, each menu collection); ops/backlog_state.mjs:34 | Asked every 10 s per menu; collected every 2 s for 60 s after each request, subscriber or not (ops/backlog_observer.mjs:304, :307) | Convenience: "monitoring evidence only" (lib/backlog-state.mjs:149); ownership checks call `collect` directly |
| `harness-watch` | ops/tab_status.mjs:389; ops/durable_plan_view.mjs:312 | A subscription; collected every 2 s, or 100 ms after a file event | Mixed: the tab watcher's cue prompts the operator, the plan view is display. Keeps 2 s |
| `plan` | ops/backlog_state.mjs:23; ops/durable_plan_view.mjs:309 | On request; a sample under 2 s old is reused (ops/backlog_observer.mjs:272) | Convenience: "evidence for a view" (lib/backlog-state.mjs:129-130) |
| `plan-watch` | ops/backlog_state.mjs:23; ops/durable_plan_view.mjs:311 | A subscription; collected every 2 s only while subscribed (ops/backlog_observer.mjs:311) | Convenience; cheap, keeps its timing |

### Processes that spawn the project's backlog CLI

| Process | Call sites | Present cadence | Class |
|---|---|---|---|
| `backlog_view.mjs rows --refresh` | `loadLedger`, ops/backlog_view.mjs:190, the four `QUERIES` at :114; from ops/backlog.zsh:196 | Custom adapter only: four spawns every menu collection (10 s), two at a time, each killed after 5 s (:127) | Convenience: the menu's BACKLOG pane and counts |
| `backlog_view.mjs live` | `gatherMarks`, ops/backlog_view.mjs:159-165; from ops/backlog.zsh:72 | Custom adapter only: one `list --json` for each worktree that holds a task or a branch, every menu collection | Convenience when the menu collects; action-gating when dispatch runs it with `--fresh-holds` (ops/backlog.zsh:179) |
| `backlog_view.mjs guard` | ops/backlog_view.mjs:831, authoritative; from ops/backlog.zsh:182 | Once per dispatch | Action-gating: stays immediate, never cached |
| `backlog_view.mjs preview` and `full` | `showFallback`, ops/backlog_view.mjs:619 (`show <id>`, synchronous) | Per keypress, only for a row the list query gave no detail | Convenience, operator-paced; keeps its timing |

### Processes that poll on a timer

| Process | Call sites | Present cadence | Class |
|---|---|---|---|
| Observer tick | ops/backlog_observer.mjs:300-321 | 500 ms tick; harness 2 s, plans 2 s, backlog reconcile 29 s, prune 30 s | Mixed; see the observer's commands |
| Harness process table | lib/harness-observations.mjs:134-136; `ps` at ops/agent_holds.mjs:174, `lsof` at :130 | `ps` every 2 s; `ps` and `lsof` every 10 s | Required cadence while a tab watcher subscribes; otherwise convenience |
| Menu local collection | ops/ops_menu.zsh:725-728, `_OPS_LOCAL_POLL` at :30 | 10 s per open menu: backlog pane, memory pane, tabs, FOR YOU, worktrees pane | Convenience |
| Menu remote check | ops/ops_menu.zsh:731-733, `_OPS_RECHECK` at :29 | 60 s per open menu: one `git fetch` | Convenience |
| PROGRAMS pane | ops/menu_programs.mjs:27-51; ops/ops_menu.zsh:439, `_OPS_CHAIN_POLL` at :33 | 3 s per open menu; headroom every 10 s | Mixed: it shows runs that need the operator. Keeps 3 s |
| MERGE QUEUE pane | ops/ops_menu.zsh:484, `_OPS_MQ_POLL` at :34 | 2 s per open menu, where the project has a merge-status command | Mixed: not running on the machine measured, so not costed |
| TOKENS pane | ops/ops_menu.zsh:510, `_OPS_TOKENS_POLL` at :35; ops/tokens.mjs:239-264 | 10 s per open menu | Convenience: the operator's own example |
| LOAD pane | ops/ops_menu.zsh:590; ops/load.mjs:591 | 10 s per open menu; each poll appends a history sample | Convenience: the operator's own example. `orbit load check` is action-gating and separate |
| EINSTEIN and BACKLOG generation watches | ops/ops_menu.zsh:548, :577 | 1 s file test, no process | Convenience; negligible |
| Menu tick | ops/ops_menu.zsh:1442, `_OPS_TICK` at :32 | 0.6 s, one `sh` | Convenience; keeps its timing |
| Menu owner checks | ops/menu_state.mjs:14; ops/menu_programs.mjs:15 | 1 s, one signal-0 | Required cadence: it ends a publisher whose terminal has gone |
| Tab watcher | ops/tab_status.mjs:508 and :588; `OPS_TAB_POLL_MS` | 2 s per agent tab | Required cadence: the cue |
| Aristotle bar | ops/aristotle_bar.mjs:191 | 2 s while a bar is open | Mixed; not running, not costed |
| Mirror progress | ops/mirror_progress.mjs:134 | 2 s while a Mirror turn runs | Mixed; not running, not costed |
| Durable plan view fallback | ops/durable_plan_view.mjs:316 | 5 s, only when the observer is unavailable | Convenience |
| Morse host | ops/morse.mjs:190; `DEFAULT_INTERVAL` at lib/morse/host.mjs:25 | 30 s | Required cadence: the coordinator's own loop. 2.1% of a core |
| Chain run and Router launch timers | chain/run.mjs:1431 (25 ms), chain/transports/run-dir.mjs:58 (250 ms), lib/router/supervisor.mjs:64 (100 ms), lib/morse/codex-client.mjs:99 (1 s) | Each bounded by a launch or turn deadline | Required cadence: acknowledgements and holds |
| Einstein heartbeat | ops/einstein.mjs:54 | 5 min while a run is live | Required cadence |

## What the inherited diagnosis missed

**It looked at memory and at how often, and the cost is CPU and how much each time.** Four findings come from
reading the collectors and timing them, none from the inherited notes:

1. **A harness collection is slow because of lookups that fail.** For every live Claude session with a session
   record, `collect` tries that session's transcript name in every folder under `~/.claude/projects`
   (ops/agent_holds.mjs:613-617). The machine had 5,868 such folders, because every task worktree leaves one, and 6
   session records: up to 35,208 failed lookups per collection, each raising and catching an error. M5 puts 74.7%
   of a collection's CPU there. The cost grows with every worktree ever dispatched.
2. **The observer collects for nobody.** No process that can subscribe to the harness was running in either window
   (no tab watcher, no plan view), yet the observer collected 313 times in 325 s. The only readers were the two
   menus' `agent_holds.mjs --observed` calls, 14 in window 1. The timer collects for any entry asked about in the
   last 60 s (ops/backlog_observer.mjs:307), and a request already refreshes a sample over two seconds old (:262), so
   the timer adds nothing a reader can see. The plan collector beside it requires a subscriber (:311).
3. **Two convenience panes re-read everything every time.** The LOAD pane appends one sample and then reads and
   parses the whole history to draw one forecast line whose slots are 15 minutes wide: `appendSample` returns
   `pruneHistory`, which reads the file (ops/load_forecast.mjs:35-37, :45), and that file was 47 MB.
   **Corrected 2026-11-18, while implementing route 3:** a profile of one poll put the larger share elsewhere. Of
   1.25 s, 0.58 s was `readLoadState` parsing every task file of every adopted backlog to learn the kind of each
   unit (ops/load_state.mjs), and about 0.3 s was the history. Route 3 as built removes both: a poll fell from
   1.75 CPU seconds and 309 MB to 0.5 CPU seconds and 97 MB. The TOKENS pane
   walks all 5,868 project folders and reads whole every transcript written in the last week
   (ops/tokens.mjs:239-264). Each open menu does both every 10 seconds, though both are readings of the machine and
   the account, not of the menu's project.
4. **A custom adapter multiplies process starts by the number of worktrees.** See C4.

## Recommended route

Ranked by the share of one core measured in window 1. Each saving is a bound: the most the change can remove.
Nothing here changes the timing of an action-gating check or a required cadence. Each route is proved by repeating
M1 and M3 on a machine in the same condition and comparing the class's row.

1. **Reuse a backlog query while its inputs are unchanged.** Bound: 64% of a core and 65 process starts a minute.
   - Cause removed: a custom adapter's ledger and per-worktree queries re-run every 10 seconds per menu (C3, C4).
   - Evidence: 355 queries in 329 s; 1.2 CPU seconds and about 220 MB each (M1, M6).
   - Files: ops/backlog_view.mjs (`loadLedger`, `gatherMarks`), ops/backlog.zsh (`_backlog_pane`).
   - Design: stamp each answer with the commit of the worktree it ran in and, for the ledger, the base ref. Skip
     the spawn while the stamp holds. Because an adapter may read things Orbit cannot stamp, cap reuse at a
     **proposed** `backlog.queryMaxAgeSeconds` (default 60) and show the answer's age in the pane's state line.
     `guard`, `--fresh-holds` and ctrl-r never read the reuse.
   - Freshness class: convenience. The dispatch guard stays immediate and authoritative.
   - Proof: starts per minute of the backlog CLI class fall from 65 to about the number of changed worktrees; a
     test that the guard spawns the CLI when a reused answer exists.
   - Against the inherited proposals: replaces P6 (the saving is in Orbit's call count, for every adopter); amends
     P4 (keyed on inputs, with an age ceiling that is shown, and no queue of one).
2. **Make a harness collection cheap, and stop collecting for nobody.** Bound: 26% of a core.
   - Cause removed: per-collection lookups in every project folder; timer collections with no subscriber.
   - Evidence: 74.7% of collection CPU in failed `statSync` (M5); 313 collections for 14 reads (M1, M3).
   - Files: ops/agent_holds.mjs (`collect`), lib/harness-observations.mjs, ops/backlog_observer.mjs:307.
   - Design: two independent changes. (a) Require a subscriber for the timer collection, as line 311 does for plans;
     a `harness` request still refreshes a sample over two seconds old. (b) Remember which project folders hold each
     session's transcript and look again on the 10-second discovery that already exists
     (lib/harness-observations.mjs:134), not on every collection.
   - Freshness class: unchanged. A reader sees a sample no older than it does now; the tab watcher's two seconds
     are untouched. With (b), a transcript appearing in a second folder is seen up to 10 seconds later, the window
     associations already have.
   - Proof: with no subscriber, `collections` in the snapshot's diagnostics grows only when a request arrives; a
     warm collection in M5 costs under 40 ms of CPU; a test with a session whose transcript moves folder.
   - Against the inherited proposals: replaces P1 for the harness (no cadence changes) and amends P3 (the timer,
     not the file events, is the cost).
3. **Stop the LOAD pane re-reading its history on every poll.** Bound: 24% of a core.
   - Cause removed: a 47 MB read and parse every 10 seconds per menu for a 15-minute forecast.
   - Evidence: 1.6 CPU seconds and up to 366 MB per poll, 9.1 polls a minute (M1).
   - Files: ops/load.mjs, ops/load_forecast.mjs, ops/ops_menu.zsh (`_ops_load_put`).
   - Design: keep the sensor reading every 10 seconds. Decide whether a prune is due from the file's first line,
     not the whole file. Compute the forecast at most once every five minutes into a **proposed** cache file
     `~/.cache/orbit/load-forecast.json`, shared by every menu, and print its age. Append one sample per interval
     for the machine, not one per open menu.
   - Freshness class: the forecast line is convenience. `orbit load check` is action-gating and reads its sensors
     at the moment it runs, as now.
   - Proof: CPU per poll in M1 under 0.2 s; a test that a check never reads the cached forecast.
   - Against the inherited proposals: this is where P1's 60-second cadence for CPU and memory displays was aimed;
     the reading stays at 10 seconds and the waste goes.
4. **Stop the TOKENS pane re-reading every transcript on every poll.** Bound: 19% of a core.
   - Cause removed: a walk of every project folder and a whole read of a week's transcripts, per menu, per 10 s.
   - Evidence: 1.2 CPU seconds and up to 465 MB per poll, 9.5 polls a minute (M1).
   - Files: ops/tokens.mjs (`transcripts`, `claudeUsage`), ops/ops_menu.zsh (`_ops_tokens_put`).
   - Design: keep each file's totals keyed by its size and modification time in a **proposed** cache file
     `~/.cache/orbit/tokens-usage.json`, re-read only files that changed, and rebuild at most once a minute for the
     machine, not per menu. Show the reading's age.
   - Freshness class: convenience, in the operator's words ("token consumption ... could be up to 60 seconds or
     several minutes"). Headroom's own block thresholds read account caches, not this pane.
   - Proof: CPU per poll under 0.1 s when no transcript changed.
   - Against the inherited proposals: keeps P1's cadence for token use, as a default and not a profile.
5. **Skip unchanged run logs in the PROGRAMS pane.** Bound: 10% of a core.
   - Cause removed: every chain run's log re-read every 3 seconds per menu, ended runs included.
   - Evidence: 9.8% of a core for two panes (M1); 55 run logs in one repository.
   - Files: ops/menu_programs.mjs, ops/chain_watch.mjs (`readRuns`).
   - Design: reuse a run's parsed state while its log's size and modification time are unchanged.
   - Freshness class: unchanged; the pane still looks every 3 seconds.
   - Proof: the pane's CPU in M1 under 2% of a core with no live run.
   - Against the inherited proposals: none covered it.
6. **Gate on CPU, and record what an overload was.** Not a steady saving: it keeps bursts from stacking.
   - Cause removed: a load gate that passes at 0% idle, and a history that cannot say what 327 of 352 overload
     episodes were (C9, C10).
   - Evidence: `LOAD check: fit` at load 33 on 8 cores; 32 slot holds in 14 days (M8).
   - Files: ops/drain.mjs:370, chain/briefs/AGENT.md, ops/load_forecast.mjs (`attributeSample`).
   - Design: have `orbit drain` and the agent brief pass the existing `--cpu` flag, so the check refuses when the
     cores asked for are not idle. Add a **proposed** `classes` field to each history sample: CPU by process class
     (Orbit monitoring, test runner, agent, other), with no command text, as the history's rule requires.
   - Freshness class: action-gating; the check reads at the moment of the action.
   - Proof: `orbit load check --cpu 2` exits 1 on a saturated machine in a fixture; after a week, the share of
     overload episodes each class led.
   - Against the inherited proposals: amends P5 (attribution in the history that already exists) and answers the
     gap in C10.

Routes 1 to 5 together bound 143% of the 182% of a core measured. What is left is mostly the wrappers around route
1's queries (`backlog_view.mjs live` and `rows`, 24%) and the observer's backlog reconciles.

**What the operator can do today, with no change to Orbit:** an open Ops menu is what runs these collectors, so a
menu left open on a project with a custom backlog adapter is the largest single cost on the machine. Closing a menu
that is not being read stops its share. This was inferred from the code and the process parents, not measured:
measuring it needs a window with the menus closed.

## Follow-up candidates

None is minted. Sizes are suggestions in points.

| Candidate | Route | Size | Open task that already covers it |
|---|---|---|---|
| Reuse a custom adapter's backlog query answers while the worktree's commit and the base ref are unchanged, with a shown age ceiling the dispatch guard never reads | 1 | 5 | None |
| Collect harness observations on the timer only for a subscribed entry | 2a | 2 | None |
| Remember each session's transcript folders between collections | 2b | 3 | None; it shrinks the per-session cost T-MVZTP65OSH7B would also reduce |
| Read the load history's first line to decide a prune, and cache the forecast for every menu | 3 | 3 | None |
| Cache token totals per transcript file and rebuild once a minute for the machine | 4 | 3 | None |
| Reuse a chain run's parsed state while its log is unchanged | 5 | 2 | None |
| Pass `--cpu` from `orbit drain` and the agent brief, and record CPU by process class in load history | 6 | 3 | None |
| Repeat M1 and M3 with one, three and six live sessions, and once with every menu closed | proof | 2 | None; needs the operator at the machine |
| Add this note to the documentation index | none | 1 | None; left out here because this task may change only the note |

Not proposed, because open work owns it: watcher closes that block the observer's loop (BF-MWG7D4XQ1M07), the cold
reconcile's file calls (BF-MWG7D566WWFH), watch errors that outlive their path (BF-MWAOFV7Z8OAT), socket folders
left in the temporary folder (BF-MWAO0VWN2PXJ) and the watchman warning (T-MVZRQ5EPDPF5). None was a measured cause
of the load in either window.
