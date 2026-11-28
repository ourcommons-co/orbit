---
id: EN-MWEN51OK3GDY
title: "Classify each task's last lane run from the run records, so a failure is known when it happens"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "lib/lane-outcomes.mjs exports a pure reader that, given a state folder and worktree facts, returns one verdict per task for its newest run across headless dispatch runs (`<state>/dispatch/*/run.json`, exit.json, final.json), drain attempts (`<state>/drain/*/attempts.jsonl`) and interactive dispatch exits: `running`; `crashed` (the monitor's pid is gone or reused and no exit.json exists); `failed` (a non-zero exit code or a signal); `unlanded` (exit 0, but the worktree holds uncommitted or unpushed work and no pull request is known); `ended` otherwise. Each verdict carries the run id, source, provider, exit code, end time, worktree, the dirty and unpushed counts, the drain attempt number where there is one, and the pull request when final.json or the supplied open-PR cache names it. tests/lane-outcomes.test.mjs covers each verdict over fixture folders."
    check:
      command: "node --test tests/lane-outcomes.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A verdict stops needing the operator when the task reads DONE on the base, when a newer run of the task exists, or when the worktree is gone and its branch landed; a torn last line in attempts.jsonl, an unreadable run.json and a run folder that vanishes during the read each yield a verdict of `unknown` for that run with the reason, never a throw and never `ended`. The reader makes no network call and writes nothing (the fixture tree's digest is equal before and after). tests/lane-outcomes.test.mjs covers these in cases named 'a verdict clears' and 'an unreadable record is unknown, never fine'."
    check:
      command: "grep -q 'an unreadable record is unknown, never fine' tests/lane-outcomes.test.mjs && node --test tests/lane-outcomes.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-test
    text: "An interactive dispatch leaves a durable exit record: the tab wrapper (`_agent_launch` in ops/agents.zsh) writes `<state>/dispatch-tab/<launch id>.json` with the task, worktree, provider, session, exit code and end time before anything else in its exit path, atomically, whether or not the tab watcher is alive; the reader of AC1 includes it. `orbit dispatch status` shows `crashed` for a run whose monitor is gone with no exit.json instead of `exited` with a null code. tests/ops-tooling.test.mjs and tests/dispatch-headless.test.mjs prove both in tests named 'an interactive dispatch records its exit' and 'a run whose monitor died reads crashed'."
    check:
      command: "grep -q 'an interactive dispatch records its exit' tests/ops-tooling.test.mjs && grep -q 'a run whose monitor died reads crashed' tests/dispatch-headless.test.mjs && node --test tests/ops-tooling.test.mjs tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md and docs/OPS-MENU.md describe the verdicts, where each is read from, when one clears and that none of it needs the project's backlog CLI or a pull request; the module's header comment states the same."
    check:
      command: "grep -q 'lane-outcomes' docs/DRAIN.md && grep -q 'crashed' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 25.492927, session: 2b5661a5-0905-4397-9841-657d32307c6d, usage: { input: 104, cache_creation: 668331, cache_read: 9128817, output: 59929 }, context_pct: 24 }
---

When a dispatched lane fails, the failure exists only in the folder of whatever launched it. Two lanes of a drain
in an adopting project failed, left dirty worktrees, and nothing joined that to their tasks: the operator found
out days later from the worktrees.

What the code does today:

- A drain records an attempt's end in `<state>/drain/<id>/attempts.jsonl` and writes its report once, as the loop
  ends (ops/drain.mjs). The task file changes only with `--land-routes`, only after two failures, only on a clean
  loop end (ops/drain_routes.mjs; docs/DRAIN.md, "the loop writes only that report and does not edit the task
  file").
- A headless dispatch leaves run.json, exit.json, final.md and final.json in `<state>/dispatch/<run>/`
  (ops/dispatch_headless.mjs). `runState` calls a run whose monitor died `exited` with a null code; nothing
  classifies success or failure outside the router's recovery path.
- An interactive dispatch writes its exit code only to a temp file while the tab watcher lives (ops/agents.zsh
  `_agent_launch`).
- No view joins any of this to a task: BACKLOG shows an exited lane's task as `worktree`, NOT LANDED lists only task
  files missing from the base (ops/stranded_tasks.mjs), `orbit status` has no drain or dispatch source
  (ops/status.mjs).

## Design

**Derive, do not write.** One reader classifies each task's newest run from records that are already written
before a run's state moves on. A verdict derived on read cannot be lost in a crash, needs no pull request, and
works in every adopting project: `route` is not in the backlog CLI contract Orbit may rely on (docs/CONFIG.md, the
required verbs). The one new write is the interactive exit record, because that fact is written nowhere durable
today; it goes down first in the wrapper's exit path, atomically (`writeAtomic`, plugin/lib/state.mjs).

Reuse: `runState` and `listRuns` (ops/dispatch_headless.mjs), `readStateRecord` (lib/state-record.mjs), the
torn-line-tolerant `readLines` (ops/drain.mjs) and the dirty and unpushed tests of ops/clean_view.mjs `rowAction`.

EN-MWEN51TV9MXR shows the verdicts. EN-MWEN51ZEEU2R keeps the drain's own report and routes current.

## Edge cases

- A run exits 0 having opened a pull request the reader does not know of: `unlanded` only when the worktree still
  holds uncommitted or unpushed work; a pushed, clean branch with no known pull request is `ended`.
- A pid reused by another process: `runState` already compares start identity; keep that.
- A task dispatched twice: only the newest run's verdict counts; an older failure is history.
- The task id in run.json no longer exists in the backlog: the verdict is still listed, marked orphaned.
- A drain attempt and its headless run describe the same run: join them by run id, never count twice.
- Mirror writes richer exit.json (`state`, `failure`): pass its failure reason through.
- Hundreds of old run folders: read newest-first per task and stop; bound the scan.

Design map: MSEC-S001-PERSIST_AGENT_STATE, SDAE-22-LOGGING_SPEC_FIELDS (event, reason and outcome on every failure),
SDAE-28-BACKGROUND_JOBS_IDEMPOTENT (failed jobs visible to maintainers).

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Agent decision (2026-11-13, yolo): a lane's failure is derived from the run records that already exist and shown on its task at once; the task file still changes only through the drain's batched routes pull request. Why: a derived verdict cannot be lost in a crash, costs no pull request or CI run per failure, and works in an adopting project whose own backlog CLI has no `route` verb (docs/CONFIG.md, the required contract). Alternatives: write a failure field into the task file per failure (rejected: a pull request and a CI run for each failure, and it needs a verb the adopter contract does not require); a new outcome log written at failure time (rejected: one more write that a crash can lose, when the run records already hold the facts).

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

Agent decision (2026-11-13, yolo): `runState` returns a new state `crashed` (not a flag beside `exited`), and the drain and plan selection treat it as over through `runOver`. Why: the criterion asks `orbit dispatch status` to show `crashed` instead of `exited` with a null code, and one state name keeps the text and `--json` forms the same. Alternatives: keep `exited` and add a `crashed: true` field (rejected: every reader that prints the state would still say exited); classify only in the lane reader and leave status alone (rejected: the criterion names the status command).

Agent decision (2026-11-13, yolo): the tab wrapper records an exit only for an interactive launch in a task worktree of an adopted repository, and the session only when the command line names it (`--session-id`, `--resume`). Why: the reader joins a record to a task, so a session with no task has nothing to join, and the wrapper cannot see a session id the tool chose itself. Alternatives: record every launch with a null task (rejected: a file per `claude` run in any folder, read by nothing); look the session up in the tool's own store at exit (rejected: a second, tool-specific read in the exit path, which must stay short).

Agent decision (2026-11-13, yolo): an exit 0 whose worktree facts the caller did not supply is `unknown`, not `ended`. Why: `ended` would claim a clean, pushed branch nobody looked at, and the repository's rule is that unknown is never free. Alternatives: `ended` with null counts (rejected: reads as fine); `unlanded` (rejected: claims work that may not exist).

Agent decision (2026-11-13, yolo): the reader walks the run folders itself and calls `runState`, instead of `listRuns`. Why: `listRuns` throws when a folder vanishes mid-read, hides an unreadable run.json as a run with no task, and opens every folder; the criteria ask for `unknown` with a reason and a bounded scan. Alternatives: change `listRuns` to report these (rejected: the drain and status read its rows and want neither change); wrap `listRuns` in a try (rejected: one vanished folder would lose every verdict).

Found work: EN-MWEWJOU7RHMJ (a background Claude dispatch and a Beam (Mirror) tab dispatch leave nothing the reader opens).
