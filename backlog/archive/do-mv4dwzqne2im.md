---
id: DO-MV4DWZQNE2IM
title: Stop the docs offering /mint-task and a Codex mint-task skill, which do not exist
type: DO
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-docs-seedling-0-1, unit: 1 }
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "No doc names `/mint-task` or a Codex `mint-task` skill unless it exists. docs/OPS-MENU.md (the brainstorm's
      Ending, the MINT section and the file table) names the mint flow that does exist: Ops → MINT, `wt mint`
      and the project's `mint` and `mintBrief` commands (`.orbit/config.json` `commands`). Any brief or skill that
      tells a session to offer `/mint-task` is corrected the same way."
    check:
      command: "! git grep -n -e '/mint-task' -e 'mint-task skill' -- docs chain plugin ops templates README.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: every command, menu key and config key the changed lines name exists as written (`wt mint`
      in ops/agents.zsh, the MINT row in ops/ops_menu.zsh, `commands.mint` and `commands.mintBrief` in
      docs/CONFIG.md). The check proves the names are present; the pull request reviews the wording."
    check:
      command: "grep -q 'mintBrief' docs/CONFIG.md && git grep -q -e 'wt mint' -- ops && git grep -q 'MINT' -- ops/ops_menu.zsh"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-docs-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 648, cycle_minutes: 18, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by program 2026-10-11-3, run 2026-10-11-3-docs-seedling-0-1, unit 1 (PR #197, DO-MV3FHHSSV6TF), under
`found`; the program's boundary minted it under mint slot 10.

docs/OPS-MENU.md offers `/mint-task` and "the Codex `mint-task` skill" in five places (the brainstorm's Ending, the
MINT section, the file table). Neither exists: plugin/commands holds handoff, memory-consolidate and unblock only,
and no file in the repository defines a `mint-task` command or skill. The mint flow that does exist is Ops → MINT
and `wt mint`, which run the project's `mint` command and open a session on its `mintBrief` command.

If the right fix is to add the command rather than drop the mention, that is a feature, not this task: mint it
and keep this one to the docs.
