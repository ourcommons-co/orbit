---
id: T-MX7N8ATRB01X
title: Admit a pm.allowDispatch headless launch that the router refuses as agent-launcher because the PM session is the parent
status: DONE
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
    done: true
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
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 13.438532, session: b785877b-d661-4563-b741-4f2ef3b3b062, usage: { input: 114, cache_creation: 177958, cache_read: 7803982, output: 41485 }, context_pct: 19 }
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

## Cause (recorded 2026-12-04)

**Reproduced.** `node --test --test-name-pattern='T-MX7N8ATRB01X' tests/router-request.test.mjs` on the parent commit
(87c412a) with the new test: a request run in the task's worktree with `router.mode: automatic`, the main checkout's
`pm.allowDispatch: true`, `ORBIT_SESSION_ROLE=pm`, `ORBIT_ADMISSION_BY=pm` and an agent above the requesting process
was refused at the handout. Observed: `decision.reasons` was
`[{ code: 'agent-launcher', detail: 'an agent session cannot launch this: claude:<pid> is the session asking, not competing work; hand the operator the list' }]`
where an operator's same request gives `single-eligible`; 4 of 12 cases failed.

**Localised.** `ops/router.mjs` `readHolds` marked the hold of every agent in `agentAncestors(processes)` as
`launcher: true` and read nothing of the launch's admission; `lib/router/eligibility.mjs` `handoutReasons` turned every
`launcher: true` hold into `agent-launcher`. The PM session holds the worktree because `buildDecision`
(`lib/router/dispatch.mjs`) runs `orbit router request` with the worktree as its folder, a descendant of the session.

**Hypothesis, confirmed.** The launcher check treated every agent ancestor as an unauthorised launcher without
consulting the admission `ORBIT_ADMISSION_BY=pm` records. Confirming evidence: the same request differs from the
admitted one only in that hold's reason, and it is admitted once the hold carries the admission; the cases with the
admission missing, another launcher's, or no main-checkout grant stay refused.

**Fix.** `readHolds` marks a launcher hold `admitted: 'pm'` when the request's environment names the launcher `pm`
from a PM session (`ORBIT_ADMISSION_BY=pm` and `ORBIT_SESSION_ROLE=pm`) and `pmAuthority(main)` grants
`allowDispatch` (read from the main checkout, fails closed); `handoutReasons` skips a hold that is both the launcher's
and `admitted: 'pm'`. Every other launcher hold is still `agent-launcher`, and another agent on the worktree is still
`competing-work`. This addresses the cause because the refusal came only from that unconsulted admission.

**Siblings.** A drain a PM session starts under `pm.allowDrain` launches with `ORBIT_ADMISSION_BY=drain` below the same
PM session, so its units meet the same refusal: minted as T-MX86M83MBNRA. BACKLOG's "Let Orbit decide" and Morse's
launches name their launcher too, but start from the operator's shell or the Morse host, with no agent above them.

**Also found.** ShellCheck 0.12 reports SC2337 in chain/launch-agent.sh and install.sh on unchanged code, failing
tests/static-safety.test.mjs on a machine with that version: minted as T-MX87Z69GDCJB.

- Agent decision (2026-12-04, yolo): the admitted hold stays in the route input, marked `admitted: 'pm'`, and the handout waives it. Why: the route input keeps showing that the asking session held the worktree and why that refused nothing, and the judgement stays in the pure handout function. Alternatives: drop the launcher's hold in `readHolds` (rejected: the record would no longer show the PM session was seen); skip the ancestor scan for an admitted request (rejected: the PM session's hold would then read as `competing-work`).
- Agent decision (2026-12-04, yolo): the admission covers every agent ancestor's hold, not only the nearest one. Why: `_task_headless` skips its whole ancestor check for an admitted PM dispatch, and the Router should not refuse a launch the shell gate admitted. Alternatives: admit only the nearest agent ancestor (rejected: stricter than the gate that already let the launch through); match the PM session by id (rejected: the request carries no verified PM session id beyond the process tree).
- Agent decision (2026-12-04, yolo): docs/ROUTER.md, docs/PM.md and a changelog fragment change with the fix, beyond `spec.effects.writes`. Why: the handout row would otherwise say every launcher is refused. Alternatives: leave the docs (rejected: they would contradict the code); mint a docs task (rejected: another pull request and CI cycle for two sentences).
