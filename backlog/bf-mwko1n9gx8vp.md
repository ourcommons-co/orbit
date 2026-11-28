---
id: BF-MWKO1N9GX8VP
title: "Stress-test the inherited machine-throttle diagnosis against Orbit's code and live measurements, and design the route to fix it"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/machine-throttle.md has a Claims table with one row for each inherited claim C1 to C10 from this task's body. Each row gives a verdict (confirmed, refuted, partly, or unmeasured with the reason), the evidence behind it (a file and line in this repository, or a measurement the note records with its command, duration and sample count), and the strongest counter-argument the agent tried against it. Review item: the check proves only that every row exists; the substance is reviewed in the pull request."
    check:
      command: "for id in C1 C2 C3 C4 C5 C6 C7 C8 C9 C10; do grep -q \"^| $id |\" docs/research/machine-throttle.md || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-accurate
    text: "The note has a Proposals table with one row for each inherited proposal P1 to P8. Each row gives a verdict (adopt, amend, replace or reject), the failure the agent looked for (a guard that would go stale, a saving that does not materialise, a cost moved rather than removed) and what it found, and, where the verdict is amend or replace, the alternative. Review item: the check proves only that every row exists."
    check:
      command: "for id in P1 P2 P3 P4 P5 P6 P7 P8; do grep -q \"^| $id |\" docs/research/machine-throttle.md || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-accurate
    text: "The note has a Consumer inventory: every command the backlog observer accepts (ping, cue, disable, invalidate, snapshot, status, watch, rebuild, harness, harness-watch, plan, plan-watch) and every Orbit process that spawns the project's backlog CLI or polls on a timer, each with its call sites, its present cadence, and its class under the operator's freshness rule: action-gating (stays immediate), required cadence (unchanged) or convenience (may go stale). A consumer whose class cannot be established is marked mixed and keeps its present timing. The check pairs each observer command in the note with the same command in ops/backlog_observer.mjs, so the two cannot drift apart."
    check:
      command: "grep -q '^## Consumer inventory' docs/research/machine-throttle.md && for c in ping cue disable invalidate snapshot status watch rebuild harness harness-watch plan plan-watch; do grep -q \"'$c'\" ops/backlog_observer.mjs && grep -q \"\\`$c\\`\" docs/research/machine-throttle.md || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-accurate
    text: "The note ends with a Recommended route: the candidate changes ranked by measured or bounded saving, each naming the cause it removes, the evidence, the files it would touch, its freshness class, what would prove it worked, and how it differs from the inherited proposal it replaces or keeps. Every interface that does not exist yet is marked **proposed**. A Follow-up candidates list names each change as a possible task with a suggested size; none is minted. Review item: the check proves only that both headings exist."
    check:
      command: "grep -q '^## Recommended route' docs/research/machine-throttle.md && grep -q '^## Follow-up candidates' docs/research/machine-throttle.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: docs-accurate
    text: "The pull request changes nothing but the note, its optional raw-sample file beside it (docs/research/machine-throttle.*) and this task file: no production code, no test, no configuration and no new backlog task."
    check:
      command: "test -f docs/research/machine-throttle.md && test -z \"$(git diff --name-only origin/main...HEAD | grep -v -E '^(docs/research/machine-throttle\\.[a-z]+|backlog/bf-mwko1n9gx8vp\\.md|backlog/archive/bf-mwko1n9gx8vp\\.md)$')\""
      expected_exit: 0
      timeout_s: 300
  - id: AC6
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 18.845517, session: 3b86543e-8440-4c09-9107-d48f1292bea6, usage: { input: 112, cache_creation: 233227, cache_read: 10274207, output: 78113 }, context_pct: 26.4 }
---

An operator's 16 GB machine keeps slowing down ("throttling") while Orbit sessions run. A Codex session in an
adopting project spent an evening on it: it inspected the running machine, wrote a plan, and had the plan reviewed by
Socrates. That work stopped at a wall. The session could not change Orbit, and its reviewer was refused read access
to Orbit's checkout, so nothing it says about Orbit's code has been checked by anyone who read that code. This task
is the check, done from inside Orbit, and it is urgent: the operator is losing working time to it now.

It is a planning and design exercise. The agent writes its own research note, tests every inherited claim and
proposal as an adversary would, and looks for a better route than the inherited one. It writes
`docs/research/machine-throttle.md` and nothing else.

## Operator decisions

Operator decision (2026-11-17): You write your own research and see what aligns or clashes with the findings and
proposals from Codex. Stress test adversarially every assertion and proposed solution to see if you can find a
superior route. At this time, no minting and no engineering - this is a planning and design exercise.

Operator decision (2026-11-17): the examination covers all four suspected causes: observer and harness polling,
short-lived query processes, the sessions Orbit launches, and build and test bursts.

Operator decision (2026-11-17): the freshness rule is binding on any fix the note proposes. In the operator's words
from the inherited session: "as long as the checks are run at every core interval or action that requires them (e.g.
a quick refresh before X because the backlog needs to be current before X) and so on. That must be immediate. Then
for the 'convenience' checks like token consumption or cpu load or what migration permission setting or other
tradeable elements could be up to 60 seconds or several minutes." So: a check that gates an action stays immediate,
a required cadence (heartbeat, lease, hold scan, action-triggering monitor) is unchanged, and only a convenience
display may go stale. A cached display never authorises an action.

Because of the first decision, yolo's found-work rule does not apply here: work the agent finds goes in the note's
Follow-up candidates list, not into a new task.

Agent decision (2026-11-17, yolo): measured one live condition twice (two menus, nine Claude processes) instead of one, three and six sessions. Why: changing the session count means stopping sessions, which the task forbids. Alternatives: stop sessions to make the other conditions (rejected: "stop, kill, restart or reconfigure nothing"); model the other conditions from one window (rejected: a modelled figure would read as measured).

Agent decision (2026-11-17, yolo): the note is not added to docs/README.md. Why: AC5 allows only the note, its sample file and this task file to change. Alternatives: add the index line (rejected: fails AC5); route the task as a rule clash (rejected: no rule requires the index line, and the note lists it as a follow-up candidate).

## Inherited claims to test

These are what the inherited session and its reviewer asserted. They were observed once, on one machine, in one
evening. Treat each as a lead, not a fact. The figures are resident memory and are not reclaimable amounts.

- **C1.** The machine had about 2.3 GB of swap in use, but memory pressure read normal and a 10-second window showed
  no new swap-outs. The snapshot therefore did not establish memory as the cause of the recurring slowdowns.
- **C2.** The backlog observer used 6.25 CPU seconds in a 45-second sample, about 14% of one core, attributed to
  harness reconciliation "roughly every two seconds".
- **C3.** Backlog views launch short-lived query processes that reached about 150 MB resident each on a project with
  a custom backlog adapter, and Orbit already limits those query batches to two at a time.
- **C4.** The cause of C3 is on the project's side: its backlog CLI exports and parses the whole landed ledger on
  every call. This was read in the adapter's code and never measured.
- **C5.** The observer already exits after 60 seconds with no subscribers and no requests, so it is not a leftover
  process when nothing watches it.
- **C6.** Eighteen MCP server processes of four types (about 389 MB together) were running, each under a living
  Claude or Codex session, and six background Claude processes with their children held about 2.3 GB; several of
  those were attached to task worktrees and doing work, and the truly idle reserve was about 93 MB. None was an
  orphan.
- **C7.** Orbit's open panes cost memory of their own: the menu-state process about 84 MB and the programs pane
  about 105 MB.
- **C8.** No orphaned or zombie process, development server or build watcher was found. The largest idle resident
  outside Orbit was a set of local database containers and their virtual machine (about 1.2 GB). That is outside
  Orbit; the note says so and goes no further than whether an Orbit session started or needs them.
- **C9.** (Reviewer.) The slowdowns that have actually been recorded are transient bursts, not idle residents:
  concurrent type-checks, three overlapping full suites, and macOS fseventsd at 3 GB. Chasing about 2 GB of idle
  residents misses them.
- **C10.** (Reviewer.) `orbit load check` already gates dispatch on memory pressure and `orbit load run` already
  holds full suites to one at a time, so the burst cause is already handled wherever those are used.

## Inherited proposals to test

- **P1.** An opt-in configuration key, `monitoring.profile: "low-memory"`, with fixed cadences: 60 seconds for CPU,
  memory, token-use and session-activity displays, five minutes for backlog, configuration and other summaries.
- **P2.** Classify every consumer of observer snapshots, tab status, menu state and program summaries as convenience
  or action-gating. An action request bypasses caches and debounce and runs ahead of queued convenience refreshes.
- **P3.** In the observer and the harness collector, file events mark a cached result dirty instead of triggering a
  collection, and concurrent convenience requests for the same repository share one in-flight collection.
- **P4.** A shared, bounded cache with in-flight deduplication for informational backlog-CLI queries across views,
  keyed by worktree, adapter and exact arguments, with one concurrent convenience subprocess per repository.
- **P5.** Show each display's observation time and whether it is cached, stale or unavailable, and add counters for
  collections, spawned queries, coalesced requests, cache hits and subscriptions.
- **P6.** (Reviewer.) Do not cache in Orbit at all for C3: have the project's adapter memoise its landed-ledger
  export by the base branch's commit. Cheaper, and no Orbit change.
- **P7.** (Reviewer.) Do not start a new line of Orbit work: attach any cadence change to Orbit's existing machine
  hygiene and observer tasks, with the consumer inventory delivered and reviewed before any cadence changes.
- **P8.** Disable the MCP servers a session does not need, and retire finished background sessions through the
  harness's supported controls, never by killing processes by name.

## Leads from Orbit's code, read while minting

Verified by reading, not by measuring. Line numbers are as of this task's base commit.

- `ops/backlog_observer.mjs:300-321` runs one 500 ms timer. It re-collects every harness entry whose sample is two
  seconds old, whether or not that entry has a subscriber (line 307); the plan collector beside it requires a
  subscriber (line 311). A harness entry with no subscriber is dropped only 60 seconds after its last request
  (line 304). Backlog reconciles run every 29 seconds per repository while subscribed or recently asked (line 316).
- `ops/backlog_observer.mjs:100-114` watches the harness's session and transcript folders, and any event there
  queues a harness refresh 100 ms later. With several live sessions writing transcripts, refreshes may run back to
  back, which would make the two-second timer in C2 the wrong explanation and P1's cadences the wrong fix. Test this
  first: count `harnessRefresh` runs per minute with one, three and six live sessions.
- `ops/backlog_observer.mjs:303` is the 60-second idle exit C5 describes.
- `ops/backlog_view.mjs:126` spawns the project's backlog CLI with a five-second kill, and line 619 runs it
  synchronously for `show`. `ops/menu_state.mjs` is the menu publisher C7 measures.
- `ops/load.mjs`, `ops/load_state.mjs` and `ops/load_forecast.mjs` are the load slot, check and forecast C10 relies
  on. `orbit load run --help` says what bypasses the slot: targeted test files, direct commands and detached
  daemons.

## Method and limits

- Measure on a live machine with real sessions open, read-only: process trees by PID and start time, resident
  memory, CPU time, spawn counts, memory pressure and swap activity, sampled for at least five minutes per
  condition. Record each command, its duration and sample count in the note so a reader can repeat it. Where a
  figure cannot be measured from this session, say so and say what would measure it.
- Stop, kill, restart or reconfigure nothing. Do not reproduce an overload: for the burst cause, read what already
  exists (`orbit load forecast`, the load-slot state, CI and run logs, `docs/research/test-efficiency.md`,
  `docs/OPS-MENU.md` "LOAD: machine load") and do not run a full suite to see what happens.
- Do not cd into or run git against another session's worktree; read by absolute path.
- Keep the note general: no project, person or home folder (`tests/scan.test.mjs` fails on them). Say "an adopting
  project with a custom backlog adapter", and leave PIDs and absolute home paths out.
- Reconcile with open work before proposing any: BF-MWG7D4XQ1M07 (watcher closes block the observer's loop),
  BF-MWG7D566WWFH (cold reconcile file calls), BF-MWAOFV7Z8OAT and BF-MWAO0VWN2PXJ (observer watch errors and
  socket folder), T-MVZRQ5EPDPF5 (machine hygiene and watchman) and T-MVZTP65OSH7B (reuse a dispatched session
  instead of a second one). A Follow-up candidate that one of these already covers names it instead.
- An honest "the inherited route was right" is an acceptable finding for any row, where the adversarial test was
  real and is written down.

## Tests that prove it

This is a docs task: no test is written. AC1 to AC4 check that the note carries each required row and section, AC3
pairs the note's command list with the observer's own, and AC5 checks that nothing else changed. The findings
themselves are reviewed in the pull request.
