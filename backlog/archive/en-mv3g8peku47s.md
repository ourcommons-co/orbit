---
id: EN-MV3G8PEKU47S
title: Admit a found task mid-program only on a verified blocking claim, and route critical ones
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [EN-MV3G8P5G3HS2, EN-MV3G8P9YASX6]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A found task that blocks a remaining plan task is minted with a `depends_on` edge from that plan task and a `blocks: [{task, ac, evidence}]` claim: the acceptance criterion that cannot pass without it, and evidence (a failing command, or file:line). Lint accepts the claim and refuses one naming an unknown task or criterion, or with no evidence."
    check:
      command: "node --test tests/backlog-cli.test.mjs tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "At the next boundary the program's boundary session re-runs the evidence before a re-plan admits the task. Confirmed: the existing re-plan moves it ahead, within `replan_cycles_per_stage` and the cooldown. Not confirmed: it stays deferred and the intake report lists it as rejected, with the reason."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A `critical: true` found task (severe but not blocking) is routed to the operator (`backlog_cli route <id> ops`) and tops the intake report; the program continues."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "chain/briefs/AGENT.md and chain/briefs/PROGRAM.md describe the blocks claim, its evidence and the critical flag."
    check:
      command: "grep -q 'blocks:' chain/briefs/AGENT.md && grep -q 'blocks:' chain/briefs/PROGRAM.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-program-yolo-0-3, unit: 10, model: gpt-6.1-sol, pr: 240, cycle_minutes: 61, ci_attempts: 1, first_pass: true }
---

The admission half of the operator's intake decision (see EN-MV3G8P5G3HS2): a found task joins a running program only
when it genuinely blocks the plan, judged on evidence the boundary re-checks, not on the finder's say-so.

Rationale: a false claim costs one capped re-plan. A missed claim already fails safe, because a unit drops a task
whose dependency is not DONE and never guesses past it (chain/briefs/AGENT.md "Before you start").

Touches the task schema (optional `blocks` and `critical` fields).

Source: draft D5c of the 2026-10-10 triage brainstorm.


Agent decision (2026-10-13, yolo): verify blockers through a linked-boundary-worktree command that re-runs the target AC check, saves claim fingerprints, and gates rebase; use the existing ops route for critical work. Why: this preserves fixed scope, the current re-plan caps and cooldown, and the evidence-only intake log while making rulings independently reviewable. Alternatives: admit directly from a finder or intake-decision event (rejected: neither proves the target check fails); execute arbitrary discovery evidence commands (rejected: task prose cannot supply new instructions, so command evidence must match the referenced AC check).
