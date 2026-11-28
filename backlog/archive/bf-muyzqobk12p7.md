---
id: BF-MUYZQOBK12P7
title: Show why a program is waiting in Program status and the PROGRAMS row
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: ops-view
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "browserDetail (ops/program_watch.mjs) prints a `Waiting on:` line built from the status query: the latest admission hold's codes with their readings (for example `headroom-memory · memory pressure warn`), a held program worktree (`state.worktree_wait`: holder session, pid, how long held, rechecks n/8, parked), the waiter's next wake, and the hold's recheck count against the eight-recheck limit. When the latest admission for the next stage was a hold, the `Next:` line reads like `start (held: headroom-memory, rechecks 1/8)`, not a bare `start`. Named tests in tests/ops-program-watch.test.mjs cover a memory hold, a held worktree, and a program with nothing held (no `Waiting on:` line); each fails on the code before the change."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "The PROGRAMS row and its header count a program that is initialised but has no live run and is not terminal, e.g. `PROGRAMS · 1 waiting to start (memory)`, so the main menu no longer looks as if nothing was planned. The count and its reason come from a pure function in an ops/ module, tested over fixture program directories."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "A boundary deferred because the program worktree is held is written to the program log once when it starts and once when it changes (holder, parked), as a schema-checked event in chain/program-events.mjs, not on every 15-second recheck; a repeated identical admission hold is not re-logged on every recheck either. Tested in tests/program.test.mjs."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's PROGRAMS section describes the `Waiting on:` line and the waiting-to-start count, and its \"Behaviour the tests pin\" list names the new tests."
    check:
      command: "grep -q 'Waiting on:' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1 in a project repository (log.jsonl and program.json). For about two hours,
Ops → PROGRAMS → Program status showed only `Next: start · stage tooling`. The real reasons were memory pressure
(`codes: ["headroom-memory"]` on admission holds) and the program worktree being held by the still-open planning
tab. The main menu showed no program at all, so it looked as though nothing had been planned.

Cause: `browserDetail` prints `decision.action` from `queryProgram`. Status is read-only, so its decision is the
ideal next step (`start`), not what last happened. The hold reason is in `last_event.codes` and further down the
JSON dump, and `worktree_wait` (added by BF-MUYWRCBO3U2R) is only in the JSON. ops/ops_menu.zsh counts only live
chain runs and runs that need you on the PROGRAMS row, so a program with no run yet doesn't appear.

The report's bug 1 (a held planning worktree blocking boundaries indefinitely) was fixed by BF-MUYWRCBO3U2R: there is
now a separate `program-<id>-boundary` worktree, `program settle` releases the planner, and rechecks are capped at
eight. The one part still missing is a logged event for the deferral, which is AC3 here. The program also logged
183 near-identical admission lines (142 KB) while it waited. The cap bounds that now, but AC3 stops identical
re-logging altogether.

Agent decision (2026-10-08, yolo): Keep the latest admission observation and recheck count in program state,
while logging hold transitions and changed blocking readings. Why: status must retain current progress without
repeating whole telemetry snapshots, and unrelated sensor changes must not repeat a memory hold. Alternatives:
log every recheck, or lose the counter when deduplicating.

Agent decision (2026-10-08, yolo): Put the waiting count in the PROGRAMS pane header and menu row, preserving
the main menu header's checkout and last-action contract. Count nonterminal programs with no occupied member
run, including those between runs. Why: planned work remains visible before a run exists without counting a
starting attempt twice. Alternatives: count only programs that have never run, or change the main menu header.

Validation (2026-10-08): AC1/AC2 passed all 12 program-view tests; AC3 passed all 195 program tests;
AC4's documentation check passed. AC5 was verified by the complete macOS CI suite in run 37734930030,
with zsh syntax and repository static-safety checks passing locally too. The loaded local full-suite runs
exceeded the unrelated backlog map timing budget; follow-up BF-MUZ4F546U445 records isolating that benchmark.
The stale needs-you count regression found by the broader suite was fixed and its focused check passed.
