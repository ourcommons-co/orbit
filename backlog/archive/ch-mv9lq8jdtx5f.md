---
id: CH-MV9LQ8JDTX5F
title: The Ops shell layer's other vared prompts ask through _ops_vared
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "The no-fzf prompts in ops/agents.zsh (_wt_mint's `new task name:`, _wt_brainstorm's `brainstorm topic:` and `claude or codex:`, _wt_batch's `program_plan, program_status or run_status:`) and in ops/ops_menu.zsh (_ops_memory's `consolidate, review or swap:`) ask through _ops_vared and treat its failure as a cancel (ops_result cancelled); _ops_vared is the only function in the Ops shell layer that calls vared."
    check:
      command: "test $(grep -cE '^ *vared ' ops/agents.zsh ops/ops_menu.zsh ops/backlog.zsh ops/einstein.zsh | awk -F: '{s+=$2} END {print s}') -eq 1"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "tests/ops-backlog.test.mjs, tests/ops-tooling.test.mjs and tests/ops-ui.test.mjs pass without edits to their assertions; the fixture stub that types a title through `vared()` (tests/ops-tooling.test.mjs) becomes an `_ops_vared()` stub, a fixture change, not an assertion."
    check:
      command: node --test tests/ops-backlog.test.mjs tests/ops-tooling.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-docs-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 650, cycle_minutes: 19, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while fixing BF-MV8ZQSODEG3D (MINT's description prompt under the Ops menu). Every Ops menu action runs in
`_ops_run`'s pipeline, a subshell where zsh turns its line editor off, and a bare `vared` there refuses with `ZLE not
enabled`. `_ops_vared` (ops/agents.zsh) now takes MINT's description in that context: the shell's own vared where ZLE
is on, a zsh child on /dev/tty where it is off, and a refusal (never a silent empty answer) with no terminal.

Five sibling prompts still call `vared` bare and ignore its status: the no-fzf fallbacks for the task name
(`_wt_mint`), the brainstorm topic and agent (`_wt_brainstorm`), the BATCH kind (`_wt_batch`) and the MEMORY action
(`_ops_memory`, ops/ops_menu.zsh). They are out of reach under the menu today, which needs fzf to open at all, and from
the shell (`wt mint`, `wt brainstorm`) ZLE is on; the pattern is still the one that bit MINT. Route them through
`_ops_vared`, a failed prompt a cancel, so the next action wired into a subshell cannot fail the same way. On a
terminal with fzf nothing changes.

## Tests that prove it

- Behaviour unchanged: the three suites that drive these functions pass with their assertions as they are (AC2).
- The pattern cannot come back: AC1's check counts the bare `vared` calls in the Ops shell layer and allows the one
  inside `_ops_vared`.
