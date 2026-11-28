---
id: T-MVIS4RQR05C7
title: "Show a completion view for an ended program: run stats, tasks closed, routed to the operator, faults and fixes"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "ops/program_watch.mjs exports a pure `completionDetail(status, { entries, runs, records, width })` that, for a program with `status.terminal` set, returns the completion view's lines in this order: (1) a headline with the terminal reason, the first and last event times and the wall-clock duration; (2) a Routed to you section listing every task routed to the operator (each `unit-end.routed` task and each surfaced item), with its id, title, route class and detail, and the command that clears it, or `Routed to you: nothing`; (3) a Run stats section with stages ended, member runs, units accepted, skipped and superseded, pull requests merged, boundary sessions, total cost against the grant and cost per accepted unit; (4) Tasks closed, one line per task from `unit-end.closed` with its PR and merge SHA; (5) Found work, one line per `minted` and `task-minted` task; (6) Faults and recoveries, one line per `start-refused`, `health`, `replan`, `unit-superseded`, `boundary-deferred`, `held`/`released` and non-unit-cap `run-ended` event, each paired with the response the log records. New named cases in tests/ops-program-watch.test.mjs build it over a fixture program log and run logs that contain every one of those event types, strip ANSI, and assert each section's lines; one case asserts an empty program renders `Routed to you: nothing` and no empty headings."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "A routed task whose backlog record (from `records`) is now closed, or no longer carries a route, shows as cleared with its closing status instead of open, so the view reflects what still needs the operator after the program ended. A named case in tests/ops-program-watch.test.mjs covers one open and one cleared routed task."
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "renderProgramStatus renders completionDetail in place of the live-state lines (Next, Next wake, Gone, Waiter, Boundary) whenever the program is terminal (complete, stopped or ended), keeping the title, outcome and the two bars above it; a non-terminal program's dashboard is unchanged. Named cases in tests/ops-program-watch.test.mjs assert both, and the existing renderProgramStatus cases pass with their assertions unchanged. The view writes nothing: a case digests the fixture state directory before and after."
    check:
      command: node --test tests/ops-program-watch.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Program status section describes the completion view's sections and that a terminal program shows it instead of the live-state lines, and its \"Behaviour the tests pin\" list names the new completionDetail cases."
    check:
      command: grep -q 'completionDetail' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes, zsh -n on any changed zsh file included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-features-0-1, unit: 7, model: "claude-opus-5-5[1m]", harness: claude, reason: "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)", pr: 684, cost_usd: 5.8, cycle_minutes: 26, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

When a program ends, the Ops Program status panel keeps showing the live-state layout (State, Next, Last decision,
Surfaced, Budget, Waiter, Boundary, lanes). It gives the operator no picture of what the run achieved, and the list
they most need, the tasks routed back to them, is buried under it. On program 2026-10-20-1 (ended
2026-10-21T23:41Z) the operator refreshed the completed program and could not find the routed list at all, so the
eleven routed tasks had to be recovered by hand from the backlog.

Wanted: a completion view, drawn in place of the live-state lines for any terminal program. Routed-to-you comes
first because it is the only part that needs action. Then the run's stats, the tasks it closed, the work it found,
and the faults it met with what answered each.

Every number comes from data already logged, so this is a view over existing records with no new events. Sources,
verified against program 2026-10-20-1's logs in `.orbit/programs/<id>/log.jsonl` and `.orbit/chain/<run>/log.jsonl`:

- Program log: `stage-end` (units_done, cost_usd, clean, report), `run-ended` (reason, units_done, prs, cost_usd),
  `unit-accepted`, `unit-superseded`, `minted`, `start-refused` (code, detail), `health` (response), `replan`
  (reason, outcome), `boundary-launched`/`boundary-ended` (lease, cost_usd), `boundary-deferred`, `held`/`released`,
  and the terminal record in program.json.
- Run logs: `unit-end` (pr, merge_sha, closed, routed, minted, found, note, cost_usd), `task-minted`, `pr-opened`.
- `surfacedItems` in chain/program.mjs already builds the routed and held list. Reuse it, do not re-derive it.

Out of scope: CI failure rounds per pull request, which no event records today (unit-end carries no CI round
count). If the implementer wants "fixes after a red check" in the view, mint that as found work: it needs a new
supervisor event first. Changing the committed REPORT.md is also out of scope (chain/program-records.mjs), though
completionDetail's Markdown-free lines could later feed its summary.

Related: T-MVI3YB5ZDS78 (REPORT.md path redaction) touches the end record, not this view. There is also an open
bug, not yet minted, where the panel shows a live boundary session as `stalled: boundary gone` because pidAlive
allows 2 seconds between the lease time and the process start (chain/run.mjs), while the real gap is about 60 s.

Agent decision (2026-10-25, yolo): for a terminal program the completion view replaces Next, Next wake, Gone, Waiter and Boundary, and also Last decision and Surfaced, whose items now head Routed to you. The Budget line, the Updated line and the stage plan stay. Why: those are the program's account and history, not live state, and the pinned terminal-detail cases read the Budget line. Alternatives: replace the whole dashboard below the bars (rejected: it drops the plan and breaks pinned cases); keep Surfaced beside Routed to you (rejected: it lists the same items twice).
Agent decision (2026-10-25, yolo): Routed to you takes its open items from the status's `surfaced` list (built by `surfacedItems`). It adds every other `unit-end.routed` task as cleared, from the backlog records, which the browser reads fresh only for a terminal program. Why: the task says to reuse surfacedItems, and a cleared route must still show. Alternatives: call surfacedItems again inside the view (rejected: the view has no program context, and the status already carries the result); derive routes from unit-end alone (rejected: re-derives what surfacedItems already decides).
