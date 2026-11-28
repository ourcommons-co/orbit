---
id: T-MW4MLLC07S2F
title: "MCPP selector in shadow: score candidate drain plans by Monte-Carlo rollouts over Orbit's own outcomes"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLL84RR5K
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: ops/plan_select.mjs builds Φ per (task kind, route) from evidence.json and actuals (Beta success with shrinkage toward the route-wide rate below n = 5, log-normal cost and duration), scores candidate orders × {Retry-1, Retry-2-other-family} with 64 rollouts of a 2-worker simulation, and writes the top 3 with Pr(all land within budget and wall clock) to drain.json; deterministic under a seed; launches are unchanged.
    check:
      command: test -f tests/plan-select.test.mjs && node --test tests/plan-select.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/DRAIN.md documents the projected plans.
    check:
      command: grep -q 'rollouts' docs/DRAIN.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.391888, session: 4366137d-c825-427c-827f-2c834bd5d749, usage: { input: 30, cache_creation: 198997, cache_read: 2068762, output: 69302 }, context_pct: 21.4 }
---

**Why.** MCPP (NeurIPS 2026) formulates exactly this: a task DAG, routes, per-(task, route) success and length
estimates, budget and deadline; it saturates at 64 simulations, plans in seconds, uses no tokens, and loses about 6 pp at
σ = 0.3 noise in the success estimates, hence the shrinkage. Cohere's teams study: cheap models are where planning
compute pays; the decision here is code. §9 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Selector module and the drain.json field; an offline replay script over past drains is part of the task (the
qualifying test: beats the historical order on ≥60% of 20 drains, Pr within ±15 pp). Shadow only.

## Agent decisions

Agent decision (2026-11-08, yolo): task `actuals` give Φ cost and route but no success; success comes from run records only. Why: only landed work records actuals, so counting them would read every route as near certain. Alternatives: count each actuals row as one success (rejected: survivorship inflates Pr); ignore actuals (rejected: the criterion names them, and they are the only record of most other-family routes).
Agent decision (2026-11-08, yolo): Retry-2-other-family means a second attempt on the route, then a third on another harness's most observed route; family is the harness. Why: it extends the loop's one continuation, and harness is the family the run records carry. Alternatives: both retries on the other family (rejected: it drops the same-route continuation the loop relies on); family by model name (rejected: no registry names one).
Agent decision (2026-11-08, yolo): "beats the historical order" means a strictly shorter schedule over the drain's real attempts, and "Pr within ±15 pp" compares mean Pr of the plan that ran with the share of drains that landed. Why: both are measured against what happened, not against the selector's own simulation, where its pick wins by construction. Alternatives: compare simulated scores (rejected: selection bias); count ties as wins (rejected: a chain with one possible order would qualify).
Agent decision (2026-11-08, yolo): the replay is an offline script that reports not qualified with its reasons; real data does not yet pass it and no criterion here requires that it does. Why: this machine has 2 ended drains of the 20 the test needs, and the plans stay shadow. Alternatives: pad the corpus with chain runs (rejected: they are not drains, and were not scheduled by this loop); route the task to the operator (rejected: the work the criteria name is complete, and the result is recorded).
