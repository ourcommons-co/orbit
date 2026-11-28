---
id: EN-MW3FCCLJ9KX4
title: Start the project-map refresh and Einstein's replay when a drain ends
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When a drain's loop ends with `ended_by` other than `signal`, ops/drain.mjs starts the scheduled project-map refresh in the background through the logic of `refreshAfterProgram` (ops/design_map_refresh.mjs, generalised so it names a drain), only when the refresh schedule is on, logging to `<state>/project-map/drain-end.log` and never holding the end up. A signal does not start it, since a signal is the restart path. tests/drain.test.mjs asserts schedule on, schedule off and signal with an injected spawn; `programEnded` keeps working for programs still recorded."
    check:
      command: "node --test tests/drain.test.mjs tests/program-runtime.test.mjs && grep -q 'drain-end.log' ops/design_map_refresh.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md and docs/DRAIN.md describe the drain-end start and its log. EN-MW1E5UMS3FSL's AC3, its \"Tests that prove it\" and its title start the replay from this same drain-end hook, keeping its schedule gate, unless that task has already landed, in which case this task adds the replay to the hook. CHANGELOG.md under [Unreleased] says what the next `orbit update` adds and that `orbit design-map refresh --class project schedule off` opts out."
    check:
      command: "grep -q 'drain-end' docs/DESIGN-MAP.md && grep -qi 'drain.*end\\|end of a drain' backlog/en-mw1e5ums3fsl.md && grep -q 'drain-end\\|drain ends' CHANGELOG.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.386077, session: 6edc47a4-00f3-4f5c-b99e-d9b7b0be7766, usage: { input: 34, cache_creation: 143983, cache_read: 2364483, output: 38059 }, context_pct: 17.4 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: this is the drain-end trigger follow-up for EN-MW1E5UMS3FSL and project-map refresh; keep the schedule gate and legacy compatibility.

`programEnded` (chain/program-runtime.mjs) starts the project map's scheduled refresh, and EN-MW1E5UMS3FSL plans to start Einstein's falsifier replay there too. With programs retired (docs/research/drain-vs-program.md, Decision), neither would fire: "a re-read left as a passive instruction never fires", as EN-MW1E5UMS3FSL records. A drain's end is the equivalent moment, when a set of tasks has landed.

Operator decision (2026-11-05): programs retire now, without the matched comparison, waiving the two retirement-bar events that have not happened in a real drain (a member blocked on an out-of-scope dependency, and a fold-in).

Tests that prove it: tests/drain.test.mjs, tests/program-runtime.test.mjs and the existing refreshAfterProgram tests.

## Agent decisions

- Agent decision (2026-11-06, yolo): the `initiative-missing` end starts the refresh too. Why: the criterion says every `ended_by` but `signal`, the loop logs that end with `ended_by`, and the tasks that landed before it are history the map lacks. Alternatives: start it only where a report is written (rejected: a rule the criterion does not state, and it silently skips landed work); treat it as a refusal like a failed start (rejected: the loop ran, it is an end and not a refusal to begin).
- Agent decision (2026-11-06, yolo): the tests inject the spawn through `main(argv, env, deps)` and a fixture script that runs the real loop as a child process. Why: it proves the loop calls the hook at each end, without a real refresh ever running. Alternatives: export `drainEnded` and call it directly (rejected: it would pass with the call removed from the loop); an environment variable that disables the spawn (rejected: a test knob in the production path, and the argv would go unchecked).
- Agent decision (2026-11-06, yolo): EN-MW1E5UMS3FSL has not landed, so its title, AC3, AC4, body and tests move to the drain-end hook and its older decisions stay as recorded, with one dated line saying what moved. Why: AC2 asks for this and the older decisions still give the reasoning. Alternatives: add the replay here (rejected: AC2 reserves that for a task that has landed); rewrite the older decisions (rejected: they are the record of what was decided then).
