---
id: NF-MV8RZEJA9Y3W
title: "Aristotle row in Ops: open a teaching session in a new tab, with a read-only preview of the learner profile"
type: NF
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
depends_on:
  - NF-MV8RZEJAF8X2
  - NF-MVK74LDR6TKU
  - NF-MVK74O9GRDIT
blocked_reason: null
created: 2026-10-15
origin:
  by: operator
  via: seedling
  note: ~/orbit-dev-ideas/2026-10-15-aristotle-teach-the-operator-the-repo.md
  session: 7d3c8eb6-4e08-400b-88f5-bc1bd0b92645
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: ops/aristotle_view.mjs builds the ARISTOTLE row's cached preview from `<ideas>/aristotle/` as a pure
      function. With PROFILE.md, the preview shows each area with its level and date checked, the date of the
      newest session note, and the counts of Unrecorded decisions, Taught since last quiz and Stale areas.
      With no PROFILE.md, it says no baseline exists yet and that the first session is the baseline.
      tests/ops-aristotle.test.mjs covers both over fixture folders, with ANSI stripped before matching, and
      proves the preview writes nothing (the fixture tree digested before and after).
    check:
      command: node --test tests/ops-aristotle.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "An unnumbered ARISTOTLE row follows EINSTEIN in ops/ops_view.sh. Choosing it opens an action picker
      (Claude or Codex) that runs `orbit aristotle` or `orbit aristotle --codex` in a new tab, as the seedling
      opens its tab. The zsh wiring is pinned twice: source-level assertions on ops/ops_menu.zsh and
      ops/ops_view.sh that always run, and the real function against a throwaway checkout behind `{ skip:
      NO_ZSH }`."
    check:
      command: node --test tests/ops-aristotle.test.mjs && zsh -n ops/ops_menu.zsh
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: docs/OPS-MENU.md has an ARISTOTLE section (the row, the picker, the preview, where the profile and
      session notes live), the row list near the top names it, and its 'Behaviour the tests pin' list names
      tests/ops-aristotle.test.mjs. docs/ARISTOTLE.md points at the Ops row.
    check:
      command: grep -q '^## ARISTOTLE' docs/OPS-MENU.md && grep -q 'ops-aristotle.test.mjs' docs/OPS-MENU.md && grep
        -q 'Ops' docs/ARISTOTLE.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1887d-1370-74d2-97fe-7a956d094b1c, usage: { input: 95519, cache_read: 2520448, output: 17450 } }
---

The Ops entry point for Aristotle (NF-MV8RZEJAF8X2), modelled on the EINSTEIN row (NF-MV3GJ01WXBJB, ops/ops_view.sh:209,
ops/ops_menu.zsh:99 and 888). The preview lets the operator see where they stand (areas, levels, open gaps in the
record) before opening a session. The design and the facts behind it are in the idea note named in origin.

Operator decision (2026-10-15): v1 is the launcher and the method, with the Ops row next. Task 1 (feature): `orbit aristotle
[--codex]` (ops/aristotle.mjs, ops/aristotle_brief.mjs) reuses the seedling sandbox the way Einstein does and writes
only in `<ideas>/aristotle/`. With no PROFILE.md it opens the baseline; after that it opens a chat that reads the profile.
"Quiz me" in the chat runs the rebaseline in that session, with no separate subcommand. The method lives in
templates/aristotle/practices.md, with docs/ARISTOTLE.md and tests. No config key, and no change to plugin/lib/config.mjs,
ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs or .github/workflows/test.yml. Task 2 (ops-view): an ARISTOTLE row in
Ops, depending on task 1. Parked: the decision index (until v1 shows the need) and an `aristotle` config key (until
config.mjs unfreezes). Later: a per-project method override, a design-map record class, Socrates automation.
Considered: a prompt-only pilot first (rejected: it breaks the seedling's one-note rule and ships nothing); one task with
the Ops row (rejected: a bigger unit mixing two kind templates).

Operator decision (2026-10-15): either provider. Claude is the default and Codex is supported, both through the seedling sandbox
as Einstein reuses it (ops/einstein.mjs:26-44). Socrates runs on demand only: a one-turn critique of a session note's
claims against the record, by the other provider (the existing `ops/socrates.mjs --file`). The next Aristotle session reads any
critique beside a note and corrects what it taught wrong. Considered: Claude only (rejected: Codex already works
in the sandbox); Socrates after every session (rejected: a critique per chat, and a chat-anytime session has no clean end).

Re-cut dependency update (2026-10-23): the initial design in docs/research/aristotle-voice-and-brake-launch.md requires the complete NF-MVK74LDR6TKU / NF-MVK74O9GRDIT / NF-MV8RZEJAF8X2 set. The row must not expose a partial or unvoiced Aristotle release. The older two-task account above is historical; the research-backed criteria take precedence.

Operator decision (2026-10-29, at plan review): the route is stale: NF-MVK74O9GRDIT and NF-MVK74LDR6TKU are DONE. Returned to agent ownership; it still waits on NF-MV8RZEJAF8X2 through depends_on and dispatches once that lands.

Agent decision (2026-10-30, yolo): show the saved profile's Stale list count in the cached preview and leave the live git staleness check with the session launcher. Why: the requested preview is a read-only projection of the learner record and the launcher already checks scope changes. Alternatives: run git once per area whenever Ops opens (rejected: duplicates the launch check and adds work to menu startup); omit the stale count (rejected: it is required by AC1).
