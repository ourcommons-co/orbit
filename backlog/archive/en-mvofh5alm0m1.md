---
id: EN-MVOFH5ALM0M1
title: Keep Agent Deck's Ops, Claude and Codex tabs alive and make Ops home
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on:
  - EN-MVOFH50MV0LE
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    text: Agent Deck saves versioned per-project IDs for all three role tabs with the existing atomic/symlink-safe state-writing guarantees. It reads legacy single-Ops-ID state. On launch, locate the deck by surviving IDs, recreate only missing role tabs, order Ops/Claude/Codex as tabs 1/2/3, preserve additional tabs, and select Ops. Missing/stale/malformed state and another project's windows cannot close or retitle unrelated tabs.
    covers: behaviour-test
    check:
      command: test -f tests/agent-deck-recovery.test.mjs && node --test tests/agent-deck-recovery.test.mjs tests/agent-deck.test.mjs tests/ops-ui.test.mjs tests/install.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "A persistent role tab's AGENT_RUN view exit prints '↩ <view> exited · enter reopens <view> · esc shell'; Enter reopens the view and Escape leaves an interactive shell. Scope the loop to the persistent deck role views, never arbitrary dispatched AGENT_RUN commands. Role tabs print 'back to Ops: ⌘1 · ⌘esc' after launch/dispatch, using dim styling. EOF/nonterminal paths terminate cleanly and repeated exits do not recurse or leak watchers."
    check:
      command: test -f tests/agent-deck-recovery.test.mjs && node --test tests/agent-deck-recovery.test.mjs tests/agent-deck.test.mjs tests/ops-ui.test.mjs tests/install.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: ghostty/config.ghostty binds 'keybind = cmd+escape=goto_tab:1' and preserves window-new-tab-position = end. Recovery makes Ops first even when it was the missing tab. Keep the existing close-confirmation configuration/default rather than forcing always; preserve local.ghostty overrides. No installation or lifecycle write is needed to validate this task.
    check:
      command: test -f tests/agent-deck-recovery.test.mjs && node --test tests/agent-deck-recovery.test.mjs tests/agent-deck.test.mjs tests/ops-ui.test.mjs tests/install.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    text: "Fixture tests drive the AppleScript recovery decisions and real zsh loop: each missing role, several missing roles, all missing, reordered roles, extra task tabs, legacy/malformed state, stale IDs, Enter/Escape/EOF and failures. On macOS the rendered script compiles without launching Ghostty; tests keep unrelated windows and atomically replaced state targets intact."
    check:
      command: test -f tests/agent-deck-recovery.test.mjs && node --test tests/agent-deck-recovery.test.mjs tests/agent-deck.test.mjs tests/ops-ui.test.mjs tests/install.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    text: docs/OPS-MENU.md contains '## Agent Deck recovery' with persisted identities, repair/order, reopen/escape behaviour and return shortcuts. Update historical assertions in tests/operator-docs.test.mjs that pin the old saved-Ops-only implementation while preserving the distinction from the proposed Aristotle interface.
    covers: docs-updated
    check:
      command: rg -Fq '## Agent Deck recovery' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC6
    text: The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave local suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell checks.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
kind: feature
actuals: { model: gpt-6-astra, harness: codex, session: 01a17758-f8a9-7e41-99f7-1a38d42625ab, usage: { input: 169127, cache_read: 10699136, output: 53746 } }
---

Recover the three role tabs and make Ops a reliable home without trapping task tabs in a restart loop.

Design target: [Ops menu v2 handoff](../design/ops-menu-v2/README.md) and its offline mock. The reviewed decisions in the handoff take precedence over sample values in the mock.

Checks name a new regression file explicitly listed below: create it with the implementation. The file-existence guard deliberately fails until then; it prevents an unchanged existing suite or an unmatched test-name filter from certifying new behaviour. Write assertions through real entry points over isolated fixtures. Run `bin/orbit test affected` after the last change and the listed suites; run ShellCheck on changed sh/bash and `zsh -n` on changed zsh. Register new runtime files in the review coverage map. Full suite evidence comes from final-head CI, not a unit's local `npm test`.

Files: modify `ops/agent-deck.applescript`, `ops/agents.zsh`, `ghostty/config.ghostty`, relevant deck-rendering code only if necessary, and docs. Create `tests/agent-deck-recovery.test.mjs`; extend `tests/agent-deck.test.mjs`, `tests/ops-ui.test.mjs`, `tests/install.test.mjs`, and old implementation pins in `tests/operator-docs.test.mjs`. The draft's `tests/deck.test.mjs` does not exist; `zsh -n` alone cannot prove reopen behaviour.

Consume EN-MVOFH50MV0LE's persistent-role title context. Explicitly mark these launchers as persistent; background dispatch and task tabs also use AGENT_RUN today. Recover a missing Ops tab in the surviving deck rather than making a duplicate window. Verify Ghostty's supported tab-reordering action/API before implementation; never close surviving tabs to achieve order. The three keyboard shortcuts must still target the named roles.

Agent decision (2026-10-26, yolo): retain Ghostty's existing close-confirmation behaviour and rely on launch recovery for missing role tabs. Why: recovery addresses the design goal without prompting on every idle tab close. Alternatives: set confirm-close-surface = always globally (rejected: adds prompts to all task tabs); disable close confirmation (rejected: removes an existing protection).

Estimate raised from 3 to 5 for legacy-state migration, recovery order and distinguishing persistent views from task commands. Validate with fixtures, syntax/compile checks and `orbit deck --check`; do not install the development copy.

Agent decision (2026-10-26, yolo): replace placeholder criteria with the kind-required tags, focused future regression checks and explicit documentation coverage, leaving all done marks unset. Why: a task must tell its implementer what evidence will prove the change. Alternatives: retain the draft behaviour tag (rejected: it misses required kind coverage); use only an unchanged existing suite (rejected: it can pass before the feature exists).

Agent decision (2026-10-26, yolo): preserve unidentifiable legacy Claude/Codex tabs as extras, and refuse recovery when saved roles span windows. Why: neither titles nor tab positions prove ownership. Alternatives: adopt tabs by title or position (rejected: can capture task or other-project tabs); close or move unknown tabs (rejected: risks unrelated work).

Agent decision (2026-10-26, yolo): persist terminal UUIDs and per-launch tokens alongside role tab IDs, using the atomic state as the shell handoff. Why: Ghostty tab IDs are controller addresses that can be reused, and one publication avoids partial handoff failures. Alternatives: trust tab IDs alone (rejected: a stale ID can name unrelated work); keep a separately written handoff file (rejected: its failure can strand title updates after a tab has been saved).
