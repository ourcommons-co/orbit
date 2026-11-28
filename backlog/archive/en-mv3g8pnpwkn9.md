---
id: EN-MV3G8PNPWKN9
title: Resume a worktree from its previous conversation, handoff or task record
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A pure function picks the context source for a worktree: its session id from the `orbit:session=` lock with the transcript present → resume that conversation (`claude --resume` / `codex resume`); else a handoff.md in its `~/.claude/projects/<slug>/` → a fresh session seeded with the handoff plus the task record; else today's task-record brief. Tested over fixtures for each case, a Codex `codex:` lock and a missing transcript."
    check:
      command: "node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "NOT LANDED `r` and BACKLOG `ctrl-o` use it, and `R` forces a fresh start. The handoff file is left in place (handoff-load's once-only rename stays /clear's)."
    check:
      command: "node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md (NOT LANDED) describes the order (conversation, handoff.md, task record) and `R`."
    check:
      command: "grep -q 'handoff.md' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-docs-seedling-0-2, unit: 6, model: gpt-6.1-sol, pr: 205, cycle_minutes: 36, ci_attempts: 1, first_pass: true }
---

Resume today (NOT LANDED `r`, BACKLOG `ctrl-o`) builds its brief from the task record only (ops/stranded_resume.mjs
resumeBrief). It never reads a /handoff or the previous conversation, though the worktree's git lock records its last
session (`orbit:session=<id>@<pid>`, plugin/lib/worktree-owner.mjs) and /handoff saves per folder
(plugin/commands/handoff.md).

Agent decision (2026-10-11, yolo), accepted by the operator: restore context as conversation, then handoff, then task
record; `r` takes the best available and `R` forces fresh. Why: the transcript already is the handover. Alternatives:
a Stop hook that writes a handoff every turn (rejected: blocks every turn end, costs tokens); always fresh (rejected:
today's behaviour, drops context); always resume (rejected: an old or full conversation is sometimes worse, hence
`R`).

Source: draft D7 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): keep the existing provider choice and use saved conversation only when its provider matches; R bypasses conversation and handoff. Resolve interactive Codex timestamp locks to the newest readable root rollout for the same worktree, while exact thread locks never fall back to another thread. Why: current Codex reservations store no thread ID, and a conversation cannot migrate between providers. Alternatives: change all lock writers (outside this unit); always start Codex fresh (drops available context).
