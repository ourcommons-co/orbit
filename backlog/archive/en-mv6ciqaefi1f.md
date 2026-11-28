---
id: EN-MV6CIQAEFI1F
title: An intervention event the operator logs in one command, counted in program status
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit chain program intervene <program> --detail '<what the operator did>' [--run <run-id>] [--unit <n>]` appends an `intervention` event to the program log with `by: operator`, `detail`, and the run and unit when given, refusing an empty detail; `program status` reports the count of interventions recorded and lists each with its time and detail, and a program whose log has none reports zero recorded, not unknown. A test drives the command and the reducer over a fixture program and asserts the event and the status line; old logs without the event still fold."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The Ops PROGRAMS pane shows the interventions count beside the program's metrics when the count is above zero. A test renders the pane over a fixture log with two interventions and asserts the line."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md's event contract (section 4.1) lists `intervention` with its fields, and section 11's metrics name operator interventions as a count the status reports."
    check:
      command: "grep -q 'intervention' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-15-1-accept-widen-0-1, unit: 4, model: gpt-6.1-sol, pr: 379, cycle_minutes: 33, ci_attempts: 1, first_pass: true }
---

No event records an operator intervention, so operator effort, the one cost the delivery baseline could not
measure, is invisible (docs/research/delivery-evaluation-baseline.md:70 names two interventions visible only by
inference, and :272 asks for "an `intervention` event the operator can log in one command"). The program layer's
own rule is that every effect has a stable identity and the log is the record (docs/PROGRAM.md, "Everything that
must hold without a model holds in code"), and docs/research/acceptance-evidence.md:163 notes that an extension event
validates today with no schema change, since unknown events promise only the common fields.

## What to do

- A `program intervene` subcommand in chain/program.mjs that appends `intervention` through the same append path
  as the other program events, with the event added to chain/program-events.mjs's contract (`by: enum(operator)`,
  `detail: string`, optional `run_id`, `unit`).
- The reducer in chain/program-model.mjs counts interventions into the metrics; `program status` prints the count
  and the list; ops/program_watch.mjs shows the count when above zero.
- Tests as AC1 and AC2 over the existing program fixtures (tests/helpers/program-fixture.mjs).
- docs/PROGRAM.md sections 4.1 and 11.

## Decisions

- Agent decision (2026-10-13, yolo): a program-log event logged by a command, not a field the boundary infers. Why: an intervention is the operator's act and only the operator knows it happened; the baseline report asked for one command. Alternatives: infer interventions from merges and pushes not made by a unit (rejected: inference, and it misses holds and restarts); a run-log event (rejected: an intervention is on the program, and a run may be gone).
- Agent decision (2026-10-13, yolo): a log with no `intervention` events reports zero recorded. Why: the event is written only by the operator, so its absence is a count of zero records, which the status says in those words so an old log reads correctly. Alternatives: unknown when the log predates the event (rejected: nothing in the log dates the schema, and "zero recorded" is already exact); a schema version marker on the program log (rejected: a migration for one count, and old logs would still need the same reading).

- Agent decision (2026-10-16, yolo): expose the count as `interventions_recorded` and preserve the events in the existing JSON status; attribute stage counts only through a supplied member run. Why: this says exactly what old logs prove and uses existing run-to-stage evidence. Alternatives: change status to prose (rejected: existing callers parse its JSON); assign unscoped actions to the current stage (rejected: the operator may be acting on the whole program).

## Related

- RS-MV6CIPWHJBYB (TODO): the delivery baseline, which lists interventions as unmeasured.
- docs/research/delivery-evaluation-baseline.md:70 and :272; docs/research/acceptance-evidence.md:163.
