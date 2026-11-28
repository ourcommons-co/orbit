---
id: EN-MV3G8PWSIK5U
title: Label BRAINSTORM as SEEDLING and let a seedling resume its conversation
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: [EN-MV3G8PNPWKN9]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "The Ops row, its preview and the docs headline read SEEDLING (brainstorm), and `wt seedling` is an alias of `wt brainstorm`. Config keys, code names, the `chore/mint-brainstorm-*` branch prefix and the ideas folder are unchanged: a test pins that `brainstorm.mcpServers` is still read."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "The launcher passes `--session-id <uuid>` (Claude) and writes `Session: <id>` into the note's header. The picker's recent notes offer resume through EN-MV3G8PNPWKN9's chooser (conversation, then note, then fresh)."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md names the row SEEDLING and describes the resume, and its \"Behaviour the tests pin\" list names the new tests."
    check:
      command: "grep -q 'SEEDLING' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-docs-seedling-0-2, unit: 8, model: gpt-6.1-sol, pr: 207, cycle_minutes: 61, ci_attempts: 2, first_pass: false }
---

The operator wants brainstorm renamed "seedling" and its work preserved. Today the idea note and the backlog worktree
persist, but the conversation is not offered back: the launcher assigns no session id (ops/brainstorm.mjs claudeArgs).

Agent decision (2026-10-11, yolo): change the label only. Why: "brainstorm" appears 983 times in 108 tracked files,
including the config key `brainstorm.mcpServers` adopted projects set and the branch prefix NOT LANDED matches; the
label gives the operator's intent at no breakage. Alternatives: full rename (rejected: a config-key migration in every
adopted project, which AGENTS.md says must land compatibly first); no rename (rejected: the operator asked for it).
Resume uses EN-MV3G8PNPWKN9's chooser. Alternatives: copy transcripts into the ideas folder (rejected: large, and they
hold secrets).

Source: draft D9 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): keep internal brainstorm identifiers and add a recent-note picker.
Use the unit 6 chooser with the saved note as handoff and exact provider/session metadata; preserve the note body
and reuse only a registered, brainstorm-locked backlog tree. Why: the shared space cannot identify a topic from
its newest transcript, and resuming should retain uncommitted backlog work. Alternatives: reset from the task
record (loses the idea conversation); copy transcripts (unnecessary and includes private content).
Codex records its real thread through the existing Orbit notifier, retaining notification chaining; until that
notification and transcript exist, use the note. Claude receives an allocated UUID through --session-id.

Independent review reproduced a symlink replacement between note validation and metadata writing. Both writers
now use an exclusive temporary file and rename inside the ideas folder, with regression coverage for outside-target
preservation. Only direct-child idea notes (the existing naming/picker convention) accept metadata writes.
