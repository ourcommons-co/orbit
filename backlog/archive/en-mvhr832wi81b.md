---
id: EN-MVHR832WI81B
title: "Program status carries the legibility facts: per-lane state and what it waits on, the last decision and its reason, what surfaced for help, and what is gone when nothing will move the program"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`programStatus` (chain/program.mjs) returns `last_decision` (the latest decision-bearing log entry among boundary-ended, health, held, released, replan, admission, start-refused, run-started, unit-accepted, unit-skipped, intake-decision, forecast and program-stop, with its event, ts and the reason, code, response or detail it carries; null for an empty log) and `surfaced` (a list, each with `kind`, `since`, `why` and `clears`: open `held` events with their `wake --release` command, tasks the program's units routed with the backlog's route class and detail, a `question-timeout` with no decision naming it, a `health` whose code is `playbook-unknown`, and `found-held`; empty when nothing is open). A test over fixture programs proves each kind appears once and disappears when resolved, and that `status` writes nothing."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Each lane in `programStatus` carries `state` (one of running, startable, retry, held, frozen, pending, done, computed from the lane facts `evaluateProgram` already returns: live, starting, retry, holds, freezes, pending, startable, first_unit), `waits_on` (the retry's until and code, the holds' reasons, the freezes' reasons, the pending PRs) and `engine` (the plan snapshot's provider and model, with its reason when the snapshot carries one). When the program is not terminal, not stopping, has no live run, no live waiter and no live boundary, the status carries `gone` ({ what: waiter|boundary|none, pid, registered_at, generation or lease } and `cause`: the latest event after the registration carrying a reason, code or detail, else null). A test proves the lane words for each fixture lane and the three `gone` shapes, including `cause: null` for a cleared waiter with nothing logged after it (BF-MVGHVB6CKJTP's case)."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md section 13's `orbit chain program status` row names `last_decision`, `surfaced`, the per-lane `state`, `waits_on` and `engine`, and `gone`, and says `status` still writes nothing; docs/research/orchestrator-legibility.md's Status surface section is cited as their origin."
    check:
      command: grep -q 'last_decision' docs/PROGRAM.md && grep -q 'surfaced' docs/PROGRAM.md && grep -q 'orchestrator-legibility.md' docs/PROGRAM.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-legibility-0-1, unit: 3, model: "claude-opus-5-5[1m]", harness: claude, pr: 566, cost_usd: 3.59, cycle_minutes: 21, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Follow-on from RS-MVHOHVEIEM87 (docs/research/orchestrator-legibility.md, "Status surface" and "Recommendation"
item 1). The status query (`programStatus`, chain/program.mjs) returns the ideal next step and its reason,
`holds`, `admission_holds`, `interventions`, `waiter`, `boundary` and `last_event`, but not what the program last
decided (next's answer is not an event, so the last recorded decision has to be reconstructed from `log.jsonl` by
hand), not what has surfaced for the operator (holds are in the program log, routed tasks in the backlog, a
question-timeout in a run log, a `playbook-unknown` health line in the program log: four places), not a per-lane
state word (the lane facts are computed and returned raw), and nothing about which waiter or boundary is gone when
nothing will move the program. The PROGRAMS view (EN-MVHR837F612R) is pure over this query, so the facts belong
here first: `status` stays a read, the view stays a renderer, and both are tested over fixtures.

Everything is derived from the log and `program.json`: no new event, no new writer, no schema change. The
decision-bearing event set and the `surfaced` kinds are the note's lists; `gone.cause` is the honest half of
BF-MVGHVB6CKJTP (that bugfix makes a thrown wake log something; until it lands, `cause` is null for that case and
the view says so).

## Tests that prove it

- tests/program.test.mjs over the fixture programs: `last_decision` follows each appended decision-bearing event
  and ignores others; `surfaced` gains and loses each kind (a `held` then `released`; a routed task; a question past
  its deadline then a `decision`; a `playbook-unknown` health; a `found-held`); lane `state` words for a live,
  startable, retrying, held, frozen, pending and done lane; `gone` for a cleared waiter, a dead waiter pid, and a dead
  boundary lease, with and without a cause event after the registration.
- `status` writes nothing: the fixture tree's digest before and after.

## Agent decisions

- Agent decision (2026-10-22, yolo): a lane's `state` takes the first that applies of running (live or starting), pending, done (no open unit), frozen, held, retry (a timed retry, or an ending whose playbook response is not yet recorded), startable. Why: every lane gets exactly one of the seven words from the facts `laneState` already returns, and an untaken response is code's next move, like a retry. Alternatives: an eighth word for an untaken response (rejected: the criterion fixes the seven words); call it held (rejected: held means only the operator moves it).
- Agent decision (2026-10-22, yolo): `gone.registered_at` is the boundary's `since` (else its `boundary-launched`), a waiter's setting entry (the latest entry whose `next_wake` is its `at`), and for none the last `boundary-ended`; `cause` is the latest entry after it carrying a reason, code or detail. Why: `program.json` records no registration time for a waiter, so the log entry that set it is the honest anchor, and a cleared waiter's last moment of care is the boundary's end (BF-MVGHVB6CKJTP's case gives `cause: null`). Alternatives: the waiter's wake time as `registered_at` (rejected: it is when it would act, not when it was set; kept as `wake_at`); search the whole log for a cause (rejected: an old hold would read as today's cause).
- Agent decision (2026-10-22, yolo): `surfaced` takes held discoveries from `programIntake`'s found-held category, and a `playbook-unknown` health stays open until a later health or `run-started` on its lane or its stage's `stage-end`. Why: the Intake report and the status then agree on what is still held, and the lane moving on is the only logged sign the unknown code was handled. Alternatives: every `found-held` item ever logged (rejected: it would never clear); clear on any later program event (rejected: unrelated events would hide it).
