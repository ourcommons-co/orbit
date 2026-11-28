---
id: EN-MV3G8REXSNH5
title: Ask every unit and dispatched task for one lesson at its end
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [EN-MV3G8QWSWHJZ]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "chain/briefs/AGENT.md §3 (\"Ending a unit\") and ops/task_brief.mjs ask for at most one lesson at the end, passed through EN-MV3G8QWSWHJZ's four-way test (skill / docs / guard / memory), written as a topic file plus `orbit memory inbox-add`. The PR body lists it under \"Lesson\", or \"Lesson: none\"."
    check:
      command: "node --test tests/yolo-briefs.test.mjs tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`unit-end` gains an optional `lesson` field in the chain/run.mjs event contract: `lesson: <name>` or `lesson: none`; absent means unknown."
    check:
      command: "node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "chain/briefs/AGENT.md and docs/BATCH.md describe the lesson step and field."
    check:
      command: "grep -q 'lesson' chain/briefs/AGENT.md && grep -q 'lesson' docs/BATCH.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "chain/briefs/AGENT.md section 6 allows one write outside the unit's worktree besides the run log: the lesson, through `orbit memory inbox-add` only, never by editing the memory folder directly; a test pins the wording."
    check:
      command: "node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-3, unit: 6, model: gpt-6.1-sol, pr: 236, cycle_minutes: 47, ci_attempts: 1, first_pass: true }
---

Repo expertise has three layers: rules (CLAUDE.md / AGENTS.md), code (the adapter) and lessons (the memory loop). The
lessons layer never fills: neither the unit brief nor the dispatch brief asks the agent to record what it learned, and
Orbit's own memory store is empty.

Agent decision (2026-10-11, yolo): ask once, at the end, capped at one lesson. Why: expertise accumulates only if
something asks for it, at the point the agent knows most; the cap keeps the inbox honest. Alternatives: a Stop hook
that demands a lesson (rejected: blocks every turn end); nothing (rejected: the current empty store).

Depends on EN-MV3G8QWSWHJZ (the four-way test and the capture gate).

Source: draft D21 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-11, yolo, at the operator's /unblock: "just handle it"): option (a), the route's recommendation. AGENT.md section 6 gains one exception, the lesson through `orbit memory inbox-add` only (new AC5); the row goes to owner agent. Why: the lesson layer exists to fill memory, which (b) would never do, and inbox-add is a gated, append-only entry point. Alternatives: (b) a PR-body lesson with no memory write (rejected: the memory store stays empty).

Agent decision (2026-10-13, yolo): draft end-of-unit lessons in the worktree and add optional `inbox-add --topic-file` publication, preserving the existing row-only command. Why: AC5 permits memory writes through that command alone, while the existing command requires a topic already in memory; this keeps validation and publication inside the sanctioned entry point. Alternatives: direct topic writes in the memory folder (rejected: violates AC5); PR-only lessons (rejected: AC1 requires capture); changing the existing row-only interface (rejected: unnecessary compatibility break).
