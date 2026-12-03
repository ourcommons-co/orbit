---
id: T-MX86M83MBNRA
title: Admit a PM-started drain's dispatches that the router refuses as agent-launcher under automatic routing
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [T-MX7N8ATRB01X]
blocked_reason: null
created: 2026-12-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With router.mode automatic and pm.allowDrain true in the main checkout, a headless dispatch launched by a drain that a PM session started (ORBIT_ADMISSION_BY=drain with ORBIT_SESSION_ROLE=pm, the PM session an agent ancestor of the Router request that runs in the task's worktree) is admitted by the Router instead of refused with agent-launcher; the same request without pm.allowDrain in the main checkout, with only a worktree's config granting it, or from an agent session that is not a PM session is still refused with agent-launcher. A named test drives each case through `orbit router request` and the handout, fails before the fix and passes after it."
    check:
      command: grep -q 'T-MX86M83MBNRA' tests/router-request.test.mjs && node --test tests/router-request.test.mjs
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
      ref: ops/drain.mjs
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
      - docs/DRAIN.md
      - docs/ROUTER.md
  consequence: high
  complexity: ordinary
---

Found while fixing T-MX7N8ATRB01X (the same refusal for a PM session's own `orbit dispatch <id> --headless`). Not
observed live: it follows from the code and from a case in that task's regression test.

A PM session may start a drain where the main checkout sets `pm.allowDrain: true`, and docs/DRAIN.md ("Started by a PM
session") says the drain then "runs exactly as the operator's would". Under `router.mode: automatic` it cannot:

- `ops/drain.mjs` launches each unit with `orbit dispatch <id> --headless` and `ORBIT_ADMISSION_BY: 'drain'` on top of
  `ctx.childEnv`, which is the drain's own environment (so `ORBIT_SESSION_ROLE=pm` is still there). The drain runs in
  the PM session's shell, so the PM session is an agent ancestor of every launch.
- `ops/dispatch_headless.mjs` builds the decision through `buildDecision` (`lib/router/dispatch.mjs`), which runs
  `orbit router request` with the task's worktree as its folder. The hold scan therefore finds the PM agent holding
  that worktree through its own descendant, and `readHolds` in `ops/router.mjs` marks it `launcher: true`.
- `pmDispatch` in `ops/router.mjs` adds `admitted: 'pm'` only for `ORBIT_ADMISSION_BY=pm`, so this hold has no
  admission and `handoutReasons` in `lib/router/eligibility.mjs` refuses with `agent-launcher`.

Evidence: tests/router-request.test.mjs, "T-MX7N8ATRB01X: ...", the case "still refused as agent-launcher: a PM session
above another launcher's dispatch" (`ORBIT_SESSION_ROLE=pm`, `ORBIT_ADMISSION_BY=drain`) asserts exactly this refusal
today. That task kept it because its scope was the launcher `pm` alone; this task changes that case.

Root-cause hypothesis: the Router's launcher admission knows the PM session's own dispatch and not the drain a PM
session started. It is confirmed if a request with `ORBIT_ADMISSION_BY=drain` and `ORBIT_SESSION_ROLE=pm` under the main
checkout's `pm.allowDrain` is refused with `agent-launcher`, and refuted if it is admitted or refused for another
reason; first check the hypothesis against a real PM-started drain's process tree (a drain started in the background of
the PM session may be re-parented, in which case no agent ancestor is found and nothing is refused).

Fix direction: extend the admission in `readHolds` so a launcher hold is also marked admitted (for example
`admitted: 'drain'`, waived by `handoutReasons` like `pm`) when the launch names the launcher `drain` from a PM session
and the main checkout's config grants `pm.allowDrain` (`pmAuthority`, read from the main checkout so a worktree's
config raises nothing). Every other agent ancestor stays `agent-launcher`, and another agent on the worktree stays
`competing-work`. Update docs/DRAIN.md and the handout row in docs/ROUTER.md to say so.

Tests: next to the T-MX7N8ATRB01X cases in tests/router-request.test.mjs, a named `T-MX86M83MBNRA: ...` test with the
admitted case and the failure modes above (no grant, worktree-only grant, not a PM session, a malformed grant refusing
the request).
