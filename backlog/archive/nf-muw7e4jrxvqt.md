---
id: NF-MUW7E4JRXVQT
title: "Add the health playbook: bounded automatic responses to run-environment faults"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [AR-MUW7E24G3OEG]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      chain/playbook.mjs exports a pure `respond(situation, history)` over the table of docs/PROGRAM.md section
      10, one row per situation as the codes stand. `situation` is `{ code, detail, until, run_id, stage, lane,
      first_unit }`; `history` is the episode's `health` events, the episode being `(stage, lane, first_unit,
      code)`, whatever run they were logged for, so a retry that starts a new run never resets a cap; a response is
      taken once per ending (the brief logs the `health` event and `next` no longer returns it for that ending),
      `continue` and `plan-complete` are not responses and log nothing, a `route` carries `skip: true` where the
      unit is skipped and `hold: true` where the lane is held, and a guard's refusal recognised in `detail` takes
      precedence over the `launch-failed` row it arrives under. The
      codes: every pre-flight block and warn code of chain/ready.mjs and chain/headroom.mjs (plan-invalid,
      plan-not-landed, fetch-failed, base-red, base-pending, main-dirty, main-not-base, authorisation-missing,
      dry-run-failed, open-prs-unknown, open-prs-incomplete, in-plan-dependency, stale-rows, dirty-worktrees,
      live-run, the adapter's `<kind>-lock` warnings, and the headroom-* codes), the start-time blocks of
      chain/start.mjs (`syncMain`'s main-dirty, main-not-base and main-diverged, and yolo-limits), every standard
      stop code (`ORBIT_STOP_CODES` in chain/plan-check.mjs, `usage-limit` included), the gate's `stop-file:
      program`, `budget: program` and `wall-clock: program` details, the installed-copy-behind warning, a guard's
      refusal, and a launcher refusing a worktree another session holds (plugin/lib/worktree-owner.mjs), which is a
      `launch-failed` row. The response is one value of the union docs/PROGRAM.md sections 4.1, 5 and 13 share:
      `retry` with `until` and a cap (for instance base-pending and fetch-failed: wait and retry the start up to
      three times with backoff; base-red: wait for the base's CI up to a set time, then retry once; launch-failed,
      hang and test-failure: retry the run once from `first_unit`; a held worktree: retry once, since the
      supervisor's `orbit wt clean` already ran at the run's end, and the playbook itself removes nothing),
      `park` (usage-limit: nothing launches until the reset the HOLD file names, the member runs' gates stop their
      agents at the next unit boundary, the waiter wakes the program, the next stage runs one lane), `refresh`
      (stale-rows, and an `external` stop whose detail says the task landed elsewhere: refresh and continue the
      stage, since that is not a fault; when the project has `commands.refresh`, else `report`), `report` (the
      warn codes, installed-copy-behind, `operator`: a `health` line in the program log, nothing else), `replan`
      (plan-invalid and yolo-limits: the program's own plan is at fault), `continue` (stop-file, unit-cap,
      wall-clock, recovery-complete, the gate's program stops: not faults; plan-complete: the lane is done), or
      `route` as an ops question (EN-MUW7DON3DVAS) with the exact fix from the pre-flight's or `syncMain`'s own
      message (main-dirty, main-not-base, main-diverged, authorisation-missing, dry-run-failed, open-prs-unknown
      after its retries, second-crash, other `external` stops, oom, no-handover, a guard's refusal, and any
      `retry` whose cap `history` shows is spent; test-failure after its retry and `budget` route and skip the unit;
      coordinator-refused routes as product and skips the unit). The headroom codes are admission's, not the
      playbook's. It never returns an action that writes to the main checkout, removes a worktree, kills a process
      or runs `orbit update`. A situation not in the table returns `route` with `playbook-unknown`.
      tests/playbook.test.mjs covers every row, the cap keyed across replacement runs, and the cap exhaustion.
    check: { command: node --test tests/playbook.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      `program next` consults the playbook (docs/PROGRAM.md section 5, row 8): a `start` that was refused
      (recorded by `orbit chain start --program` as a `start-refused` event) and a `run-ended` with a fault reason
      become `retry` (with `until`; the lane is startable at that time and settlement's waiter covers it),
      `refresh`, `report`, `route` or `replan` actions carrying the code, the episode and the count, which the
      brief records as `health` events (with `stage`, `lane` and `first_unit`) so the cap holds across boundary
      sessions and replacement runs and the response is taken once; a `route` is executed by the brief as a routed
      ops task on the affected plan's tasks, with a `unit-skipped` event where the table skips the unit and a `held`
      event (scope `lane`) where it ends the lane, and the lane continues, skips or is held as the table says.
      tests/program.test.mjs drives a refused start through retry to route, a second-crash to route and `held`, a
      test-failure through its retry to a skipped unit, a retry whose cap was spent by an earlier run, a guard's
      refusal routed without a retry, and a response taken once with the lane startable after it.
    check: { command: node --test tests/program.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/PROGRAM.md's "Health playbook" section is the table (situation, response, cap, what the operator sees),
      says that every new block a program meets becomes a playbook candidate (the brief logs `playbook-unknown` and
      routes it as ops), and that the target is zero ops escalations that a bounded automatic response could have
      cleared; chain/briefs/PROGRAM.md's health section (NF-MUW7E2Q7RX8Y) points at the table rather than restating
      it.
    check: { command: "grep -q 'Health playbook' docs/PROGRAM.md && grep -q 'playbook-unknown' docs/PROGRAM.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

The operator's escalation rule: as few dev-ops items raised to the operator as possible. Flow and tooling faults
are fixed at code level so they are not thrown, or the program has a playbook for them; what reaches the operator
is product. Orbit's three runs so far ended for health reasons, not planning ones (a red base, a main checkout off
its branch, a launch that failed), and the pre-flight already names every such fault with a code. The playbook is
a table from those codes to bounded responses, in code, so a boundary session never improvises a recovery and a
retry storm cannot happen (bounded retries with backoff, then route as ops-blocked, as the brainstorm note asks).

Two rules shape the table. First, the playbook never touches the main checkout, a worktree or a process: those
are the operator's recovery steps (AGENTS.md "When something goes wrong") and the supervisor's crash path, and a
program that did them would be the blast radius the note warns about. For those faults the playbook routes an ops
task that quotes the pre-flight's own fix line, so the operator clears it in one command when convenient and the
other lanes carry on. Second, a cap is kept in the program log, not in a session's memory, so it survives a
boundary session ending.

Flaky CI: retry only what is known to be flaky (the research's rule from Google's testing blog); a red base is
waited out and retried once, never looped. Stale rows: run the project's REFRESH when it has one (NF-MUW3YPSJPFTT
gives the built-in backlog a generic one); the pre-flight only warns on them today.


Agent decision (2026-10-07, yolo): Keep the playbook free of clock and config reads: the caller supplies its
observation time in `until` (HOLD's reset for usage-limit) and a `can_refresh` capability. Why: identical inputs
produce identical responses and tests never read the operator's state. Alternatives: read clock/config inside
the policy, or move all deadlines and refresh selection outside it.

Agent decision (2026-10-07, yolo): Use 2, 4, 8 minutes for pending-base backoff and 2 minutes for the single hang
or test-failure retry; retain the other section 10 caps. Why: bounded retries need explicit waits, and the task
asks for pending-base backoff. Alternatives: constant pending waits or immediate crash retries.

Agent decision (2026-10-07, yolo): Add the health portion of the program brief and durable member-start refusal
logging here. Why: NF-MUW7E2Q7RX8Y is still pending, but this task needs the health contract and its real caller.
The broader boundary-session launcher, gates, settlement and waiter stay with that task; the reducer supplies
`next_wake`. Alternatives: block this independent task on the entire boundary workflow or absorb that task.
