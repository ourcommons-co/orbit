---
id: BF-MWU26XM5KJM5
title: Badge only the project's own Ops tab with its behind count
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: >-
      With two projects' Ops tabs open, _ops_badge retitles only the calling project's own Ops tab, found by its
      terminal identity; the other project's title is untouched, and with no identity known nothing is retitled.
      The named test, 'the behind badge stays on its own Ops tab', runs the function against a stub osascript
      and fails on the code before the fix.
    check:
      command: "grep -q 'the behind badge stays on its own Ops tab' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/agents.zsh }
  outputs:
    - { kind: path, ref: "ops/ops_menu.zsh", ac: [AC1] }
  effects:
    writes: ["ops/ops_menu.zsh", "tests/ops-ui.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21c2c-31e2-72e3-b4ad-bb8fe0d606f4, usage: { input: 97319, cache_read: 5018624, output: 14487 }, context_pct: 23.7 }
---

Found while reading Ghostty bindings for docs/research/ghostty-fork-decision.md (NF-MWU197UTO06S).

`_ops_badge` (ops/ops_menu.zsh) walks every tab of every Ghostty window and retitles each whose name starts with
"🟢 Ops". Two adopted projects each have such a tab, so each project's five-minute check, and each open menu, writes its
own behind count on both. Source-read, not reproduced live. Titles never establish identity (docs/OPS-MENU.md, "Agent
Deck recovery"); `_agent_term` already gives the pane its own terminal id.

## Investigation

Root-cause hypothesis: `_ops_badge` identifies tabs by their shared title prefix rather than the calling pane's
captured terminal identity. A stub with two projects' Ops tabs should show both titles overwritten; terminal-id
routing should leave the second unchanged. If the old function targets only the captured terminal, this hypothesis
is refuted.

Reproduction before the fix (runtime unchanged from parent): `node --test --test-name-pattern='the behind badge' tests/ops-ui.test.mjs`
failed for both `_AGENT_TERM` and `_TAB_TERM`: TERM-OTHER became `🟢 Ops ⬇ 3` instead of retaining `🟢 Ops ⬇ 9`.
This confirms the title-prefix loop at ops/ops_menu.zsh:274 as the cause.

Fix: delegate the badge title to `_tab_title`, whose `_agent_term` handoff already resolves the pane's captured
terminal id and refuses an unavailable identity. The regression retains coverage for both task and persistent-role
identities, clearing the badge at zero, missing handoffs, and a vanished terminal that rejects the scripting query.

Sibling search: inspected `set_tab_title` operations and title-prefix/tab loops in ops and lib. `_agent_tab` and
`_plan_tab` target the new tab they just created; `_tab_title` targets an explicit terminal id. No sibling defect found.

Agent decision (2026-11-27, yolo): Reuse `_tab_title` for the Ops badge. Why: it already provides terminal identity and missing-handoff behavior. Alternatives: duplicate its AppleScript (rejected: creates a second implementation of the same identity contract); match project-specific title text (rejected: mutable titles cannot establish ownership).

Lesson: none; the violated identity invariant is captured in regression tests.
