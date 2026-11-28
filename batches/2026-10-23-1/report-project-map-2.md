# Program 2026-10-23-1, stage `project-map-2`: end-stage report

Stage outcome asked for (inserted by the operator-directed re-plan of 2026-10-25, `replaces: project-map`): the
chained-program design (NF-MV5XYNR84HIN) lands on Codex `gpt-6-astra` at high effort, keeping the grant and the
one-program lock's meaning.

Result: **one unit accepted; NF-MV5XYNR84HIN ended routed product (`rule-clash`)**, in run
`2026-10-23-1-project-map-2-0-1`, 06:19:24Z to 06:40:25Z, `plan-complete`. #697 merged at 7866146 (ci-ok 40169150199 on
aef3e54, success, one attempt). It carries the task body and the cursor only. The stage is `clean: true`: the
surface check is empty, there were three admissions with no hold, and no throttle.

## The route

The unit's evidence holds. AC1 starts the queued successor in two cases:
- whenever the active program becomes terminal, explicitly including through `stopProgram`, the operator's STOP;
- on any `--tick` that finds no active program.

batches/PROGRAM-GRANT.md:50-51 makes the STOP file "the per-project kill switch: no new work starts", and :89 keeps
STOP binding under every grant. So the criterion cannot be met without breaking a grant rule. The plan
(batches/p12-project-map-2/PLAN.md:43) permits a product route, and the unit changed no runtime.

The operator decides between two options:
- STOP suspends the queue until an explicit resume (the unit's recommendation). Both the terminal rule and the tick
  rule would change.
- Enrolment authorises succession despite STOP, with a separately defined project-wide stop.

Fresh per-program budgets are already authorised and are not the blocker.

## Cost, time and metrics

| Item | Value |
|---|---|
| Unit agent (Codex `gpt-6-astra`, token-metered) | 0 USD against budget_usd; 142,744 input, 8,180,096 cache-read and 18,544 output tokens |
| Supervisor (`run-ended.cost_usd`) | USD 0.46 |
| Boundaries during the stage | none (the project-map stage-end session, USD 3.03, started it and is counted there) |
| **Stage, known** | **USD 0.46**, against the USD 14.46 share |
| accepted_units, per hour | 1, 2.734 (window 0.37 h) |
| escalations | product 1 (NF-MV5XYNR84HIN, open) |
| cache_rate | 0.983 |

Turnaround: one unit, so there are no transitions.

## Tasks, found work, decisions

- **Closed:** none. **Routed:** NF-MV5XYNR84HIN, product. **Found and minted:** none.
- Agent decision (2026-10-25, yolo): let the rule-clash route stand without a lane hold. Why: the criterion contradicts a binding grant line, the plan names this ending, and aristotle does not depend on the task. Alternatives: reword AC1 to exclude STOP from the boundary (rejected: changing an acceptance criterion's meaning is the operator's, and the grant forbids weakening one); hold aristotle (rejected: no dependency).

## Next

`program next` gives `stage-end`, then `stage-start` for `aristotle`, four Codex units and the program's last stage.
