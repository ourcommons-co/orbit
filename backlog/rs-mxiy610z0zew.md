---
id: RS-MXIY610Z0ZEW
title: "Decide auto-memory policy for drained workers, and check adopters' rule files for retired Orbit workflow"
type: RS
status: TODO
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/MEMORY.md states whether drained Claude workers load native auto-memory, what kinds of note may live there, and that lasting rules go in rule files or packs; orbit pm health warns when a project's CLAUDE.md or AGENTS.md names `orbit memory` or `memory-index-guard`."
    check:
      command: "grep -q 'drained' docs/MEMORY.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: docs/MEMORY.md, ac: [AC1] }
    - { kind: path, ref: plugin/lib/pm-health.mjs, ac: [AC1] }
    - { kind: path, ref: lib/pm-health.mjs, ac: [AC1] }
    - { kind: path, ref: tests/pm-health-memory.test.mjs, ac: [AC1] }
  effects:
    writes: [docs/MEMORY.md, plugin/lib/pm-health.mjs, lib/pm-health.mjs, tests/pm-health-memory.test.mjs]
  capabilities:
    required: []
    tier_hint: standard
  consequence: high
  complexity: small
---

Rows 02-n3 (the 25 KB MEMORY.md), 02-n14 (poisoning cascades) and 02-n10 item 3.

**Verified 2026-12-11.** Orbit retired the Memory Inbox and its `memory-index-guard` hook on 28 Nov (docs/MEMORY.md), but
OurCommons' CLAUDE.md:15, `.claude/commands/wrap-up.md` and `.claude/workflow.md` still tell agents to use
`orbit memory inbox-add` and say the guard blocks MEMORY.md edits. Nothing does, so agents can edit MEMORY.md unreviewed and
every Claude session in the project loads it: the one open path for a poisoned lesson. The OurCommons text is fixed in
OurCommons; this task sets Orbit's policy and adds the check so the next retirement cannot leave the same gap.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
