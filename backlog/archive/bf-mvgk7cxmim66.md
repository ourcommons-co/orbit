---
id: BF-MVGK7CXMIM66
title: Release mkdir state locks on SIGINT/SIGTERM/SIGHUP in the other CLI writers (activity log rotate, backlog status writes)
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A `node ops/activity.mjs append <log> rotate` writer (and a `backlog_cli.mjs status` writer) that receives SIGTERM, SIGINT or SIGHUP while it holds its `withLock` lock leaves no lock directory behind and exits with the signal's code. A regression holds each writer inside its locked section, signals it, and finds the lock released (red before the fix); a held lock owned by another, possibly live, writer is still never removed."
    check:
      command: "node --test tests/activity-safety.test.mjs tests/ops-backlog.test.mjs tests/state-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-0-1, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 616, cycle_minutes: 26, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found during T-MVG3L1VVIZOK (the load-history lock leak). `plugin/lib/state.mjs` locks are `mkdir` directories that
are released only by `withLock`'s `finally`. A Node CLI with no listener for SIGTERM, SIGINT or SIGHUP takes the
default action and dies inside a synchronous locked section, so the directory stays and every later writer reports
`state lock busy ... inspect the writer before removing an abandoned lock`. T-MVG3L1VVIZOK fixed this for
`ops/load.mjs` (a listener makes the signal wait for the synchronous locked section to return) and narrowed the
history lock to a single append.

Siblings with the same pattern, not fixed there:

- `ops/activity.mjs` `appendActivity` (:18): with `rotate`, it reads and rewrites up to 2 MB of the Ops activity
  log under `<log>.lock`. Its CLI runs in the Ops menu's action pipeline (ops/ops_menu.zsh:641-651), where ^C on a
  running action signals the whole foreground group, `activity.mjs` included; it installs no signal listener.
- `ops/backlog_cli.mjs` status, ac, route and done writes (:537, :583, :603, :660, :723) under `<backlog>/.status.lock`,
  run from the Ops menu and from agents' shells.

Check each CLI entry for a signal listener before changing it (chain/run.mjs already has one at :1306), and keep the
shared primitive's refusal to steal a possibly live lock. Points: 2 (two entry points, one shared pattern).

## Tests that prove it

- The smallest input: hold each writer inside its locked section (an injected slow callback, as R4 in
  tests/load-forecast.test.mjs does), send each signal, and assert the lock is gone and the exit code is 128 + n.
- A failure mode: a lock directory created by another process stays in place and the writer reports it busy.

## Investigation (2026-10-23)

Root-cause hypothesis: both CLI entries lack signal listeners, so Node's default signal action terminates a
synchronous write before `withLock` can release its active directory in `finally`. The load CLI already installs
listeners to defer termination until the synchronous section returns. A real CLI regression pauses the atomic
rename inside each lock and sends each signal; a retained active lock confirms this hypothesis. Backlog now uses
`orbit-status-lock`; `.status.lock/moved-to-orbit-status-lock` is a permanent reservation, including on resume.

Agent decision (2026-10-23, yolo): install signal listeners only in the activity and backlog CLI entries, matching the load writer. Why: synchronous writes can finish and release their own locks without changing importers or lock ownership. Alternatives: remove lock directories in signal handlers (rejected: risks deleting another writer's lock or the permanent reservation); change the shared lock primitive to steal stale locks (rejected: violates possibly-live lock refusal).

Confirmed before the fix: `env -u ORBIT_MAIN node --test --test-name-pattern BF-MVGK7CXMIM66 tests/state-safety.test.mjs`
failed all six signal cases at "the interrupted writer released its lock"; both live-owner refusal cases passed.
The CLI listeners let the synchronous atomic rename and `withLock`'s `finally` complete before exiting with
130/143/129. Both synchronous entries also need a final event-loop turn: listeners alone released the locks but
exited naturally with code 0 before dispatching queued signals. Entry inspection found no listeners in either
target; the load and chain/run listeners are preserved. Both activity append paths and all five backlog mutation
functions share their respective guarded CLI entry; imported helpers do not install process listeners.

Review also caught a stalled-producer cancellation regression when listeners preceded activity's blocking stdin
read. Its regression failed with "still waiting for stdin" before the registration moved after that read, keeping
default termination while no lock is held. Record mode still installs listeners before its asynchronous input loop.
