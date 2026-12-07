---
id: EN-MXAAXV3HW7EV
title: "Tandem swarms: co-operative drains with adversarial gates, orchestrated by the PM"
type: EN
status: DONE
owner: agent
stream: implement
points: 1
depends_on:
  - BF-MXBURT7H6CX5
  - T-MW30UALEB0FT
  - T-MXAAXVHL1WFT
  - T-MXAAXVUG21LQ
  - T-MXAAXWB8D8ES
  - T-MXAAXWT62GM4
  - T-MXABF4GBQFU8
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md", session: af16881a-1fbd-4484-9783-2a1e508c29ac }
acceptance_criteria: []
---

Orbit already runs a co-operative swarm (`orbit drain`: up to 6 headless workers on independent tasks, started by the
PM under `pm.allowDrain`) and adversarial critics on plans (Socrates, the frontier panel, and a pre-drain gate in
`ops/drain.mjs` through `lib/socrates-incorporation.mjs` that runs only when opted in, which T-MXABF4GBQFU8 makes the
default for PM-started drains). What it lacks is an adversarial gate on the swarm's
*output*: a drain worker merges its own pull request on `ci-ok` alone. This initiative pairs the two stances under the
PM: critics at the gates (before, per pull request, after), co-operative workers in between, and a playbook saying
which to use when.

Evidence the design leans on (web, 2026-12-05; full notes in the seedling note):

- Centralised coordination with a validating orchestrator contained trace-level error amplification to about 4.4x
  against 17.2x for independent agents, and every multi-agent variant degraded sequential reasoning
  (https://arxiv.org/abs/2512.08296).
- Verification failures are one of three failure families of multi-agent systems (https://arxiv.org/abs/2503.13657).
- Debate between agents does not reliably beat independent samples (https://arxiv.org/html/2502.08788v3), so critics
  stay isolated, one turn each, and the author synthesises.

Operator decision (2026-12-05): explore co-operative and adversarial swarms under Orbit's control plane with the PM as orchestrator, including whether and when to run them in tandem; research in this session and mint implementation and RS tasks from it.

Operator decision (2026-12-05): "adversarial swarm" here means critics deliberately attacking Orbit's own plans and PRs (red team, panel, independent seat), orchestrated by the PM alongside co-operative drains. Containment of hostile agents is out of scope except as found work. Considered: defending against hostile agents (the Hugging Face lesson), both with critics first.

Operator decision (2026-12-05): mint all four pieces as one initiative: the drain hold on High-tier pull requests, dual-stance Socrates, the post-drain integration red team and the PM tandem playbook. Considered: dropping the post-drain red team; dual-stance as a research task first.

Operator decision (2026-12-05): drains a PM session starts run the pre-drain Socrates gate by default (3+ members or a high-consequence member) and refuse without a cross-family review record, Carbon included once T-MXABC63MR9DY lands; `--skip-socrates` stays the operator's. Considered: on for every drain (changes adopters' operator-started drains on orbit update); leave it opt-in with the playbook telling the PM to pass --socrates-review.

Not in scope (current defaults, not proven prohibitions; Socrates 2026-12-05): a planner + coder + critic swarm on one task (evidence against multi-agent on sequential work), and
critics debating each other. The PM stays a temporal session, consistent with Operator decision (2026-10-21): no
resident Chief-of-Staff agent; individual agents never discern their own routing.

## Members

- [BF-MXBURT7H6CX5](bf-mxburt7h6cx5.md): settle pending_ci and support drain pinned-profile Option 3C retries (run first)
- [T-MW30UALEB0FT](t-mw30ualeb0ft.md): the independent seat (existing; build first)
- [T-MXAAXVHL1WFT](t-mxaaxvhl1wft.md): hold a drain's High-tier pull request until the seat accepts its head
- [T-MXAAXVUG21LQ](t-mxaaxvug21lq.md): dual-stance Socrates with a stance tally
- [T-MXAAXWB8D8ES](t-mxaaxwb8d8es.md): post-drain integration red team
- [T-MXAAXWT62GM4](t-mxaaxwt62gm4.md): PM tandem playbook
- [T-MXABF4GBQFU8](t-mxabf4gbqfu8.md): PM-started drains run the pre-drain Socrates gate by default

Operator decision (2026-12-07): close DONE — all 7 members (#299, #300, #301, #302, #304, #306, #307) landed.
