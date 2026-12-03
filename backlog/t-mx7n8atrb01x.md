---
id: T-MX7N8ATRB01X
title: Admit a pm.allowDispatch headless launch that the router refuses as agent-launcher because the PM session is the parent
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-03
origin: { by: agent, run: en-mx7m5zwenemi-20261203T140440Z-7378, unit: 1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With router.mode automatic and pm.allowDispatch true, a headless dispatch the PM session launches (ORBIT_ADMISSION_BY=pm, so the PM session is the launch's parent agent) is admitted by the Router instead of refused with agent-launcher, while an ordinary agent session that launches a dispatch is still refused with agent-launcher; a test drives both through the Router request path, fails before the fix and passes after it."
    check:
      command: node --test tests/router-request.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/router.mjs
    - kind: path
      ref: lib/router/eligibility.mjs
    - kind: path
      ref: ops/agents.zsh
  outputs:
    - kind: path
      ref: ops/router.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/router.mjs
      - lib/router/eligibility.mjs
      - tests/router-request.test.mjs
  consequence: high
  complexity: ordinary
---

Found while working on EN-MX7M5ZWENEMI, from the operator's live PM dispatch test of that task.

Under `router.mode: automatic` with `pm.allowDispatch: true` in the main checkout, `orbit dispatch <id> --headless`
from a PM session sets `ORBIT_ADMISSION_BY=pm` (`ops/agents.zsh`, around line 2805) and cuts the task's worktree. The
Router's hold scan, `readHolds` in `ops/router.mjs` (around lines 165-173), then finds the PM agent as a live holder of
that worktree and, because the PM session is an ancestor of the launch (`agentAncestors`), marks the hold
`launcher: true`. `lib/router/eligibility.mjs` (around line 71) turns a launcher hold into `agent-launcher`: "an agent
session cannot launch this". The dispatch is refused and the worktree released, so the authority `pm.allowDispatch`
grants (docs/PM.md, "Orchestration authority") cannot be used under automatic routing.

Root-cause hypothesis: the launcher check treats every agent ancestor as an unauthorised launcher, without consulting
the admission that `ORBIT_ADMISSION_BY=pm` records. Confirm by reproducing the refusal with a PM-admitted request,
then let a launcher hold pass only when the request is admitted by `pm` from a PM session under the main checkout's
`pm.allowDispatch` (never on a worker's or worktree's say-so), keeping `agent-launcher` for every other agent.
