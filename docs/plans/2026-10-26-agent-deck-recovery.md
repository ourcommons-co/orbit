# Agent Deck recovery implementation plan

**Goal:** Recover the three persistent role tabs, make Ops home, and offer an explicit reopen prompt without repeating task commands.

**Spec:** [Ops menu v2](../../design/ops-menu-v2/README.md), section 7 and reviewed deck decisions; EN-MVOFH5ALM0M1.

**Architecture:** Keep recovery in the compiled AppleScript. Separate state parsing and recovery decisions from the Ghostty process boundary so isolated fixtures exercise the same orchestration. Save versioned role IDs, terminal UUIDs and per-launch tokens under the existing project key using atomic replacement. Select each target tab before using Ghostty's documented relative `move_tab` action and verify the resulting order. The zsh first-prompt hook accepts an explicit persistent-role marker and a known view command; task AGENT_RUN commands retain one-shot execution.

**Constraints:** Work only in this dev worktree. No installation or lifecycle writes. Preserve task tabs, unrelated windows, local Ghostty overrides, close confirmation, and the existing role-title formatter. Full suite evidence comes from final-head CI.

## Steps

- [x] Add failing recovery fixtures for each missing role, multiple/all missing roles, reordered roles, additional tabs, legacy/malformed/stale state, subprocess failures and atomic replacement.
- [x] Implement versioned state and repair through a narrow Ghostty boundary. Persist partial progress so a failed later creation can be retried without duplicating earlier roles. Reject identities spread across windows rather than guessing ownership.
- [x] Add failing real-zsh fixtures for Enter, Escape, EOF, failed views, repeated exits, explicit persistence, one-shot task commands and safe title targeting.
- [x] Implement the bounded iterative prompt and dim return hint. Preserve pretyped Codex commands and use the existing role context for title updates.
- [x] Add the Cmd-Escape binding, installation override coverage, operator docs and historical assertion updates.
- [ ] Run affected suites, named acceptance checks, syntax/compile checks and `bin/orbit deck --check`; mark local ACs and propose task closure. Review, commit, push, queue merge, and record final-head CI evidence.

## Review focus

Legacy IDs cannot prove the identity of the other two old tabs: preserve those tabs and create tracked replacements. Bad state must not adopt tabs by title. Reordering and tab creation failures must leave surviving tabs intact and preserve recoverable IDs. Persistent marker and title identity must not leak into child/task shells. Reopening must preserve pretyped Codex input, avoid recursion and add no view watchers.

## Design map

Domains: architecture-and-boundaries, interfaces-and-apis, testing-and-verification

Queries (project first):
- Why was Agent Deck saved Ops tab identity chosen and what broke when persistent role titles changed?
- Prefer explicit persistent role identity over command inference when recovering terminal tabs
- Prefer supported terminal actions over closing and recreating surviving tabs when restoring order
- Prefer real entry points with isolated process boundary fixtures when testing terminal recovery and interactive loops

- PHB91278CA8AE6B0A304CC-S1-DECK_IDENTITY_BY_PROJECT: applied: retain per-project cache keys and use saved role IDs, never titles.
- SEAG-13B-REALISM_OVER_ISOLATION: applied: run production AppleScript recovery with a Ghostty boundary fixture and production zsh on a pseudo-terminal.
- none found (architecture-and-boundaries and interfaces-and-apis): returned applicability did not fit terminal recovery.

## API verification

Ghostty's [action reference](https://ghostty.org/docs/config/keybind/reference#move_tab) defines relative offsets with wrapping. Its [AppleScript API](https://ghostty.org/docs/features/applescript) and the installed scripting dictionary expose `perform action ... on <terminal>` returning a boolean and read-only tab `index`. Use in-range offsets, re-resolve tabs by ID, and check the resulting order. Verified without launching or modifying Ghostty.

Implementation review verified that macOS moves the selected tab, even when an action names another terminal. The fixture models this behavior. Terminal UUID membership prevents a reused controller-address tab ID from adopting unrelated work; the same atomic state supplies a token-bound shell handoff without a second publication step. A scoped SIGINT trap preserves interrupted-view return handling.
