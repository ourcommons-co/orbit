---
id: T-MW4MLKGTT0HQ
title: "Drain pre-launch protocol: refuse with a named reason, create the plan at dispatch, and keep a phase stash"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLKD45W0J
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Before a launch the drain checks, in order: an open PR or a worktree with commits for the task; kind resolves and every required tag has a criterion with a check; dependencies DONE; load and headroom; `orbit plan validate`. A failure holds the task as blocked: incomplete(<field>) or the step named, logged once per change. Each launch creates a plan bound task:<id> with the criteria as steps; drain.json keeps a phase stash so a restarted loop resumes a dispatched task instead of launching it again."
    check:
      command: test -f tests/drain-prelaunch.test.mjs && node --test tests/drain-prelaunch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/DRAIN.md documents the protocol and the phase stash.
    check:
      command: grep -q 'pre-launch protocol' docs/DRAIN.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.049878, session: 10a76893-6825-4fa2-9517-5841209c50d5, usage: { input: 52, cache_creation: 229559, cache_read: 4448191, output: 66178 }, context_pct: 24.4 }
---

**Why.** Meta's thin orchestrator runs a deterministic pre-launch protocol (existence, fields, reliability) and one
isolated model step; Orbit's drain already makes no model call (`ops/drain.mjs:3`) but launches tasks that yolo rule 3
then patches. §1 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** The ordered checks in `ops/drain.mjs` (hand-out already covers part); the plan created through the existing
`ORBIT_PLAN_BINDING=task:<id>` path; the phase stash in `drain.json` (`dispatched-awaiting-report`). Write-set overlap
is not here: it needs the typed spec (`h_spec`). CHANGELOG line.

**Test that matters most:** kill the loop at each phase in a fixture and resume: zero duplicate launches.

Agent decision (2026-11-07, yolo): a first `replan-required` launches the task with the changed inputs in its note; `blocked` or a failed check holds it. Why: the loop has no model to replan, and an agent's own task-file edit causes this mismatch, so holding at once would end most continuations. Alternatives: hold on the first mismatch (rejected: a continuation could rarely run, and only the operator could clear it); ignore validate on a continuation (rejected: acts on a stale plan with no limit).
Agent decision (2026-11-07, yolo): the dispatch's launch creates the plan, handed the input as `ORBIT_DRAIN_PLAN`. Why: a plan is keyed by worktree and only the dispatch cuts it, and the session must find the plan at its start. Alternatives: the drain creates it after the dispatch returns (rejected: the session has already started without it); cut the worktree in the drain (rejected: moves the guard's and the cut's work out of the dispatch).
Agent decision (2026-11-07, yolo): load and headroom stay a loop-wide hold, not a blocked task. Why: a refusal passes by itself, and a blocked task would let the loop end while the machine is merely busy. Alternatives: block each task (rejected: ends the drain on a transient reading); skip the step (rejected: AC1 names it).
