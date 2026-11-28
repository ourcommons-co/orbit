---
id: T-MWIJUH1SR9BO
title: Hand-write verified spec blocks for about ten low-consequence ready tasks
type: T
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - T-MWIJUFXWQRNQ
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "About ten open, actionable feature, bugfix or refactor tasks (`orbit backlog list --actionable`) each gain a spec block with `effects.writes`, `consequence: low` and `complexity`. Every path in `effects.writes` exists on main or is a file the task creates, and the PR body lists, for each task, the code read that confirms its scope. No task whose writes touch `router.severity.high` paths in .orbit/config.json is marked low."
    check: { command: "node ops/backlog_cli.mjs lint", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "For at least one of those tasks, `orbit router request <id> --role implement --out <file>` from a checkout containing the change records characterization `complete: true` and a reason other than `missing-characterization`; the request file's excerpt goes in the PR body."
    check: { command: "node ops/backlog_cli.mjs lint", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, scan included; final-head ci-ok is the evidence (a backlog-only PR runs lint and scan)."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1e23c-7945-75a0-988c-e035264c9b89, usage: { input: 140815, cache_read: 3288064, output: 14331 }, context_pct: 62.6 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

Once T-MWIJUFXWQRNQ lets a spec state complexity, a task is fully characterized only if someone fills its spec, and
on 2026-11-16 only 2 of 129 open TODO tasks had one. This seeds a small, trustworthy set so the measurement
(T-MWIJUI0XQWFL) has well-specified, low-consequence work to route.

Scope only what the code confirms. The Socrates critique of the remediation plan (2026-11-16) warned that writes taken
from a task body's named files are the same unverified breadth the plan rejects for a worktree-root default, and that
wrong `writes` or `consequence` would route consequential work cheaply. So: read the code each task changes, prefer
fewer tasks over guessed ones, and list in the PR body every candidate left out and why.

Agent decision (2026-11-16, yolo): seed about ten hand-verified tasks instead of backfilling the whole queue. Why: the Router acts on these facts, and a wrong low consequence routes risky work cheaply. Alternatives: script a backfill from task bodies and AC check files (rejected: unverified scopes); backfill all 99 open tasks by hand now (rejected: large effort before the measurement shows cheap routes land work)

Agent decision (2026-11-16, yolo): seed nine verified tasks, with fixture-only repair scopes and read-only reporting or advisory behavior for the three runtime changes. Why: nine meets about ten without guessing another low-consequence scope; source inspection also found proposed repairs already present. Alternatives: fill a tenth from an unresolved observer or provider investigation (rejected: its required writes are not yet established); seed only test repairs (rejected: the three bounded reporting and advisory features also have code-confirmed scopes).
