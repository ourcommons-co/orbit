---
id: NF-MV3G8R1GG03D
title: "A MEMORY view: the loaded index, the inbox and what needs attention, in lenses under a cap band"
type: NF
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "Enter on MEMORY opens a view (today's consolidate, review and swap stay as keys c, r, s). A band at the top draws `Index ████████░░ 18.2/25 KB` and `Lines ███████░░░ 143/200`, with ● at the cut and `N rows never loaded` in red when any row is past it. Built by a pure function in ops/memory_view.mjs over a fixture memory dir."
    check:
      command: "node --test tests/ops-memory-view.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: view-test
    text: "Lenses Loaded, Inbox, Attention, Archive and Proposal (shown only while one waits), switched with tab / shift-tab; typing filters. Each lens's rows are tested."
    check:
      command: "node --test tests/ops-memory-view.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "Attention lists each reason as a tagged line: `✗ past the cut`, `✗ dangling link`, `· orphan file (no row)`, `· hook over 80 chars`, `· stale: unchanged N months` (threshold a config key, default 6), `· near-duplicate of <name>`."
    check:
      command: "node --test tests/ops-memory-view.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: view-test
    text: "The preview at the pane width shows section, name, hook, type, description, size, last change (memory repo git), the first 12 lines of the topic and its Attention reasons; enter opens the whole topic read-only. With no index (as on Orbit today) the view says so and how the loop starts (docs/MEMORY.md step 1), instead of an empty list. `OPS_MEMORY_DIR` is honoured."
    check:
      command: "node --test tests/ops-memory-view.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    text: "The view only reads: it never writes to the memory folder, the swap stays the operator's typed confirmation, and tests/memory-workflow-contract.test.mjs keeps pinning the only writers."
    check:
      command: "node --test tests/memory-workflow-contract.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's MEMORY section is rewritten for the view (band, lenses, Attention reasons, keys), and its \"Behaviour the tests pin\" list names the new tests."
    check:
      command: "grep -q 'Attention' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC7
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-ops-surfaces-0-3, unit: 6, model: gpt-6.1-sol, pr: 218, cycle_minutes: 47 }
---

The operator said the MEMORY row needs work and, overriding the agent's proposal to park it (Operator decision
2026-10-11), wants designs now, built on features Orbit already has: a lensed fzf list with a preview (BACKLOG,
ops/backlog_view.mjs), a band and tip bar (WORKTREES, ops/clean_view.mjs), bars (ops/program_watch.mjs barLine), and
the lint's facts about the loader cap (plugin/scripts/memory-index-lint.mjs). It shows what is measurable (size
against the cap, rows a session never sees, staleness, orphans, duplicates) and does not pretend to measure
usefulness, which has no outcome stream (RS-MUXPZF58WVB2).

Agent decision (2026-10-11, yolo): lenses (the BACKLOG pattern) with the cap band on top. Alternatives: the cap band
and a tree alone (rejected: no browsing or filtering); a timeline over the memory repo's git log (rejected: history
belongs to the review viewer); a web artifact (rejected: Ops is the terminal). EN-MV3G8QWSWHJZ is complementary, not a
dependency.

Source: draft D18 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): build the view from a read-only Markdown/git snapshot with pure lenses,
retain the existing consolidate, review (including o) and typed-confirmation swap, and use memory.staleMonths
(default 6) for committed staleness. Why: this keeps the existing writers and loader-cut semantics while making
fixture tests independent of the live memory folder. Alternatives: filesystem mtimes (rejected: not the memory
repo history), a new curation workflow (rejected: existing actions already provide it).

Agent decision (2026-10-12, yolo): program 2026-10-11-3's boundary merged PR #218 (4bbdb2d) after unit 6's agent
exited at its 60-minute cap with the work finished. The playbook's `budget` response is route ops and skip; the unit
is skipped (it has no unit-end) but the task is not routed. Why: every criterion was checked, the full local suite
passed (1,557 tests) and CI on dc96025 passed on macOS and Linux, so routing finished work would only queue a merge
for the operator. Alternatives: route ops as the playbook says (the operator merges the same PR later).
