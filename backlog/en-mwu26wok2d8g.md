---
id: EN-MWU26WOK2D8G
title: Set Ghostty's native tab colour per group once its AppleScript exposes it
type: EN
status: BLOCKED
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [EN-MWU26WAT7PC8]
blocked_reason: "External: waits for a stable Ghostty that can set a tab colour from AppleScript (ghostty-org/ghostty PR 12468, open; PR 11498 closed unmerged) or another scriptable tab colour."
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: >-
      After a tab opens, Orbit sets its group's native colour through the tab's AppleScript property, by tab and
      terminal identity; a Ghostty whose dictionary has no such property is detected once and left alone, with
      no error in the tab. Never red or pink. Pinned over a stub osascript: 'the group colour is skipped where
      Ghostty cannot set it'.
    check:
      command: "grep -q 'the group colour is skipped where Ghostty cannot set it' tests/ops-tab-groups.test.mjs && node --test tests/ops-tab-groups.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: >-
      docs/OPS-MENU.md, "Tab groups", names the Ghostty version that can set the colour and the colour of each
      group.
    check:
      command: "grep -q 'native tab colour' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
  outputs:
    - { kind: interface, ref: "the native colour of a group", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md, Tab groups", ac: [AC2] }
  effects:
    writes: ["ops/agents.zsh", "ops/tab_groups.mjs", "tests/ops-tab-groups.test.mjs", "docs/OPS-MENU.md", "changelog.d/*.md"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1584)

Still BLOCKED, and the block is real: it waits for a stable Ghostty that can set a tab colour from AppleScript,
which is outside this repository. The review changes no status, and the `blocked_reason` above is word for word.

One field changed: `complexity: small` is now ordinary, with the standard tier hint it already had. Small is
reserved for a task whose every check is one plain `node --test` of a test file; AC1 here also greps for its
test, and AC2 greps the docs. Both checks fail today, as they should.

Selected by NF-MWU197UTO06S; the evidence and the reasons are in docs/research/ghostty-fork-decision.md ("Tab groups and colour", "Colour").

Ghostty 1.4.0 has per-tab colours in the tab's menu only. https://github.com/ghostty-org/ghostty/pull/12468 exposes the
colour to AppleScript and https://github.com/ghostty-org/ghostty/pull/11498 adds a `colorize_tab` action; both were open
on 2026-11-24. Take whichever ships; check the installed Ghostty.sdef and `ghostty +list-actions` first.

Operator decision (2026-11-26): keep it blocked on a stable Ghostty that ships ghostty-org/ghostty PR 12468 (tab colour through AppleScript), or another scriptable tab colour. PR 11498 closed unmerged, and decision 1 is settled (ordered runs in one window, EN-MWU26WAT7PC8); badge and tint cover colour meanwhile.
