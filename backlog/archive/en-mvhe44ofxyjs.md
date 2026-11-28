---
id: EN-MVHE44OFXYJS
title: "One supervisor command from handover-ready to agent-launched: the launch of a member run's successor performs the program boundary for the ended unit itself"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "For a member run (`run.json.program`), `orbit chain launch <run> <unit>` runs the program boundary for the unit whose `handover-ready` named this one as `next_unit` (the same `orbit chain program boundary <run> --unit <ended>` the supervisor brief had it run first) before its preflight, so the program log's `unit-accepted` (or `boundary-pending`, when the boundary needs a session) precedes `agent-launched` with no supervisor turn between them; a standalone run and a recovery launch are unchanged, and a launch never starts while the ended agent's pid is alive (`next` still answers `wait` until it is gone: one agent in flight). The dry program run (`orbit chain program supervise --dry-run`) shows the order for every successor, and a case in tests/run.test.mjs over the dry fixture asserts it: for each `handover-ready` with a successor, the program log's acceptance event for the ended unit is earlier than the successor's `agent-launched`, and the supervisor stub makes no separate boundary call. A boundary that refuses or throws fails the launch with its message, as a preflight failure does, so the supervisor ends with `launch-failed` and the reason."
    check:
      command: node --test tests/run.test.mjs tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "chain/briefs/SUPERVISOR.md's `launch` step says the member boundary for the ended unit is part of the launch, so the supervisor runs `orbit chain launch` at once on `launch`, and runs `orbit chain program boundary $RUN --unit <n>` itself only when a launch fails before its boundary or on an Orbit whose launch does not perform it (the printed `boundary=` key says which); its end step (section 3) keeps `orbit chain program boundary $RUN` after `supervisor-stop`. docs/BATCH.md's launch description and docs/PROGRAM.md's `orbit chain program boundary` row say the same, and tests/batch-briefs.test.mjs pins the supervisor brief's new wording."
    check:
      command: grep -q 'part of the launch' chain/briefs/SUPERVISOR.md && grep -q 'part of the launch' docs/BATCH.md && grep -q 'part of the launch' docs/PROGRAM.md && node --test tests/batch-briefs.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-1-turnaround-0-2, unit: 5, model: gpt-6.1-sol, pr: 504, cycle_minutes: 34, ci_attempts: 2, first_pass: false }
---

Minted by RS-MVHCE7UMTBQU as unit 5, the last, of the unit-turnaround program (batches/2026-10-21-1/PROGRAM.md):
the chain-code part of the task's candidate 4, launching the successor sooner.

**What waits on what**, from chain/run.mjs, chain/program-runtime.mjs, chain/codex-agent.mjs and
chain/briefs/SUPERVISOR.md, read against program 2026-10-20-2's log (the sub-marks in EN-MVHE446NTQ2U):

1. The agent logs `unit-end`, writes the handover, logs `handover-ready` and exits (10 to 44 s: the agent's turns,
   CH-MVHE44B5PLFQ's part).
2. The Codex monitor reads the rollout's usage after the process closes and logs `agent-usage` (7 to 12 s).
3. `orbit chain run next --wait` polls every 5 s (`WAIT_POLL_MS`) and answers `launch` only once the pid is gone
   (`decide`: a live pid is `wait`, even after `handover-ready`). That rule stays: the task says no two agents in
   flight, and the program's accounting settles the agent at its exit.
4. The supervisor, a model session, takes a turn to run `orbit chain program boundary $RUN --unit n`: three
   GitHub reads (`gh pr view`, `gh pr diff`, `gh run list`) and the program log's `unit-accepted` (7 to 11 s after
   `agent-usage`).
5. The supervisor takes another turn to run `orbit chain launch`: preflight, the fetch and fast-forward of the main
   checkout, the Codex start and its thread id, then `agent-launched` (12 to 15 s after `unit-accepted`).

Steps 4 and 5 are two supervisor turns where one would do: the launch can run the boundary first, in code, and the
supervisor acts once on `launch`. That removes one model turn (about 10 s) and the chance of the supervisor
mis-ordering the two. Step 2 and step 3's poll are measured by EN-MVHE446NTQ2U's sub-marks and left alone here;
if the reading shows the monitor's usage read is the larger part, that is a later task.

**What changes.** chain/run.mjs (the `launch` command, or `launch-agent.sh`'s preflight, whichever keeps the
launch lock and the `agent-launched` contract; the agent decides and says why) and the supervisor brief, with the
docs that describe the launch. The boundary call's result is printed with the launch's `pid=... session=...` line
as `boundary=<accepted|pending|skipped>`. Backward compatible: a supervisor on the old brief that still runs the
boundary first gets a no-op second call, as `program boundary` already is for an accepted unit.

**Reach.** Chain code runs from the installed copy, which `orbit update` refreshes only at an idle point, never
under a live program: this unit lands during the stage and is observed by the next program, after the operator's
`orbit update`. The supervisor brief is read by `orbit chain start` when a run starts, so it too reaches the next
run, not this one. It is the program's last unit for that reason.

## Tests that prove it

- tests/run.test.mjs: over the dry program fixture, every successor's `agent-launched` follows the program log's
  acceptance event (or `boundary-pending`) for the unit that handed over to it, and the dry supervisor made no
  separate boundary call; a boundary that throws fails the launch with its message and leaves no `agent-launched`.
- tests/program.test.mjs: the dry run of a two-unit program still ends `program-complete` with one
  `unit-accepted` per unit.
- tests/batch-briefs.test.mjs: the supervisor brief's `launch` step names the boundary as part of the launch and
  keeps section 3's end-of-run boundary call.
