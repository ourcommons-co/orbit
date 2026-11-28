---
id: EN-MV6CIQEYYNCM
title: Add the observed supervisor and boundary overhead to the forecast, show its interval and sample count, and label first-pass share as of accepted units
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
    text: "The forecast in chain/program-model.mjs adds the observed per-unit overhead (settled supervisor cost from `supervisor-stop` and boundary cost from `boundary-ended`, divided by accepted units) to the per-unit median, no longer counts an in-flight unit's spend both as settled and as open, and returns `overhead_usd`, `interval` (the second to the second-last order statistics of the unit deltas) and the existing `samples`; `program status` prints them beside the forecast. A test over a fixture log with three accepted units, one supervisor-stop and one boundary-ended asserts the median, the overhead, the interval and the forecast; a log with no overhead records forecasts as today."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The PROGRAMS pane and the committed program record print first-pass share as 'first pass N% of M accepted' (ops/program_watch.mjs:162, ops/program_record.mjs:64). A test renders each over a fixture and asserts the wording."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md section 11 says the forecast includes observed overhead, shows its interval and sample count, and that first-pass share is of accepted units; the `forecast` event's new fields are listed as optional, with absent meaning unknown."
    check:
      command: "grep -q 'overhead' docs/PROGRAM.md && grep -q 'of accepted units' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-15-1-accept-widen-0-1, unit: 5, model: gpt-6.1-sol, pr: 381, cycle_minutes: 35, ci_attempts: 1, first_pass: true }
---

The calibration report found the forecast 28 percent below observed cost per accepted unit (USD 3.92 against 5.42),
and about USD 1.20 of the gap is the per-unit overhead of supervisors and boundary sessions that the forecast leaves
out (docs/research/program-calibration.md:157-166). Its Recommendation 3 (:270 onward) asks, once supervisor cost is
observed (BF-MUZFXCV0UCXG landed that), to add the observed overhead to the median, stop counting an in-flight unit
twice, and show the order-statistic interval and sample count beside the forecast. The same report (:149-152) shows
the 2nd to 8th order statistics covering the median at about 96 percent, which is the interval to show. The delivery
baseline report (:273) separately asks that `first_pass_share` be labelled "of accepted units" where it is shown,
because a program that skips every hard unit can score 1.0 (:96-99). The forecast is `forecast()` in
chain/program-model.mjs (the median of accepted unit deltas times open units); the label sites are
ops/program_watch.mjs:162 and ops/program_record.mjs:64.

## What to do

- `forecast()`: overhead from `supervisor-stop.cost_usd` and `boundary-ended.cost_usd` over accepted units, added to
  the median; an in-flight unit's spend counted once; `overhead_usd`, `interval` and `samples` in the result; the
  `forecast` event (chain/program-events.mjs) carries the new fields as optional.
- `program status` and the PROGRAMS pane print them; the first-pass label at both sites.
- Tests as AC1 and AC2 over the program and watch fixtures.
- docs/PROGRAM.md section 11 and the `forecast` event row.

## Decisions

- Agent decision (2026-10-16, yolo): expose the raw unit-delta interval without a confidence percentage and exclude only open units covered by outstanding worker or launch-attempt reservations. Why: the criterion specifies unit-delta order statistics, and remaining already subtracts those reservations while a settled failed unit needs another invocation. Alternatives: shift and scale the interval to total forecast dollars (rejected: would mislabel a median interval as a total prediction interval); exclude every previously launched open unit (rejected: would omit the cost of retries after settlement).
- Agent decision (2026-10-13, yolo): overhead is observed from the log, never a constant. Why: the calibration report's whole finding is that allowances overstated observed cost by a factor of ten. Alternatives: a fixed USD 1 per unit (rejected: a guess that the next program would refute); leave the forecast and show the gap only (rejected: the report measured the gap and asked for the fix).
- Agent decision (2026-10-13, yolo): the two label changes ride with the forecast change. Why: same metrics block, same tests and docs section, under a point of work. Alternatives: a separate task (rejected: a one-line change twice landed); fold the label into the intervention task EN-MV6CIQAEFI1F (rejected: different metric, different report).

## Related

- RS-MV6CIPWHJBYB (TODO): the delivery baseline, which compares the forecast with observed cost.
- docs/research/program-calibration.md Recommendation 3; docs/research/delivery-evaluation-baseline.md:96-99 and :273.
