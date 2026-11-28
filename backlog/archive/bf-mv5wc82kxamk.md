---
id: BF-MV5WC82KXAMK
title: Keep the PROGRAMS pane's scroll position across its refresh
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A test renders the PROGRAMS pane twice with the view scrolled past the first screen (and once pinned to the bottom), then rebuilds it with new lines appended; the scroll offset (or the bottom pin) survives the rebuild. It fails on the code before the fix (the rebuild resets to the top) and passes after it.
    check:
      command: node --test tests/ops-program-watch.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 603, cycle_minutes: 42, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Operator report (2026-10-13, program 2026-10-11-3 running): in Ops, the PROGRAMS view cannot be read to the bottom. Every rebuild (_ops_chain_watch redraws the pane every _OPS_CHAIN_POLL seconds; ops/program_watch.mjs renders the program browser) resets the view to the top, so scrolling down to the later stages, the unit tiles or the log tail is undone within seconds. Expected: a refresh keeps the operator's scroll offset (and the selected row where there is one), moving it only when the content above it shrinks; a view scrolled to the bottom stays pinned to the bottom as new lines arrive. Surfaces: ops/ops_menu.zsh (_ops_chain_watch, the fzf preview or pager that shows the pane), ops/program_watch.mjs, ops/chain_watch.mjs, tests/ops-program-watch.test.mjs, tests/ops-ui.test.mjs. Found by the program session while the operator watched stage program-yolo end.

Note (2026-10-15, program 2026-10-15-1's planning session, from the operator's screenshot of Program status): for
the Program status view the reset comes from `_wt_program_status` (ops/agents.zsh:623-630), whose fzf binding
`every(3):reload-sync($draw --rows)+refresh-preview` re-runs the preview command every three seconds; fzf redraws
the refreshed preview from its top. `_wt_batch_status` (:645-647) has the same binding. The refresh task minted
beside this one (the view reloads only when the program or its runs changed) removes most of the resets; this task
keeps the offset across the refreshes that remain.

## Investigation

Root-cause hypothesis: `refresh-preview` restarts fzf's preview at its configured initial offset, which is zero
in these callers. Row tracking (`--track --id-nth=1`) preserves the selected program/run but not the preview's
viewport. A real-fzf PTY regression will scroll past one screen, replace the producer's content with a longer
generation, and refresh; returning to the first line confirms this independently of the change probe.

Agent decision (2026-10-23, yolo): retain a small viewport state in each browser's temporary cache and page the preview there, including a bottom-follow flag and clamping on shrink. Why: fzf does not expose its current preview offset to refresh commands, while its native follow option forces every refreshed preview to the bottom. Alternatives: enable native follow for all refreshes (rejected: interrupts reading mid-pane); stop refreshing while the operator reads (rejected: hides live progress and cannot keep a bottom pin).

The original real-fzf regression confirmed the hypothesis on the merged base: refresh changed the visible range
from `(30, 50)` to `(0, 7)`. The fix pages already-rendered content in a temporary viewport rather than relying
on fzf to remember its restarted preview offset. Its bottom flag follows appended content and its offset clamps
on shrink. An OS flock serializes state writes and releases on preview cancellation; key movement reads the
cached render, preserving dashboard indentation. Existing change-only probes and row identity tracking remain.
