---
id: T-MVG3L1VVIZOK
title: Stop the load-history lock leaking when a writer is killed, expose failed appends, and document abandoned-lock recovery
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When recording a load reading fails, orbit load check --json reports an explicit failed history-recording status and its diagnostic, while retaining the actual machine-capacity verdict. A controlled record failure and a busy scratch history lock reproduce the missing JSON evidence before the fix and pass after it; a successful append reports success and writes the sample once. No possibly live writer's lock is stolen."
    check:
      command: "node --test tests/ops-load.test.mjs tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "The load documentation explains the reported history-recording status, how to inspect an apparently abandoned lock and obtain operator-authorised recovery, and that an empty or old directory alone is not proof that no writer is live."
    check:
      command: "node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: regression-test
    text: "The lock no longer leaks when a load writer is terminated. `appendSample` (ops/load_forecast.mjs) holds `<history>.lock` only for the append of one line; pruning and rewriting the history file happen outside the per-sample lock (a separate, rate-limited prune under the same lock, or a size check that prunes at most once per interval), so a sample no longer parses the whole file while holding the lock. A `node ops/load.mjs --pane` render or `orbit load check` that receives SIGTERM, SIGINT or SIGHUP while holding the lock releases it before exiting. A regression terminates a writer with SIGTERM inside the locked section and finds no lock left (red before), and an append to a large scratch history holds the lock for less than 100 ms."
    check:
      command: "node --test tests/ops-load.test.mjs tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found during T-MV46V1SL0M3S, program mint slot 3. Multiple installed
`orbit load check --json` calls exited 0 with fit readings while stderr said
`load history: state lock busy: <cache>/load-history.jsonl.lock; inspect the writer
before removing an abandoned lock`. The directory was empty and dated 2026-10-19;
that inspection does not prove that a writer is dead, and no lock was removed.

ops/load.mjs:497 catches a failed append and adds it to local.errors. The check
JSON at :512 omits those errors, so a caller reading JSON cannot know its sample
never entered history. The program requires pre/post-suite samples as evidence,
and a fit result alone does not establish that record. Repairing a machine's
cache is separate from changing Orbit's source; do not mutate the operator's
real cache as part of the implementation tests.

Tests that prove it: inject a throwing record dependency into load.main, then
exercise appendSample against a held scratch lock; assert the reported recording
failure and stderr diagnostic without turning a capacity fit into a refusal.
Use a successful scratch append as the positive control, and retain the shared
state primitive's refusal to steal a possibly live lock. Verify the documentation
by reading it alongside the CLI's observable output.

## Recurrence and a likely cause (2026-10-20, managing session)

The lock leaked twice on 2026-10-20: the directory found by unit 2 (dated 2026-10-19 16:08 local, removed at
03:29 UTC after checking no load writer was alive), and again at 05:53:15 UTC, which stopped unit 8 of program
2026-10-20-1 and held the program (removed at 06:09 UTC, again with no `ops/load.mjs` process alive; a sample then
appended at once). Both times the lock's mtime equals the history file's last write, so a writer died inside
`appendSample`. A likely mechanism, not yet reproduced: the Ops menu's LOAD preview runs
`node ops/load.mjs --pane` as an fzf preview command (ops/ops_menu.zsh:183), and fzf terminates a running preview
when the selection or the pane refreshes. `load.mjs` handles signals only on the slot path, so a terminated render
exits without running `withLock`'s `finally`, and the `mkdir` lock stays. The window is wide because each append
reads, parses, re-serialises and compares the whole history file (about 30 MB at 2026-10-20) under the lock before
appending one line. A fix that removes the cause rather than reporting it: keep the locked section to the single
append (prune on a separate, rare path), and release the lock on SIGTERM/SIGINT/SIGHUP in the render path.

Agent decision (2026-10-20, yolo): expose recording failures separately from the load-capacity verdict and document operator recovery. Why: it preserves current scheduling semantics and makes missing measurement evidence explicit. Alternatives: silently treat fit as a successful append (rejected: the observed lock disproves it); automatically remove an old empty lock (rejected: age and emptiness do not prove a writer is dead).

Agent decision (2026-10-20, yolo): widen this task with AC4 to remove the leak's cause, not only report it. Why: the lock leaked twice in two days and stopped units 2 and 8 of program 2026-10-20-1; reporting a failed append leaves every later program exposed. Alternatives: a separate task for the cause (rejected: the same code path and tests, and the report-only fix would land alone first); auto-remove an old empty lock (rejected: the shared primitive must never steal a possibly live lock).

## Cause (2026-10-20, execution)

Hypothesis: the lock stays when a load writer is ended by a default-disposition signal inside `appendSample`'s
locked section, and that section is wide. Confirmed by: (1) R4 in tests/load-forecast.test.mjs, run against the
parent commit 7850e00 (`node --test --test-name-pattern='^R[1-5]:' tests/load-forecast.test.mjs`): a `check`
writer signalled with SIGTERM, SIGINT or SIGHUP inside its locked section died by the signal and left
`load-history.jsonl.lock` behind (`existsSync(lock)` true), because `ops/load.mjs` installed signal listeners only on
the slot path, so `withLock`'s `finally` never ran; (2) one parent-commit `appendSample` over a 30 MB scratch history
took 120 ms on an idle machine, all of it under the lock (read, parse, re-serialise and compare the whole file,
then append), and longer under load. R1 to R3 were also red on the parent: the check JSON had no `history` field.
Refuted alternative: a hung live writer; both removals found no `ops/load.mjs` process alive.

Fix: `appendSample` holds the lock only for one `appendFileSync`; `pruneHistory` reads and filters outside the lock
and runs only once the oldest line is a day past retention (about once a day), taking the lock only to add lines
appended since its read and swap the file in (an inode or size change means another pruner won, and it stands).
`main` installs SIGINT/SIGTERM/SIGHUP listeners on the check and pane paths: a signal waits for the synchronous
append to return (so the lock is released) and then exits with 128 + n after one event-loop turn. R5 measures the
locked section on a 30 MB scratch history (under 100 ms; one lock acquisition). The check JSON reports
`history: { status: recorded | failed, error? }` beside the unchanged verdict. Not reproduced: which signal fzf
sends a preview it ends. If it is SIGKILL, no listener runs and the narrowed lock window is what protects it.

Agent decision (2026-10-20, yolo): rate-limit pruning by the oldest line's age (a day past retention) instead of stored state. Why: it needs no extra cache file and prunes at most about once a day by construction. Alternatives: a prune-timestamp marker file (rejected: another cache file to keep consistent, and a stale marker would silently stop pruning); prune only from `orbit load check`, never from a pane render (rejected: a machine running only the pane would grow history without bound).
Agent decision (2026-10-20, yolo): install the signal listeners once per process on the check and pane paths and exit with 128 + n after one event-loop turn. Why: a listener makes the signal wait for the synchronous locked append, and the extra turn lets a signal queued during it still end the process with its code. Alternatives: remove the listeners when main returns (rejected: Node drops a signal queued during the append once its last listener goes, so an ended render exits 0 as if it ran on); install them only in the CLI entry block (rejected: the regression must hold a writer inside its locked section, which only main's injected record allows).
Agent decision (2026-10-20, yolo): report recording as `history: { status, error? }` in the check JSON, with `recorded` plus an error when the append succeeded but the prune after it failed. Why: a caller tells "no sample" from "sample in, maintenance failed", and the verdict and exit code stay the machine's. Alternatives: a boolean `recorded` (rejected: it carries no diagnostic); exit non-zero on a failed recording (rejected: it turns a capacity fit into a refusal, which AC1 forbids).

Found work: BF-MVGK7CXMIM66 (the same signal gap in `ops/activity.mjs` and `ops/backlog_cli.mjs` lock writers).
