---
id: T-MUV6RLHEOLBT
title: Remove unavailable actions from the default Ops menu
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: "Derive availability from resolved project capabilities: MINT requires mint and mintBrief; BACKLOG
      requires backlog; REFRESH requires refresh; MERGE QUEUE requires mergeStatus; BATCH remains available
      for configured planning, starting or existing run inspection, with only usable submenu actions. A
      minimal-config fixture omits unavailable entries by default. Add cases to tests/ops-tooling.test.mjs."
    check:
      command: node --test tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    text: "A documented key toggles unavailable entries, visibly marked with their missing config keys and without
      running their actions. Number bindings select semantic action keys: omitted shortcuts do nothing and the
      remaining shortcuts retain their established meanings. NOT LANDED and TOKENS, if present, remain
      reachable. Test minimal, partial and full configurations plus toggle and key behavior in
      tests/ops-ui.test.mjs."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    text: The cache builder and watches do not call missing feature commands; enabled panes retain cache-only
      previews. Update docs/CONFIG.md, docs/OPS-MENU.md and menu comments to describe availability and
      shortcut behavior. Test command-call traces in tests/ops-tooling.test.mjs.
    check:
      command: node --test tests/ops-tooling.test.mjs tests/config.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: dead
Surfaces: ops/ops_menu.zsh, ops/ops_view.sh, ops/agents.zsh (_wt_batch), docs/CONFIG.md, docs/OPS-MENU.md; ops and its number keys.

A minimal adopted fixture still draws MINT, BACKLOG, REFRESH, BATCH and MERGE QUEUE as ordinary actions. Running their panes reports no mint command, no backlog, no refresh command, no chain section and no mergeStatus command respectively. ops_view.sh rows emits these entries unconditionally; the operator only learns they are unusable after navigating to them. docs/CONFIG.md even says backlog.cli switches rows on. These are dead navigation destinations for that project, not evidence that the configured features are unused globally.

Remove unavailable destinations from the default menu and its background work. Keep discovery through a show-unavailable toggle with the exact missing config keys. Preserve each existing action's numeric shortcut rather than renumbering after omissions: today bindings use row positions, which would select the wrong action after hiding rows. Treat BATCH's plan and start capabilities separately; existing runs must remain inspectable.

Related: T-MUV5GNL196VU adds TOKENS and moves NOT LANDED. Share stable action keys with that change; neither task requires the other first. T-MUV5RY7D8T3N adds /unblock but does not supply commands.refresh. Do not remove REFRESH from projects that supply it. T-MUV6AP7JOOFN reviews dead implementation code; this task changes which navigation destinations are offered.
