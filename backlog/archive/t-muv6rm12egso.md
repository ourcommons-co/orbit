---
id: T-MUV6RM12EGSO
title: Open Agent Deck when unrelated Ghostty windows exist
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: Render a stable per-project deck identity and select the matching existing deck on repeat launch. When
      Ghostty is open only with unrelated windows or another project’s deck, create the configured
      Ops/Claude/Codex layout without closing or modifying those windows. Add tests/agent-deck.test.mjs with a
      testable window-selection model or stubbed application interface.
    check:
      command: node --test tests/agent-deck.test.mjs
      expected_exit: 0
  - id: AC2
    text: Cover no windows, one unrelated window, a matching deck, multiple project decks, reordered tabs and
      changed agent tab titles. Repeated launch is idempotent for the matching deck and lands on its Ops tab.
      On macOS, compile the rendered AppleScript with osacompile into a temporary directory; non-macOS tests
      report a skip for compilation only.
    check:
      command: node --test tests/agent-deck.test.mjs
      expected_exit: 0
  - id: AC3
    text: Preserve compileDeck’s content-hash rebuild behavior and --check non-writing contract; document
      launching versus compiling the deck and project selection. Existing adoption and installed-copy tests
      pass, with no installation or live Ghostty changes needed to run them.
    check:
      command: node --test tests/adopt.test.mjs tests/installed-copy.test.mjs tests/agent-deck.test.mjs
      expected_exit: 0
  - id: AC4
    text: The full suite passes. Run shellcheck -S warning on changed sh/bash files and zsh -n on changed zsh
      files; update the affected operator help and docs with the final behavior.
    check:
      command: npm test
      expected_exit: 0
---

Kind: feature
Surfaces: ops/agent-deck.applescript, lib/adopt.mjs (deckScript/compileDeck), docs/OPS-MENU.md; Agent Deck.app launch and orbit deck --check.

Agent Deck's first branch activates Ghostty and immediately returns whenever Ghostty was running with any window. It never checks whether that window contains the default project's Ops/Claude/Codex deck. Opening the app after using a normal terminal therefore cannot create the promised layout. Generic Ops tab titles also provide no project identity to distinguish decks. This finding is from the launch source and rendered-script tests, not a claim that the operator's live windows were exercised.

Identify the deck for its configured project, bring that deck forward when it exists, and create it when only unrelated windows or another project's deck exists. Preserve unrelated windows and tabs. Avoid relying on a task tab's mutable status/title to identify a deck, since tab_status.mjs changes those during work.

Related: T-MUV6AP7JOOFN covers robustness of script generation, not this window-selection behavior. No other open task owns Agent Deck launch selection; no prerequisite is required.
