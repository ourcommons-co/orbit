---
id: T-MX86M83MBNRA
title: Admit a PM-started drain's dispatches that the router refuses as agent-launcher under automatic routing
status: DONE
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.469118, session: 7b99655d-0233-4be0-a6f3-00bf4f2cc74c, usage: { input: 70, cache_creation: 83497, cache_read: 2583309, output: 14210 }, context_pct: 9.9 }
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

## Cause

**Reproduced.** `node --test --test-name-pattern='T-MX86M83MBNRA|T-MX7N8ATRB01X' tests/router-request.test.mjs` on the
parent commit (3341eee) with the new test: 4 failures. The admitted case's route input held
`{ task, holder: 'claude:<pid>', launcher: true }` with no `admitted`, and the decision was refused at the handout with
`agent-launcher`; the handout unit test refused a hold marked `admitted: 'drain'`.

**Localised.** `ops/router.mjs` `readHolds` set `admitted` only through `pmDispatch`, which required
`ORBIT_ADMISSION_BY === 'pm'` and `pm.allowDispatch`; `lib/router/eligibility.mjs` `handoutReasons` waived only
`admitted === 'pm'`. The request does carry the PM role: `ops/drain.mjs` dispatches with `{ ...ctx.childEnv,
ORBIT_ADMISSION_BY: 'drain' }`, `ctx.childEnv` being the drain's own environment, and `ops/dispatch_headless.mjs` runs
`buildDecision` with the caller's environment (its `NOT_INHERITED` strip applies only to the worker's session env).

**Hypothesis confirmed.** The Router's launcher admission knew the PM session's own dispatch and not the drain a PM
session started. Process tree: no PM-started drain was running to observe, so this rests on the code: `ops/drain.mjs`
neither detaches nor re-parents itself (no `detached`, `setsid` or `nohup`), and `dispatch_headless` builds the decision
synchronously before it detaches its monitor, so a drain run from a PM session's tool call keeps the PM agent as an
ancestor of the Router request. A drain the operator re-parents by hand finds no agent ancestor and was never refused.

**Fix.** `pmAdmission` in `readHolds` maps the launcher to its grant (`pm` → `pm.allowDispatch`, `drain` →
`pm.allowDrain`), requires `ORBIT_SESSION_ROLE=pm`, and reads the grant from the main checkout through `pmAuthority`, so a
worktree's config raises nothing and a config that does not load grants nothing. The hold is marked `admitted: 'drain'`
and `handoutReasons` waives `pm` and `drain` alone. Every other agent ancestor stays `agent-launcher`; another agent on
the worktree stays `competing-work`; a malformed `pm.allowDrain` refuses the request (exit 2) and writes no route input.

- Agent decision (2026-12-05, yolo): admit a PM-started drain's dispatch on `ORBIT_SESSION_ROLE=pm`, `ORBIT_ADMISSION_BY=drain` and the main checkout's `pm.allowDrain`, without also requiring `ORBIT_DRAIN_ID`. Why: it matches the T-MX7N8ATRB01X admission (role, launcher, main-checkout grant) and `ORBIT_ADMISSION_BY` is already guarded against any command setting it. Alternatives: also require `ORBIT_DRAIN_ID` (rejected: another env var any shell can set adds no authority the guarded launcher lacks); require `pm.allowDispatch` too (rejected: a drain is granted by `pm.allowDrain` alone, docs/PM.md).
- Agent decision (2026-12-05, yolo): kept the real-process-tree check to code evidence. Why: no PM-started drain was live on this machine, and starting one is the operator's. Alternatives: start a PM drain to observe it (rejected: dispatch is the operator's); route the task for the check (rejected: the code shows no detach on the path).
