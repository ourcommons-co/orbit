---
id: T-MXAAXWT62GM4
title: "PM tandem playbook: when to run a co-operative drain, critics, or both"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - T-MXAAXVHL1WFT
  - T-MXAAXVUG21LQ
  - T-MXAAXWB8D8ES
  - T-MXABF4GBQFU8
blocked_reason: null
created: 2026-12-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-05-co-operative-swarms-vs-adversarial-swarms.md", session: af16881a-1fbd-4484-9783-2a1e508c29ac }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PM.md has a '## Tandem swarms' section that maps each stance to its Orbit piece and the command that runs it: the pre-drain Socrates gate (ops/drain.mjs, lib/socrates-incorporation.mjs; on by default for PM-started drains), `orbit pm critique`, `socrates panel --stances`, the drain (`orbit drain`), the High-tier seat hold and the post-drain integration review; and each named command or flag exists in the code."
    check: { command: "grep -q '^## Tandem swarms' docs/PM.md && grep -q -- '--stances' docs/PM.md && grep -q -- '--stances' ops/socrates_panel.mjs && grep -q 'integration-review' docs/PM.md && grep -q 'integration-review' ops/drain.mjs && grep -q 'seat_rejected' ops/drain.mjs && grep -q 'checkSocratesGate' ops/drain.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the orbit-pm skill's 'Design drains' section gives the tandem rules: decomposable, independent work goes to a drain; critics sit at the gates (before, per High-tier pull request, after); critics stay isolated and are never set to debate each other; no planner + coder + critic swarm on one sequential task; and each rule cites its evidence. The check proves only that the section names the rules; their substance is reviewed in the pull request."
    check: { command: "grep -qi 'tandem' plugin/skills/orbit-pm/SKILL.md && grep -qi 'sequential' plugin/skills/orbit-pm/SKILL.md && grep -qi 'debate' plugin/skills/orbit-pm/SKILL.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
actuals: { harness: antigravity, session: b6cc4ffb-aac5-4145-9018-408ca85ad348 }
---

The PM is the orchestrator of both stances (docs/PM.md, "Orchestration authority": Orbit's config grants
`pm.allowDispatch`, `pm.allowDrain` and `pm.allowMerge`), but nothing tells a PM session when to run a co-operative
swarm, when to run critics, and how they combine. Write that down once the three pieces it describes have landed, so
the docs name only what exists.

Operator decision (2026-12-05): explore co-operative and adversarial swarms under Orbit's control plane with the PM as orchestrator, including whether and when to run them in tandem; research in this session and mint implementation and RS tasks from it.

Operator decision (2026-12-05): "adversarial swarm" here means critics deliberately attacking Orbit's own plans and PRs (red team, panel, independent seat), orchestrated by the PM alongside co-operative drains. Containment of hostile agents is out of scope except as found work. Considered: defending against hostile agents (the Hugging Face lesson), both with critics first.

The rules and their evidence (from the seedling note; cite these URLs in the docs):

- Co-operative swarms for parallelisable, independent work; not for one sequential task: every multi-agent variant
  degraded sequential reasoning, while centralised coordination helped on parallelisable tasks
  (https://arxiv.org/abs/2512.08296).
- Adversarial critics at the gates, with a central check after the swarm: verification failures are a main failure
  family of multi-agent systems (https://arxiv.org/abs/2503.13657).
- Critics isolated, one turn each, author synthesises; no debate rounds: debate does not reliably beat independent
  samples (https://arxiv.org/html/2502.08788v3).
- The PM stays a temporal session: Operator decision (2026-10-21): no resident Chief-of-Staff agent; individual agents never discern their own routing.

AC1 legitimately depends on code from this task's dependencies; its check fails until they land, which is intended.
